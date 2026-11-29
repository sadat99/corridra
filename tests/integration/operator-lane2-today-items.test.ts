import { beforeAll, afterAll, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { fixture, rawContext } from './support';
import { MissionService } from '../../packages/missions/src/index';
import { configureSyntheticIntake } from '../../packages/missions/src/bootstrap';
import { missionTransitions } from '../../packages/domain/src/missions';

// Option D Lane 2, PR 1: the Missions queue filters the Today views and the Missions list use, and the
// transition map the mission room reads, proved on the real database.
let f: Awaited<ReturnType<typeof fixture>>, s: MissionService;
const brief = () => ({
  objective: 'Sell in a new market',
  market: 'Spain',
  attendance: 'Yes',
  startDate: '2026-11-01',
  endDate: '2026-11-07',
  timezone: 'Europe/Madrid',
  offer: `Synthetic hotel towels ${randomUUID()}`,
  website: 'https://example.invalid/catalogue',
  outcomes: ['Relevant meetings'],
  notes: 'Synthetic test only',
  name: 'Test Person',
  company: 'Example Test Company',
  email: 'mission@example.invalid',
  acknowledged: true,
});
beforeAll(async () => {
  f = await fixture();
  s = new MissionService(f.runtime, 'unit-test-only-secret');
  await configureSyntheticIntake(f.owner, f.tenantA, f.users.owner.id);
});
afterAll(async () => {
  await f?.close();
});
const create = async () => (await s.submit(randomUUID(), brief())).id as string;
const command = (
  id: string,
  version: number,
  action: string,
  ownerId = f.users.operator.id,
  dueAt = new Date(Date.now() + 86400000).toISOString(),
) => ({
  id,
  version,
  action,
  commandId: randomUUID(),
  reason: 'Synthetic test step',
  ownerId,
  nextAction: 'Confirm target requirements',
  dueAt,
  marketCode: 'ES',
  targetProfile: 'Hospitality distributors interested in hotel towels',
});
const ids = (read: { missions: { id: string }[] }) => read.missions.map((m) => m.id);

describe('queue filters added for Option D', () => {
  test('mine returns only the missions the caller owns; everyone is the default', async () => {
    const mineId = await create();
    const otherId = await create();
    await s.command(f.users.operator.ctx, command(mineId, 1, 'qualify'));
    const mine = await s.queue(f.users.operator.ctx, 'open', 0, { mine: true });
    expect(ids(mine)).toContain(mineId);
    expect(ids(mine)).not.toContain(otherId);
    const all = await s.queue(f.users.operator.ctx, 'open');
    expect(ids(all)).toEqual(expect.arrayContaining([mineId, otherId]));
    // The intake owner is the owner here, so for the owner the other mission is "mine".
    const owners = await s.queue(f.users.owner.ctx, 'open', 0, { mine: true });
    expect(ids(owners)).toContain(otherId);
    expect(ids(owners)).not.toContain(mineId);
  });

  test('unassigned means the owner is not an eligible owner now; overdue and held stay separate', async () => {
    const lateId = await create();
    const heldId = await create();
    await s.command(
      f.users.operator.ctx,
      command(lateId, 1, 'qualify', f.users.operator.id, new Date(Date.now() + 1500).toISOString()),
    );
    await s.command(f.users.operator.ctx, command(heldId, 1, 'qualify'));
    await s.command(f.users.operator.ctx, command(heldId, 2, 'pause'));
    await new Promise((done) => setTimeout(done, 1800));
    // Revoke the operator: both missions now have an owner who is not eligible.
    await rawContext(
      f.owner,
      f.users.owner.ctx,
      'UPDATE app.membership SET revoked_at=now() WHERE tenant_id=$1 AND user_id=$2',
      [f.tenantA, f.users.operator.id],
    );
    const un = await s.queue(f.users.owner.ctx, 'open', 0, { unassigned: true });
    expect(ids(un)).toEqual(expect.arrayContaining([lateId, heldId]));
    const late = await s.queue(f.users.owner.ctx, 'overdue', 0, { unassigned: true });
    expect(ids(late)).toContain(lateId);
    const held = await s.queue(f.users.owner.ctx, 'open', 0, {
      stage: 'ON_HOLD',
      unassigned: true,
    });
    expect(ids(held)).toEqual([heldId]);
    const eligible = (await s.queue(f.users.owner.ctx, 'open')).owners.map(
      (o: { user_id: string }) => o.user_id,
    );
    expect(eligible).not.toContain(f.users.operator.id);
    await rawContext(
      f.owner,
      f.users.owner.ctx,
      'UPDATE app.membership SET revoked_at=NULL WHERE tenant_id=$1 AND user_id=$2',
      [f.tenantA, f.users.operator.id],
    );
  });

  test('updatedBefore keeps only missions not changed since the date; a bad date is refused', async () => {
    await create();
    expect(
      (await s.queue(f.users.owner.ctx, 'all', 0, { updatedBefore: '2000-01-01' })).total,
    ).toBe(0);
    const future = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const some = await s.queue(f.users.owner.ctx, 'all', 0, { updatedBefore: future });
    expect(some.total).toBeGreaterThan(0);
    expect(() =>
      s.queue(f.users.owner.ctx, 'all', 0, { updatedBefore: 'tomorrow' } as never),
    ).toThrow();
  });

  test('counts() gives the same totals as the queue for the same filter, in one count-only read', async () => {
    const counts = await s.counts(f.users.owner.ctx);
    const open = await s.queue(f.users.owner.ctx, 'open');
    const overdue = await s.queue(f.users.owner.ctx, 'overdue');
    const held = await s.queue(f.users.owner.ctx, 'open', 0, { stage: 'ON_HOLD' });
    const unassigned = await s.queue(f.users.owner.ctx, 'open', 0, { unassigned: true });
    expect([counts.open, counts.overdue, counts.held, counts.unassigned]).toEqual([
      open.total,
      overdue.total,
      held.total,
      unassigned.total,
    ]);
    expect(counts.actorId).toBe(f.users.owner.id);
    expect((await s.counts(f.users.operator.ctx)).actorId).toBe(f.users.operator.id);
    // A person outside the workspace is refused, never given a zero.
    await expect(s.counts({ ...f.users.other.ctx, tenantId: f.tenantA })).rejects.toThrow();
  });

  test('a filter the server does not know is still refused', async () => {
    expect(() => s.queue(f.users.owner.ctx, 'all', 0, { kind: 'buying' } as never)).toThrow();
  });
});

describe('with the database guards on, the room must not offer what they refuse', () => {
  // The map says what the service accepts. The database adds its own rules, which is why the room offers only the
  // ordinary next step and the stage-keeping commands (see nextSteps).
  async function toStage(stage: 'ACTIVE' | 'TARGETING') {
    const id = await create();
    let version = 1;
    for (const step of stage === 'ACTIVE'
      ? ['qualify', 'activate']
      : ['qualify', 'activate', 'targeting'])
      await s.command(f.users.owner.ctx, command(id, version++, step, f.users.owner.id));
    return { id, version };
  }
  test('an active mission cannot go to the commercial pipeline without commercial authority', async () => {
    const m = await toStage('ACTIVE');
    await expect(
      s.command(f.users.owner.ctx, command(m.id, m.version, 'pipeline', f.users.owner.id)),
    ).rejects.toThrow(/Commercial authority required/);
    // What the room does offer from this stage is accepted.
    await expect(
      s.command(f.users.owner.ctx, command(m.id, m.version, 'pause', f.users.owner.id)),
    ).resolves.toMatchObject({ version: m.version + 1 });
  });
  test('a targeting mission cannot begin introductions without an approved introduction', async () => {
    const m = await toStage('TARGETING');
    await expect(
      s.command(f.users.owner.ctx, command(m.id, m.version, 'outreach', f.users.owner.id)),
    ).rejects.toThrow(/Approved introduction required/);
  });
});

describe('missionTransitions is exactly what MissionService.command accepts', () => {
  const actions = [
    'qualify',
    'activate',
    'targeting',
    'outreach',
    'meetings',
    'followup',
    'pipeline',
    'close',
    'pause',
    'resume',
    'cancel',
  ];
  // The database adds its own preconditions for the later stages (an approved introduction, commercial
  // authority). Those are not the transition map, so they are switched off here; the map is what the service's
  // own stage logic accepts.
  beforeAll(async () => {
    await f.owner.query('ALTER TABLE app.mission DISABLE TRIGGER mission_guard');
    await f.owner.query('ALTER TABLE app.mission DISABLE TRIGGER commercial_qualification');
  });
  afterAll(async () => {
    try {
      await f.owner.query('ALTER TABLE app.mission ENABLE TRIGGER mission_guard');
    } finally {
      await f.owner.query('ALTER TABLE app.mission ENABLE TRIGGER commercial_qualification');
    }
  });
  const forward: Record<string, string> = {
    DRAFT: 'qualify',
    QUALIFICATION: 'activate',
    ACTIVE: 'targeting',
    TARGETING: 'outreach',
    OUTREACH: 'meetings',
    MEETINGS: 'followup',
    FOLLOW_UP: 'pipeline',
    COMMERCIAL_PIPELINE: 'close',
  };
  const order = [
    'DRAFT',
    'QUALIFICATION',
    'ACTIVE',
    'TARGETING',
    'OUTREACH',
    'MEETINGS',
    'FOLLOW_UP',
    'COMMERCIAL_PIPELINE',
  ];
  async function walkTo(stage: string) {
    const id = await create();
    let version = 1;
    const to = stage === 'ON_HOLD' ? 'ACTIVE' : stage;
    for (const step of order.slice(0, order.indexOf(to)))
      await s.command(f.users.owner.ctx, command(id, version++, forward[step]!, f.users.owner.id));
    if (stage === 'ON_HOLD')
      await s.command(f.users.owner.ctx, command(id, version++, 'pause', f.users.owner.id));
    return { id, version };
  }
  for (const stage of [...order, 'ON_HOLD']) {
    test(`${stage}: every listed command is accepted and every other command is refused`, async () => {
      const allowed = missionTransitions[stage]!;
      const probe = await walkTo(stage);
      for (const action of actions.filter((a) => !allowed.includes(a)))
        await expect(
          s.command(f.users.owner.ctx, command(probe.id, probe.version, action, f.users.owner.id)),
          `${stage} must refuse ${action}`,
        ).rejects.toThrow();
      for (const action of allowed) {
        const fresh = await walkTo(stage);
        await expect(
          s.command(f.users.owner.ctx, command(fresh.id, fresh.version, action, f.users.owner.id)),
          `${stage} must accept ${action}`,
        ).resolves.toMatchObject({ version: fresh.version + 1 });
      }
    }, 60000);
  }
});
