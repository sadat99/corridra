import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { rawContext } from './support';
import { assignmentFixture, inDays, type AssignmentFixture } from './operator-assignment-support';

// ADR-094 D3 on a real database: service targets by owner or admin, the next action by its accountable owner, both as
// append-only versions with a stale check, and the due date kept within the commitment on every path.
let s: AssignmentFixture;
const why = 'Customer asked for a firm date';
const target = (missionId: string, expectedTargetVersion: number, days: number) => ({
  commandId: randomUUID(),
  missionId,
  expectedTargetVersion,
  targetAt: inDays(days),
  reason: why,
});
const next = (
  missionId: string,
  expectedVersion: number,
  days: number,
  nextAction = 'Call the customer about samples',
) => ({
  commandId: randomUUID(),
  missionId,
  expectedVersion,
  nextAction,
  dueAt: inDays(days),
  reason: 'Planned after the call',
});

beforeAll(async () => {
  s = await assignmentFixture();
}, 240000);
afterAll(async () => {
  await s?.f.close();
});

describe('service targets', () => {
  test('an admin sets version 1, then version 2; each is a new row and the mission itself is unchanged', async () => {
    const id = await s.intakeMission();
    const first = await s.service.setServiceTarget(s.admin.ctx, target(id, 0, 10));
    expect(first).toMatchObject({ state: 'saved', targetVersion: 1, replayed: false });
    const second = await s.service.setServiceTarget(s.f.users.owner.ctx, target(id, 1, 12));
    expect(second).toMatchObject({ state: 'saved', targetVersion: 2 });
    expect((await s.mission(id)).version).toBe(1);
    const history = await s.service.history(s.f.users.viewer.ctx, id);
    expect(history.targets.map((t) => t.version)).toEqual([2, 1]);
    expect(history.target.version).toBe(2);
    expect(history.can).toEqual({ setTarget: false, changeNextAction: false });
    expect((await s.service.history(s.admin.ctx, id)).can.setTarget).toBe(true);
    const commands = await s.f.owner.query(
      "SELECT resulting_version,details FROM app.mission_command WHERE action='service_target' AND mission_id=$1 ORDER BY created_at",
      [id],
    );
    expect(commands.rows.map((r) => r.details.targetVersion)).toEqual([1, 2]);
    expect(commands.rows.every((r) => r.resulting_version === 1)).toBe(true);
  });

  test('a stale target version answers the current target and writes nothing; a retry replays once', async () => {
    const id = await s.intakeMission();
    const input = target(id, 0, 10);
    await s.service.setServiceTarget(s.admin.ctx, input);
    expect(await s.service.setServiceTarget(s.admin.ctx, input)).toMatchObject({
      state: 'saved',
      replayed: true,
      targetVersion: 1,
    });
    const stale = await s.service.setServiceTarget(s.f.users.owner.ctx, target(id, 0, 20));
    expect(stale).toMatchObject({ state: 'stale', current: { targetVersion: 1 } });
    expect(
      (
        await s.f.owner.query(
          'SELECT count(*)::int n FROM app.mission_service_target WHERE mission_id=$1',
          [id],
        )
      ).rows[0].n,
    ).toBe(1);
    await expect(
      s.service.setServiceTarget(s.admin.ctx, { ...input, reason: 'Other words for the same key' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  test('operator, reviewer and viewer are refused; a past or far time is refused', async () => {
    const id = await s.intakeMission();
    for (const who of ['operator', 'reviewer', 'viewer'] as const)
      await expect(
        s.service.setServiceTarget(s.f.users[who].ctx, target(id, 0, 5)),
      ).rejects.toMatchObject({ status: 403 });
    await expect(
      rawContext(
        s.f.runtime,
        s.f.users.operator.ctx,
        "SELECT app.set_mission_service_target($1,$2,0,now()+interval '5 days',$3)",
        [randomUUID(), id, why],
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(s.service.setServiceTarget(s.admin.ctx, target(id, 0, -1))).rejects.toMatchObject({
      status: 400,
    });
    await expect(s.service.setServiceTarget(s.admin.ctx, target(id, 0, 400))).rejects.toMatchObject(
      { status: 400 },
    );
  });

  test('no fresh authenticator check is asked for a commitment', async () => {
    const id = await s.intakeMission();
    await s.checkedAgo(s.admin.sessionId, 30);
    expect(await s.service.setServiceTarget(s.admin.ctx, target(id, 0, 5))).toMatchObject({
      state: 'saved',
    });
    await s.checkedAgo(s.admin.sessionId, 0);
  });
});

describe('next actions', () => {
  test('the operator who owns the mission changes it; another operator is refused; history keeps every version', async () => {
    const id = await s.intakeMission();
    await s.service.bulkAssign(s.f.users.owner.ctx, {
      commandId: randomUUID(),
      ownerId: s.f.users.operator.id,
      reason: 'Hand this one to the operator',
      items: [{ missionId: id, expectedVersion: 1 }],
    });
    const before = await s.mission(id);
    const saved = await s.service.setNextAction(s.f.users.operator.ctx, next(id, 2, 3));
    expect(saved).toMatchObject({ state: 'saved', version: 3 });
    const after = await s.mission(id);
    expect(after.next_action).toBe('Call the customer about samples');
    expect(after.owner_id).toBe(before.owner_id);
    expect(after.status).toBe(before.status);
    const other = await s.member(s.f.tenantA, 'operator', 'second operator');
    await expect(s.service.setNextAction(other.ctx, next(id, 3, 4))).rejects.toMatchObject({
      status: 403,
    });
    expect(
      await s.service.setNextAction(s.admin.ctx, next(id, 3, 4, 'Send the sample list')),
    ).toMatchObject({ version: 4 });
    for (const who of ['reviewer', 'viewer'] as const)
      await expect(
        s.service.setNextAction(s.f.users[who].ctx, next(id, 4, 4)),
      ).rejects.toMatchObject({ status: 403 });
    const history = await s.service.history(s.f.users.operator.ctx, id);
    expect(history.nextActions.map((v) => [v.missionVersion, v.nextAction])).toEqual([
      [4, 'Send the sample list'],
      [3, 'Call the customer about samples'],
    ]);
    expect(history.can.changeNextAction).toBe(true);
    expect((await s.service.history(other.ctx, id)).can.changeNextAction).toBe(false);
  });

  test('a stale mission version answers the current next action and writes nothing', async () => {
    const id = await s.intakeMission();
    await s.service.setNextAction(s.f.users.owner.ctx, next(id, 1, 3));
    const stale = await s.service.setNextAction(s.admin.ctx, next(id, 1, 5, 'Something else'));
    expect(stale).toMatchObject({
      state: 'stale',
      current: { version: 2, nextAction: 'Call the customer about samples' },
    });
    expect((await s.mission(id)).version).toBe(2);
  });

  test('while a commitment exists no path moves the due date past it; with no commitment nothing is refused', async () => {
    const id = await s.intakeMission();
    expect(await s.service.setNextAction(s.f.users.owner.ctx, next(id, 1, 30))).toMatchObject({
      state: 'saved',
    });
    await s.service.setServiceTarget(s.admin.ctx, target(id, 0, 40));
    await expect(
      s.service.setNextAction(s.f.users.owner.ctx, next(id, 2, 45)),
    ).rejects.toMatchObject({ status: 422 });
    // The individual assign command meets the same rule.
    await expect(
      s.missions.command(
        s.f.users.owner.ctx,
        s.command(id, 2, 'assign', s.f.users.owner.id, inDays(45)),
      ),
    ).rejects.toThrow(/after the commitment/);
    expect(await s.service.setNextAction(s.f.users.owner.ctx, next(id, 2, 35))).toMatchObject({
      version: 3,
    });
    // A command that leaves the due date alone is not refused.
    await s.missions.command(
      s.f.users.owner.ctx,
      s.command(id, 3, 'assign', s.f.users.operator.id, inDays(35)),
    );
    const flags = await s.service.flags(s.f.users.viewer.ctx, [id]);
    expect(flags?.[0]).toMatchObject({ targetBreached: false, intakePlaceholder: false });
  });

  test('target and next-action rows are append only', async () => {
    for (const table of ['mission_service_target', 'mission_next_action_version']) {
      await expect(s.f.owner.query(`UPDATE app.${table} SET created_at=now()`)).rejects.toThrow(
        /Immutable record/,
      );
      await expect(s.f.owner.query(`DELETE FROM app.${table}`)).rejects.toThrow(/Immutable record/);
    }
  });
});
