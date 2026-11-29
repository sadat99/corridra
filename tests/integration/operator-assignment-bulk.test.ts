import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { rawContext } from './support';
import { assignmentFixture, type AssignmentFixture } from './operator-assignment-support';

// ADR-094 D2 on a real database: bulk assignment by an owner or admin with a fresh authenticator check, an exact result
// per mission, append-only history and audit, idempotent retries, and refusals for every other role and path.
let s: AssignmentFixture;
const reason = 'Owner review of intake placeholders';
const item = (missionId: string, expectedVersion = 1) => ({ missionId, expectedVersion });
const bulk = (ownerId: string, items: { missionId: string; expectedVersion: number }[]) => ({
  commandId: randomUUID(),
  ownerId,
  reason,
  items,
});
const count = async (sql: string, args: unknown[] = []) =>
  (await s.f.owner.query(sql, args)).rows[0].n as number;

beforeAll(async () => {
  s = await assignmentFixture();
}, 240000);
afterAll(async () => {
  await s?.f.close();
});

describe('bulk assignment', () => {
  test('an owner assigns three missions: each version +1, next action and due unchanged, history, events and audit', async () => {
    const ids = [await s.intakeMission(), await s.intakeMission(), await s.intakeMission()];
    const before = await Promise.all(ids.map(s.mission));
    const events = await count(
      "SELECT count(*)::int n FROM app.domain_event WHERE type='mission.update'",
    );
    const audits = await count(
      "SELECT count(*)::int n FROM app.audit_event WHERE action='mission.update'",
    );
    const answer = await s.service.bulkAssign(
      s.f.users.owner.ctx,
      bulk(
        s.f.users.operator.id,
        ids.map((id) => item(id)),
      ),
    );
    expect(answer.replayed).toBe(false);
    expect(answer.results).toEqual(
      ids.map((missionId) => ({ missionId, outcome: 'ASSIGNED', version: 2 })),
    );
    for (const [i, id] of ids.entries()) {
      const after = await s.mission(id);
      expect(after.owner_id).toBe(s.f.users.operator.id);
      expect(after.version).toBe(2);
      expect(after.next_action).toBe(before[i]!.next_action);
      expect(after.due_at).toEqual(before[i]!.due_at);
    }
    expect(
      await count("SELECT count(*)::int n FROM app.domain_event WHERE type='mission.update'"),
    ).toBe(events + 3);
    expect(
      await count("SELECT count(*)::int n FROM app.audit_event WHERE action='mission.update'"),
    ).toBe(audits + 3);
    const history = (
      await s.f.owner.query(
        "SELECT mission_id,actor_id,resulting_version,details FROM app.mission_command WHERE action='bulk_assign' AND mission_id=ANY($1::uuid[])",
        [ids],
      )
    ).rows;
    expect(history).toHaveLength(3);
    for (const row of history) {
      expect(row.actor_id).toBe(s.f.users.owner.id);
      expect(row.resulting_version).toBe(2);
      expect(row.details).toMatchObject({
        batchId: answer.batchId,
        previousOwnerId: s.f.users.owner.id,
        ownerId: s.f.users.operator.id,
      });
    }
    // The batch and its four rows are events too (ids and versions only).
    expect(
      await count(
        "SELECT count(*)::int n FROM app.domain_event WHERE type IN ('mission_assignment_batch.insert','mission_assignment_result.insert') AND aggregate_id IN (SELECT id::text FROM app.mission_assignment_batch WHERE id=$1 UNION SELECT id::text FROM app.mission_assignment_result WHERE batch_id=$1)",
        [answer.batchId],
      ),
    ).toBe(4);
    // The mission room reads the same history.
    const room = await s.service.history(s.f.users.owner.ctx, ids[0]!);
    expect(room.assignments).toEqual([
      expect.objectContaining({
        batchId: answer.batchId,
        actorId: s.f.users.owner.id,
        previousOwnerId: s.f.users.owner.id,
        newOwnerId: s.f.users.operator.id,
        reason,
      }),
    ]);
  });

  test('an admin may assign, and may name themself; that is recorded like any other assignment', async () => {
    const id = await s.intakeMission();
    const answer = await s.service.bulkAssign(s.admin.ctx, bulk(s.admin.id, [item(id)]));
    expect(answer.results).toEqual([{ missionId: id, outcome: 'ASSIGNED', version: 2 }]);
    expect((await s.mission(id)).owner_id).toBe(s.admin.id);
  });

  test('a mixed batch answers STALE, CLOSED, UNCHANGED, NOT_FOUND and ASSIGNED in the order given, and only the assigned one changes', async () => {
    const stale = await s.intakeMission();
    const closed = await s.intakeMission();
    const unchanged = await s.intakeMission();
    const fine = await s.intakeMission();
    const elsewhere = await s.member(s.f.tenantB, 'owner', 'south owner');
    await s.missions.command(
      s.f.users.owner.ctx,
      s.command(stale, 1, 'assign', s.f.users.owner.id),
    );
    await s.missions.command(
      s.f.users.owner.ctx,
      s.command(closed, 1, 'cancel', s.f.users.owner.id),
    );
    const missing = randomUUID();
    const answer = await s.service.bulkAssign(
      s.f.users.owner.ctx,
      bulk(s.f.users.owner.id, [
        item(fine),
        item(stale),
        item(closed, 2),
        item(unchanged),
        item(missing),
      ]),
    );
    // The fine one is already the owner's too, so it is UNCHANGED: assign it to the operator in a second batch.
    expect(answer.results.map((r) => r.outcome)).toEqual([
      'UNCHANGED',
      'STALE',
      'CLOSED',
      'UNCHANGED',
      'NOT_FOUND',
    ]);
    expect(answer.results[1]).toEqual({ missionId: stale, outcome: 'STALE', version: 2 });
    expect(answer.results[4]).toEqual({ missionId: missing, outcome: 'NOT_FOUND', version: null });
    const second = await s.service.bulkAssign(
      s.f.users.owner.ctx,
      bulk(s.f.users.operator.id, [item(stale, 1), item(fine), item(closed, 2)]),
    );
    expect(second.results.map((r) => r.outcome)).toEqual(['STALE', 'ASSIGNED', 'CLOSED']);
    expect((await s.mission(stale)).owner_id).toBe(s.f.users.owner.id);
    expect((await s.mission(closed)).status).toBe('CANCELLED');
    expect((await s.mission(fine)).owner_id).toBe(s.f.users.operator.id);
    expect(elsewhere.id).toBeTruthy();
  });

  test('a mission rule that refuses one item makes it REFUSED with nothing changed, the other is ASSIGNED, and a retry replays both', async () => {
    const refused = await s.intakeMission();
    const fine = await s.intakeMission();
    // A test-only rule on this throwaway database, standing in for any mission rule that raises check_violation (such as
    // the commitment trigger on another path): it refuses every update of one mission.
    await s.f.owner
      .query(`CREATE FUNCTION app.test_refuse_one_mission() RETURNS trigger LANGUAGE plpgsql AS $f$
      BEGIN IF OLD.id='${refused}'::uuid THEN RAISE EXCEPTION 'Test rule refuses this mission' USING ERRCODE='23514'; END IF;
      RETURN NEW; END $f$`);
    await s.f.owner.query(
      'CREATE TRIGGER test_refuse_one_mission BEFORE UPDATE ON app.mission FOR EACH ROW EXECUTE FUNCTION app.test_refuse_one_mission()',
    );
    try {
      const before = await s.mission(refused);
      const input = bulk(s.f.users.operator.id, [item(refused), item(fine)]);
      const answer = await s.service.bulkAssign(s.f.users.owner.ctx, input);
      expect(answer.results).toEqual([
        { missionId: refused, outcome: 'REFUSED', version: 1 },
        { missionId: fine, outcome: 'ASSIGNED', version: 2 },
      ]);
      const after = await s.mission(refused);
      expect(after.owner_id).toBe(before.owner_id);
      expect(after.version).toBe(1);
      expect(
        await count(
          "SELECT count(*)::int n FROM app.mission_command WHERE action='bulk_assign' AND mission_id=$1",
          [refused],
        ),
      ).toBe(0);
      expect(
        await count(
          "SELECT count(*)::int n FROM app.mission_assignment_result WHERE mission_id=$1 AND outcome='REFUSED' AND previous_owner_id IS NULL",
          [refused],
        ),
      ).toBe(1);
      expect((await s.mission(fine)).owner_id).toBe(s.f.users.operator.id);
      expect(await s.service.bulkAssign(s.f.users.owner.ctx, input)).toEqual({
        ...answer,
        replayed: true,
      });
      expect((await s.mission(refused)).version).toBe(1);
    } finally {
      await s.f.owner.query('DROP TRIGGER test_refuse_one_mission ON app.mission');
      await s.f.owner.query('DROP FUNCTION app.test_refuse_one_mission()');
    }
  });

  test('two batches race for one mission at one version: one ASSIGNED, the other STALE', async () => {
    const id = await s.intakeMission();
    const [a, b] = await Promise.all([
      s.service.bulkAssign(s.f.users.owner.ctx, bulk(s.f.users.operator.id, [item(id)])),
      s.service.bulkAssign(s.admin.ctx, bulk(s.admin.id, [item(id)])),
    ]);
    const outcomes = [a.results[0]!.outcome, b.results[0]!.outcome].sort();
    expect(outcomes).toEqual(['ASSIGNED', 'STALE']);
    expect((await s.mission(id)).version).toBe(2);
  });

  test('a retry with the same command and input answers the recorded result once; the same command with other input is refused', async () => {
    const id = await s.intakeMission();
    const input = bulk(s.f.users.operator.id, [item(id)]);
    const first = await s.service.bulkAssign(s.f.users.owner.ctx, input);
    const again = await s.service.bulkAssign(s.f.users.owner.ctx, input);
    expect(again).toEqual({ ...first, replayed: true });
    expect((await s.mission(id)).version).toBe(2);
    expect(
      await count(
        "SELECT count(*)::int n FROM app.mission_command WHERE action='bulk_assign' AND mission_id=$1",
        [id],
      ),
    ).toBe(1);
    await expect(
      s.service.bulkAssign(s.f.users.owner.ctx, {
        ...input,
        reason: 'A different reason for the same key',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  test('an expired authenticator check is refused with nothing written, then the same command succeeds once after the check', async () => {
    const id = await s.intakeMission();
    const input = bulk(s.f.users.operator.id, [item(id)]);
    const batches = await count('SELECT count(*)::int n FROM app.mission_assignment_batch');
    await s.checkedAgo(s.f.users.owner.sessionId, 6);
    await expect(s.service.bulkAssign(s.f.users.owner.ctx, input)).rejects.toMatchObject({
      status: 401,
      code: 'STEP_UP_REQUIRED',
    });
    // Directly at the database too: the function itself refuses without a fresh check.
    await expect(
      rawContext(
        s.f.runtime,
        s.f.users.owner.ctx,
        'SELECT app.bulk_assign_missions($1,$2,$3,$4::jsonb)',
        [input.commandId, input.ownerId, input.reason, JSON.stringify(input.items)],
      ),
    ).rejects.toMatchObject({ code: '42501' });
    expect(await count('SELECT count(*)::int n FROM app.mission_assignment_batch')).toBe(batches);
    expect((await s.mission(id)).version).toBe(1);
    await s.checkedAgo(s.f.users.owner.sessionId, 0);
    const done = await s.service.bulkAssign(s.f.users.owner.ctx, input);
    expect(done.results[0]!.outcome).toBe('ASSIGNED');
    expect((await s.service.bulkAssign(s.f.users.owner.ctx, input)).replayed).toBe(true);
  });

  test('operator, reviewer, viewer, another workspace and a signed-out caller are refused and nothing is written', async () => {
    const id = await s.intakeMission();
    const batches = await count('SELECT count(*)::int n FROM app.mission_assignment_batch');
    for (const who of ['operator', 'reviewer', 'viewer'] as const) {
      await expect(
        s.service.bulkAssign(s.f.users[who].ctx, bulk(s.f.users[who].id, [item(id)])),
      ).rejects.toMatchObject({ status: 403 });
      // Straight at the database, so no path skips the role check (operator self-claim included).
      await expect(
        rawContext(
          s.f.runtime,
          s.f.users[who].ctx,
          'SELECT app.bulk_assign_missions($1,$2,$3,$4::jsonb)',
          [randomUUID(), s.f.users[who].id, reason, JSON.stringify([item(id)])],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    }
    await expect(
      s.service.bulkAssign(
        { ...s.f.users.other.ctx, tenantId: s.f.tenantA },
        bulk(s.f.users.other.id, [item(id)]),
      ),
    ).rejects.toThrow();
    await expect(
      s.service.bulkAssign(
        { token: 'f'.repeat(64), tenantId: s.f.tenantA, purpose: 'synthetic_validation' },
        bulk(s.f.users.owner.id, [item(id)]),
      ),
    ).rejects.toThrow();
    expect(await count('SELECT count(*)::int n FROM app.mission_assignment_batch')).toBe(batches);
    expect((await s.mission(id)).version).toBe(1);
    // The runtime can write none of the new tables directly.
    await expect(
      rawContext(
        s.f.runtime,
        s.f.users.owner.ctx,
        'INSERT INTO app.mission_service_target(tenant_id,mission_id,version,target_at,reason,set_by,command_id,input_hash) VALUES($1,$2,1,now(),$3,$4,$5,$6)',
        [s.f.tenantA, id, reason, s.f.users.owner.id, randomUUID(), 'a'.repeat(64)],
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  test('the new owner must be eligible: a revoked member is refused', async () => {
    const id = await s.intakeMission();
    const leaving = await s.member(s.f.tenantA, 'operator', 'leaving operator');
    await s.asService(
      'UPDATE app.membership SET revoked_at=now() WHERE tenant_id=$1 AND user_id=$2',
      [s.f.tenantA, leaving.id],
    );
    await expect(
      s.service.bulkAssign(s.f.users.owner.ctx, bulk(leaving.id, [item(id)])),
    ).rejects.toMatchObject({
      status: 409,
      message: 'Choose an active owner, admin or operator of this workspace',
    });
    expect((await s.mission(id)).version).toBe(1);
  });

  test('an admin demoted to operator after reading the list is refused when the command arrives', async () => {
    const id = await s.intakeMission();
    const demoted = await s.member(s.f.tenantA, 'admin', 'demoted admin');
    const read = await s.missions.queue(demoted.ctx, 'open');
    expect(read.missions.some((m: { id: string }) => m.id === id)).toBe(true);
    await s.asService(
      "UPDATE app.membership SET role='operator' WHERE tenant_id=$1 AND user_id=$2",
      [s.f.tenantA, demoted.id],
    );
    await expect(
      s.service.bulkAssign(demoted.ctx, bulk(demoted.id, [item(id)])),
    ).rejects.toMatchObject({ status: 403 });
    expect((await s.mission(id)).owner_id).toBe(s.f.users.owner.id);
  });

  test("workspace isolation: another workspace's batches are invisible, and its mission ids answer NOT_FOUND without detail", async () => {
    const south = await s.member(s.f.tenantB, 'admin', 'south admin');
    const id = await s.intakeMission();
    const answer = await s.service.bulkAssign(
      s.f.users.owner.ctx,
      bulk(s.f.users.operator.id, [item(id)]),
    );
    const seen = await rawContext(
      s.f.runtime,
      s.f.users.other.ctx,
      'SELECT (SELECT count(*)::int FROM app.mission_assignment_batch) AS batches,(SELECT count(*)::int FROM app.mission_assignment_result) AS results',
    );
    expect(seen.rows[0]).toEqual({ batches: 0, results: 0 });
    const own = await rawContext(
      s.f.runtime,
      s.f.users.viewer.ctx,
      'SELECT count(*)::int n FROM app.mission_assignment_batch WHERE id=$1',
      [answer.batchId],
    );
    expect(own.rows[0].n).toBe(1);
    const probe = await s.service.bulkAssign(
      s.f.users.other.ctx,
      bulk(s.f.users.other.id, [item(id)]),
    );
    expect(probe.results).toEqual([{ missionId: id, outcome: 'NOT_FOUND', version: null }]);
    expect(south.id).toBeTruthy();
  });

  test('assignment rows are append only: update and delete are refused', async () => {
    for (const table of ['mission_assignment_batch', 'mission_assignment_result']) {
      await expect(s.f.owner.query(`UPDATE app.${table} SET created_at=now()`)).rejects.toThrow(
        /Immutable record/,
      );
      await expect(s.f.owner.query(`DELETE FROM app.${table}`)).rejects.toThrow(/Immutable record/);
    }
  });

  test('a batch of 50 finishes inside two seconds on the test database', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 50; i++) ids.push(await s.intakeMission(`Company ${i}`));
    const started = Date.now();
    const answer = await s.service.bulkAssign(
      s.f.users.owner.ctx,
      bulk(
        s.f.users.operator.id,
        ids.map((id) => item(id)),
      ),
    );
    expect(Date.now() - started).toBeLessThan(2000);
    expect(answer.results.every((r) => r.outcome === 'ASSIGNED')).toBe(true);
    await expect(
      s.service.bulkAssign(
        s.f.users.owner.ctx,
        bulk(
          s.f.users.operator.id,
          [...ids, randomUUID()].map((id) => item(id)),
        ),
      ),
    ).rejects.toThrow();
  }, 120000);
});
