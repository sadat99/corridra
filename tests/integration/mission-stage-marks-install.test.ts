import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { rawContext } from './support';
import { stageMarkFixture, type StageMarkFixture } from './mission-stage-marks-support';
import { migrateMissionStageMarks } from '../../packages/db/src/mission-stage-mark-migrate';

// ADR-097 A8, the installer: refused while the customer real-use schema is not current (writing nothing), inert until
// installed (reads say so, marks are refused, the request detail is unchanged), installed once with its file hash, a second
// run changes nothing, an edited history is refused, the runtime cannot read the registry, and the rollback hides the module
// while keeping every row, and refuses when the module is not installed.
let s: StageMarkFixture;
const rollback = readFileSync(
  resolve('packages/db/mission-stage-mark-migrations/rollback/0001_hide_mission_stage_marks.sql'),
  'utf8',
);
const present = async () =>
  (
    await s.f.owner
      .query(`SELECT to_regclass('mission_stage_mark_migrations.applied') IS NOT NULL AS registry,
      to_regclass('app.mission_stage_mark') IS NOT NULL AS mark_table,
      to_regprocedure('app.mission_stage_marks_installed()') IS NOT NULL AS marker,
      to_regprocedure('customer.request_stage_marks(uuid)') IS NOT NULL AS customer_read`)
  ).rows[0];
const snapshot = async () =>
  (
    await s.f.owner.query(`SELECT
      (SELECT string_agg(to_jsonb(m)::text,'|' ORDER BY m.id) FROM app.mission m) AS missions,
      (SELECT count(*)::int FROM app.mission_command) AS commands,
      (SELECT count(*)::int FROM app.domain_event) AS events,
      (SELECT count(*)::int FROM customer_private.owned_request) AS requests`)
  ).rows[0];

beforeAll(async () => {
  s = await stageMarkFixture({ install: false });
}, 240000);
beforeEach(async () => {
  await s.freshChecks();
});
afterAll(async () => {
  await s?.f.close();
  vi.unstubAllEnvs();
});

describe('the stage marks installer', () => {
  test('refuses while the customer real-use schema is not current and writes nothing', async () => {
    const name = '0002_real_request_authority.sql';
    const { sha256 } = (
      await s.f.owner.query(
        'SELECT sha256 FROM customer_real_use_migrations.applied WHERE name=$1',
        [name],
      )
    ).rows[0];
    await s.f.owner.query(
      "UPDATE customer_real_use_migrations.applied SET sha256=repeat('0',64) WHERE name=$1",
      [name],
    );
    try {
      await expect(migrateMissionStageMarks(s.f.owner)).rejects.toThrow(
        'The customer real-use schema is not current, so stage marks were not installed. Install the real-use schema first (real_use_action install).',
      );
    } finally {
      await s.f.owner.query(
        'UPDATE customer_real_use_migrations.applied SET sha256=$2 WHERE name=$1',
        [name, sha256],
      );
    }
    expect(await present()).toEqual({
      registry: false,
      mark_table: false,
      marker: false,
      customer_read: false,
    });
  });

  test('before the install the staff read says not installed, a mark is 503 and the request detail is unchanged', async () => {
    const r = await s.customerRequest();
    expect(await s.marks.read(s.staff(), r.missionId)).toEqual({ installed: false });
    await expect(s.mark(s.staff(), r.missionId, 'not_needed', 0)).rejects.toMatchObject({
      status: 503,
      message: 'Stage marks are unavailable',
    });
    expect(await s.details(r.author).detailWithStages(r.requestId)).toEqual(
      await s.details(r.author).detail(r.requestId),
    );
  });

  test('installs once, records its file, a second run is a no-op and no existing row changes', async () => {
    const before = await snapshot();
    await migrateMissionStageMarks(s.f.owner);
    const applied = (
      await s.f.owner.query('SELECT name,sha256 FROM mission_stage_mark_migrations.applied')
    ).rows;
    expect(applied.map((row) => row.name)).toEqual(['0001_mission_stage_marks.sql']);
    await migrateMissionStageMarks(s.f.owner);
    expect(
      (await s.f.owner.query('SELECT name,sha256 FROM mission_stage_mark_migrations.applied')).rows,
    ).toEqual(applied);
    expect(await snapshot()).toEqual(before);
    expect(await present()).toEqual({
      registry: true,
      mark_table: true,
      marker: true,
      customer_read: true,
    });
    expect(
      (await s.f.owner.query('SELECT count(*)::int n FROM app.mission_stage_mark')).rows[0].n,
    ).toBe(0);
    // The runtime cannot read the install record.
    await expect(
      s.f.runtime.query('SELECT * FROM mission_stage_mark_migrations.applied'),
    ).rejects.toMatchObject({ code: '42501' });
  });

  test('an edited install history is refused, and the true history installs again', async () => {
    const { sha256 } = (
      await s.f.owner.query('SELECT sha256 FROM mission_stage_mark_migrations.applied')
    ).rows[0];
    await s.f.owner.query(
      "UPDATE mission_stage_mark_migrations.applied SET sha256=repeat('0',64) WHERE name='0001_mission_stage_marks.sql'",
    );
    await expect(migrateMissionStageMarks(s.f.owner)).rejects.toThrow(
      'Stage marks migration history mismatch',
    );
    await s.f.owner.query('UPDATE mission_stage_mark_migrations.applied SET sha256=$1', [sha256]);
    await migrateMissionStageMarks(s.f.owner);
  });

  test('the rollback hides the module and keeps every row; the detail answers as before', async () => {
    const r = await s.customerRequest();
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    expect((await s.details(r.author).detailWithStages(r.requestId)).stages).toEqual({
      notNeeded: ['visit'],
    });
    await s.f.owner.query(rollback);
    expect(await present()).toEqual({
      registry: true,
      mark_table: true,
      marker: false,
      customer_read: false,
    });
    expect(
      (
        await s.f.owner.query(
          'SELECT count(*)::int n FROM app.mission_stage_mark WHERE mission_id=$1',
          [r.missionId],
        )
      ).rows[0].n,
    ).toBe(1);
    expect(await s.marks.read(s.staff(), r.missionId)).toEqual({ installed: false });
    await expect(s.mark(s.staff(), r.missionId, 'needed', 1)).rejects.toMatchObject({
      status: 503,
    });
    // The runtime can no longer add a mark, even straight into the table.
    await expect(
      rawContext(
        s.f.runtime,
        s.staff(),
        `INSERT INTO app.mission_stage_mark(id,tenant_id,mission_id,stage,mark,version,reason,command_id,input_hash,created_by)
         VALUES($1,$2,$3,'visit','needed',2,$4,$5,$6,$7)`,
        [
          randomUUID(),
          s.intakeTenantId,
          r.missionId,
          s.reason,
          randomUUID(),
          'c'.repeat(64),
          s.users.operator.id,
        ],
      ),
    ).rejects.toMatchObject({ code: '42501' });
    const detail = await s.details(r.author).detailWithStages(r.requestId);
    expect(detail).not.toHaveProperty('stages');
    expect(detail).toEqual(await s.details(r.author).detail(r.requestId));
  });

  test('the rollback refuses, changing nothing, when the module is not installed', async () => {
    await expect(s.f.owner.query(rollback)).rejects.toThrow(
      'Stage marks rollback refused: the module is not installed',
    );
    expect(await present()).toEqual({
      registry: true,
      mark_table: true,
      marker: false,
      customer_read: false,
    });
  });
});

