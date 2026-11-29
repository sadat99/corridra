import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { assignmentFixture, inDays, type AssignmentFixture } from './operator-assignment-support';
import { migrateCustomerRealUse } from '../../packages/db/src/customer-real-use-migrate';
import { migrateOperatorAssignment } from '../../packages/db/src/operator-assignment-migrate';

// ADR-094 installer: refused without the real-use modules, inert until installed (every read says so and every write is
// refused, never a guess), installed once with its file hash recorded, a second run changes nothing, an edited history is
// refused, and installing changes no existing row.
let s: AssignmentFixture;
const snapshot = async () =>
  (
    await s.f.owner.query(`SELECT
      (SELECT string_agg(to_jsonb(m)::text,'|' ORDER BY m.id) FROM app.mission m) AS missions,
      (SELECT count(*)::int FROM app.mission_command) AS commands,
      (SELECT count(*)::int FROM app.membership) AS memberships,
      (SELECT count(*)::int FROM app.domain_event) AS events`)
  ).rows[0];

beforeAll(async () => {
  s = await assignmentFixture({ install: false, realUse: false });
}, 240000);
afterAll(async () => {
  await s?.f.close();
});

describe('team assignment installer', () => {
  test('refuses to install before the real-use modules and writes nothing', async () => {
    await expect(migrateOperatorAssignment(s.f.owner)).rejects.toThrow(
      'The customer real-use modules are not installed',
    );
    expect(
      (
        await s.f.owner.query(
          "SELECT to_regclass('operator_assignment_migrations.applied') IS NULL AND to_regclass('app.mission_assignment_batch') IS NULL AS clean",
        )
      ).rows[0].clean,
    ).toBe(true);
  });

  test('before the install every read says not installed and every write is refused with 503', async () => {
    await migrateCustomerRealUse(s.f.owner);
    const id = await s.intakeMission();
    expect(await s.service.todayCounts(s.f.users.owner.ctx)).toBeNull();
    expect(await s.service.flags(s.f.users.owner.ctx, [id])).toBeNull();
    expect((await s.service.history(s.f.users.owner.ctx, id)).installed).toBe(false);
    await expect(
      s.service.bulkAssign(s.f.users.owner.ctx, {
        commandId: randomUUID(),
        ownerId: s.f.users.operator.id,
        reason: 'Assign before the module exists',
        items: [{ missionId: id, expectedVersion: 1 }],
      }),
    ).rejects.toMatchObject({ status: 503 });
    await expect(
      s.service.setServiceTarget(s.f.users.owner.ctx, {
        commandId: randomUUID(),
        missionId: id,
        expectedTargetVersion: 0,
        targetAt: inDays(3),
        reason: 'A commitment before the module exists',
      }),
    ).rejects.toMatchObject({ status: 503 });
  });

  test('installs once, records its file, a second run is a no-op and no existing row changes', async () => {
    const before = await snapshot();
    await migrateOperatorAssignment(s.f.owner);
    const applied = (
      await s.f.owner.query('SELECT name,sha256 FROM operator_assignment_migrations.applied')
    ).rows;
    expect(applied.map((r) => r.name)).toEqual(['0001_operator_assignment.sql']);
    await migrateOperatorAssignment(s.f.owner);
    expect(
      (await s.f.owner.query('SELECT name,sha256 FROM operator_assignment_migrations.applied'))
        .rows,
    ).toEqual(applied);
    expect(await snapshot()).toEqual(before);
    // Installed, the reads answer.
    expect(await s.service.todayCounts(s.f.users.owner.ctx)).toMatchObject({
      placeholderMissions: { n: 1 },
    });
    // The runtime cannot read the install record.
    await expect(
      s.f.runtime.query('SELECT * FROM operator_assignment_migrations.applied'),
    ).rejects.toThrow();
  });

  test('an edited install history is refused', async () => {
    await s.f.owner.query(
      "UPDATE operator_assignment_migrations.applied SET sha256=repeat('0',64) WHERE name='0001_operator_assignment.sql'",
    );
    await expect(migrateOperatorAssignment(s.f.owner)).rejects.toThrow(
      'Team assignment migration history mismatch',
    );
  });
});