// The install wiring: reached only through field_modules_action=stage_marks_install, never by a base run or by the
// real-use refresh, with apply required, and installed by the local throwaway install after the real-use modules.
describe('the stage marks install wiring', () => {
  const script = readFileSync(resolve('scripts/install-customer-modules.ts'), 'utf8');
  const workflow = readFileSync(resolve('.github/workflows/install-customer-modules.yml'), 'utf8');
  const local = readFileSync(resolve('scripts/qa/local-install.ts'), 'utf8');
  const refresh = readFileSync(resolve('packages/db/src/customer-optional-refresh.ts'), 'utf8');

  test('the script takes a two-valued action that needs apply, and lists the registry after team assignment', () => {
    expect(script).toContain(
      "MISSION_STAGE_MARKS_ACTION: z.enum(['unchanged', 'install']).default('unchanged')",
    );
    expect(script).toMatch(/MISSION_STAGE_MARKS_ACTION !== 'unchanged' && !apply/);
    expect(script).toContain('Stage marks installation requires INSTALL_APPLY=yes');
    expect(script.indexOf("'mission_stage_mark_migrations'")).toBeGreaterThan(
      script.indexOf("'operator_assignment_migrations'"),
    );
  });

  test('the script calls the installer once, only inside its own block, right after team assignment', () => {
    const call = 'migrateMissionStageMarks(pool)';
    expect(script.split(call).length - 1).toBe(1);
    const at = script.indexOf(call + ';');
    expect(script.slice(at - 80, at)).toContain("v.MISSION_STAGE_MARKS_ACTION === 'install'");
    expect(at).toBeGreaterThan(script.indexOf('await migrateOperatorAssignment(pool);'));
    const installers = script.slice(
      script.indexOf('const installers'),
      script.indexOf('const pool = databasePool'),
    );
    expect(installers).not.toMatch(/stage/i);
    expect(at).toBeGreaterThan(script.indexOf("await report(apply ? 'Before install'"));
    expect(at).toBeLessThan(script.indexOf("await report('After install');"));
    expect(script).toContain(
      'Stage marks module installed or already current (no mark written, nothing shown to customers)',
    );
    expect(refresh).not.toMatch(/stage/i);
  });

  test('the workflow derives the line from field_modules_action alone and adds no input', () => {
    expect(workflow).toMatch(/^\s{12}stage_marks_install,$/m);
    expect(workflow).not.toMatch(/^\s{6}stage_marks[a-z_]*:/m);
    const lines = workflow.split('\n').filter((line) => /MISSION_STAGE_MARKS_ACTION/.test(line));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("inputs.field_modules_action == 'stage_marks_install' && 'install'");
    expect(lines[0]!.replace(/inputs\.field_modules_action/g, '')).not.toMatch(/inputs\./);
  });

  test('the local install adds the module after team assignment', () => {
    const at = local.indexOf("['stage marks', migrateMissionStageMarks]");
    expect(at).toBeGreaterThan(local.indexOf("['team assignment', migrateOperatorAssignment]"));
  });
});
