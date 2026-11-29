import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { rawContext } from './support';
import {
  containsLeak,
  containsValue,
  stageMarkFixture,
  type StageMarkFixture,
} from './mission-stage-marks-support';
import type { RequestContext } from '../../packages/db/src/index';

// ADR-097, real database and real roles. A1: who may mark Visit not needed, and retries. A2: the truth guard. A3:
// append-only, undo and the version race. A4: one event per mark, ids and version only, the reason nowhere. A5: the
// customer read answers stage names only, to the request's own current member on the same side, while no visit was entered.
let s: StageMarkFixture;
beforeAll(async () => {
  s = await stageMarkFixture();
}, 240000);
beforeEach(async () => {
  await s.freshChecks();
});
afterAll(async () => {
  await s?.f.close();
  vi.unstubAllEnvs();
});

const insert = `INSERT INTO app.mission_stage_mark(id,tenant_id,mission_id,stage,mark,version,reason,command_id,input_hash,created_by)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`;
/** A mark written straight into the table under a staff session, so the policies and the guard decide alone. */
const raw = (
  ctx: RequestContext,
  missionId: string,
  createdBy: string,
  overrides: { stage?: string; mark?: string; version?: number; reason?: string } = {},
) =>
  rawContext(s.f.runtime, ctx, insert, [
    randomUUID(),
    s.intakeTenantId,
    missionId,
    overrides.stage ?? 'visit',
    overrides.mark ?? 'not_needed',
    overrides.version ?? 1,
    overrides.reason ?? s.reason,
    randomUUID(),
    'a'.repeat(64),
    createdBy,
  ]);
const count = async (missionId: string) =>
  (
    await s.f.owner.query(
      'SELECT count(*)::int n FROM app.mission_stage_mark WHERE mission_id=$1',
      [missionId],
    )
  ).rows[0].n as number;

describe('the leak check every privacy assertion here uses', () => {
  // Built from short parts at run time, so no uuid-shaped literal sits in the source.
  const id = ['cafe1234', '5521', '4abc', '8def', ['0123', '4567', '89ab'].join('')].join('-');
  test('does not count a word that only sits inside a uuid, a time or a hash', () => {
    const clean = {
      id,
      at: '2026-11-29T14:44:21.448Z',
      hash: 'cafe'.repeat(16),
      payload: { id, version: 1, revoked: false },
    };
    for (const word of ['cafe', '5521', '4abc', '14', 'cafecafe'])
      expect(containsLeak(clean, word)).toBe(false);
    expect(containsLeak(new Error(`Mission ${id} refused`), 'cafe')).toBe(false);
    expect(containsValue({ items: [`prefix-${id}`] }, id)).toBe(false);
  });
  test('catches the word itself, whole, in text, an object, a nested payload or an error', () => {
    expect(containsLeak({ id, note: 'see cafe here' }, 'cafe')).toBe(true);
    expect(containsLeak({ payload: { id, reason: 'QUOKKA-5521 x' } }, 'QUOKKA-5521')).toBe(true);
    expect(containsLeak('QUOKKA-5521', 'QUOKKA-5521')).toBe(true);
    const error = Object.assign(new Error('Refused'), {
      detail: 'Failing row contains (QUOKKA-5521)',
    });
    expect(containsLeak(error, 'QUOKKA-5521')).toBe(true);
    // A longer word that merely starts with it is not the word.
    expect(containsLeak({ note: 'cafeteria' }, 'cafe')).toBe(false);
    expect(containsValue({ items: [{ by: id.toUpperCase() }] }, id)).toBe(true);
    expect(containsValue({ [id]: true }, id)).toBe(true);
  });
});

describe('A1 who may mark Visit not needed', () => {
  test('an owner, admin-level role or operator with a fresh check marks it, in their own name', async () => {
    const id = await s.mission();
    const done = await s.mark(s.staff(), id, 'not_needed', 0);
    expect(done).toMatchObject({ replayed: false, mark: 'not_needed', version: 1 });
    const row = (
      await s.f.owner.query('SELECT created_by,stage FROM app.mission_stage_mark WHERE id=$1', [
        done.id,
      ])
    ).rows[0];
    expect(row).toEqual({ created_by: s.users.operator.id, stage: 'visit' });
    const other = await s.mission();
    expect(await s.mark(s.staff(s.users.owner), other, 'not_needed', 0)).toMatchObject({
      version: 1,
    });
  });

  test('a reviewer or viewer is refused by the service and by the database policies', async () => {
    const id = await s.mission();
    for (const who of [s.users.reviewer, s.users.viewer]) {
      await expect(s.mark(s.staff(who), id, 'not_needed', 0)).rejects.toMatchObject({
        status: 403,
      });
      await expect(raw(s.staff(who), id, who.id)).rejects.toMatchObject({ code: '42501' });
    }
    expect(await count(id)).toBe(0);
    // Recovery: an operator of the same workspace can still mark it.
    expect(await s.mark(s.staff(), id, 'not_needed', 0)).toMatchObject({ version: 1 });
  });

  test('another workspace cannot mark it, by the service or by naming the row directly', async () => {
    const id = await s.mission();
    await expect(
      s.mark({ ...s.users.other.ctx, tenantId: s.intakeTenantId }, id, 'not_needed', 0),
    ).rejects.toMatchObject({ status: 403 });
    await expect(raw(s.users.other.ctx, id, s.users.other.id)).rejects.toMatchObject({
      code: '42501',
    });
    // From its own workspace the mission does not exist.
    await expect(s.mark(s.users.other.ctx, id, 'not_needed', 0)).rejects.toMatchObject({
      status: 404,
    });
    expect(await count(id)).toBe(0);
  });

  test('a stale authenticator check is asked to confirm again, and the database refuses it too', async () => {
    const id = await s.mission();
    await s.staleCheck(s.users.operator.sessionId);
    await expect(s.mark(s.staff(), id, 'not_needed', 0)).rejects.toMatchObject({
      status: 401,
      code: 'STEP_UP_REQUIRED',
    });
    await expect(raw(s.staff(), id, s.users.operator.id)).rejects.toMatchObject({
      code: '42501',
    });
    expect(await count(id)).toBe(0);
    await s.freshChecks();
    expect(await s.mark(s.staff(), id, 'not_needed', 0)).toMatchObject({ version: 1 });
  });

  test("a mark in another person's name is refused", async () => {
    const id = await s.mission();
    await expect(raw(s.staff(), id, s.users.owner.id)).rejects.toMatchObject({ code: '42501' });
    await raw(s.staff(), id, s.users.operator.id);
    expect(await count(id)).toBe(1);
  });

  test('a retried command answers the first result and writes nothing; the same id with other input is 409', async () => {
    const id = await s.mission();
    const commandId = randomUUID();
    const first = await s.mark(s.staff(), id, 'not_needed', 0, commandId);
    const again = await s.mark(s.staff(), id, 'not_needed', 0, commandId);
    expect(again).toEqual({ ...first, replayed: true });
    expect(await count(id)).toBe(1);
    // A retry sent while the first attempt is still being written is answered with the same result.
    // The mission's mark lock is held here until both attempts wait on it, so they really overlap.
    const racing = await s.mission();
    const raceId = randomUUID();
    const holder = await s.f.owner.connect();
    let both: Awaited<ReturnType<typeof s.mark>>[];
    try {
      await holder.query('BEGIN');
      await holder.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
        `mission-stage-mark:${s.intakeTenantId}:${racing}`,
      ]);
      const attempts = Promise.all([
        s.mark(s.staff(), racing, 'not_needed', 0, raceId),
        s.mark(s.staff(), racing, 'not_needed', 0, raceId),
      ]);
      await vi.waitFor(
        async () => {
          const waiting = (
            await s.f.owner.query(
              "SELECT count(*)::int n FROM pg_locks WHERE locktype='advisory' AND NOT granted",
            )
          ).rows[0].n;
          if (waiting < 2) throw new Error('Both attempts are not waiting yet');
        },
        { timeout: 10000, interval: 50 },
      );
      await holder.query('COMMIT');
      both = await attempts;
    } finally {
      await holder.query('ROLLBACK').catch(() => undefined);
      holder.release();
    }
    expect(both.map((result) => result.replayed).sort()).toEqual([false, true]);
    expect(both[0]!.id).toBe(both[1]!.id);
    expect(await count(racing)).toBe(1);
    await expect(
      s.mark(s.staff(), id, 'not_needed', 0, commandId, 'A different reason for the same id'),
    ).rejects.toMatchObject({
      status: 409,
      message: 'That command id was already used for a different mark',
    });
    expect(await count(id)).toBe(1);
  });

  test('works the same in a sample workspace through the sample policies', async () => {
    const id = await s.sampleMission();
    const ctx = s.f.users.operator.ctx;
    expect(await s.mark(ctx, id, 'not_needed', 0)).toMatchObject({ version: 1 });
    expect((await s.marks.read(s.f.users.viewer.ctx, id)).installed).toBe(true);
    await expect(s.mark(s.f.users.reviewer.ctx, id, 'needed', 1)).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe('A2 the truth guard', () => {
  test('only the Visit stage can be marked', async () => {
    const id = await s.mission();
    await expect(
      raw(s.staff(), id, s.users.operator.id, { stage: 'meetings' }),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      s.marks.record(s.staff(), {
        missionId: id,
        stage: 'meetings',
        mark: 'not_needed',
        reason: s.reason,
        expectedVersion: 0,
        commandId: randomUUID(),
      }),
    ).rejects.toBeInstanceOf(Error);
    expect(await count(id)).toBe(0);
  });

  const visitRefusal =
    'Visit took place or the mission is cancelled, so it cannot be marked not needed';

  test('refused in MEETINGS, on hold from MEETINGS, after any meetings command and when cancelled', async () => {
    const meetings = await s.mission();
    await s.move(meetings, 'outreach', 'meetings');
    expect((await s.status(meetings)).status).toBe('MEETINGS');
    await expect(s.mark(s.staff(), meetings, 'not_needed', 0)).rejects.toMatchObject({
      code: '23514',
      message: visitRefusal,
    });
    await s.move(meetings, 'pause');
    expect(await s.status(meetings)).toEqual({ status: 'ON_HOLD', held_from: 'MEETINGS' });
    await expect(s.mark(s.staff(), meetings, 'not_needed', 0)).rejects.toMatchObject({
      message: visitRefusal,
    });
    await s.move(meetings, 'resume', 'followup', 'pipeline');
    expect((await s.status(meetings)).status).toBe('COMMERCIAL_PIPELINE');
    await expect(s.mark(s.staff(), meetings, 'not_needed', 0)).rejects.toMatchObject({
      message: visitRefusal,
    });
    const cancelled = await s.mission();
    await s.move(cancelled, 'cancel');
    await expect(s.mark(s.staff(), cancelled, 'not_needed', 0)).rejects.toMatchObject({
      message: visitRefusal,
    });
    expect((await count(meetings)) + (await count(cancelled))).toBe(0);
  });

  test('allowed when the mission skipped the visit stage, while on hold from another stage, and once closed', async () => {
    const pipeline = await s.mission();
    await s.move(pipeline, 'pipeline');
    expect((await s.status(pipeline)).status).toBe('COMMERCIAL_PIPELINE');
    expect(await s.mark(s.staff(), pipeline, 'not_needed', 0)).toMatchObject({ version: 1 });
    const draft = await s.draft();
    await s.move(draft, 'qualify', 'activate', 'pipeline');
    expect(await s.mark(s.staff(), draft, 'not_needed', 0)).toMatchObject({ version: 1 });
    const held = await s.mission();
    await s.move(held, 'pause');
    expect(await s.status(held)).toEqual({ status: 'ON_HOLD', held_from: 'TARGETING' });
    expect(await s.mark(s.staff(), held, 'not_needed', 0)).toMatchObject({ version: 1 });
    const closed = await s.mission();
    await s.move(closed, 'pipeline', 'close');
    expect((await s.status(closed)).status).toBe('CLOSED');
    expect(await s.mark(s.staff(), closed, 'not_needed', 0)).toMatchObject({ version: 1 });
  });

  test('an undo stays possible after a visit stage was entered', async () => {
    const id = await s.mission();
    await s.mark(s.staff(), id, 'not_needed', 0);
    await s.move(id, 'outreach', 'meetings');
    expect(await s.mark(s.staff(), id, 'needed', 1)).toMatchObject({ mark: 'needed', version: 2 });
  });

  test('the server owns the mark time', async () => {
    const id = await s.mission();
    await expect(
      rawContext(
        s.f.runtime,
        s.staff(),
        `INSERT INTO app.mission_stage_mark(id,tenant_id,mission_id,stage,mark,version,reason,command_id,input_hash,created_by,created_at)
         VALUES($1,$2,$3,'visit','not_needed',1,$4,$5,$6,$7,now()-interval '1 day')`,
        [
          randomUUID(),
          s.intakeTenantId,
          id,
          s.reason,
          randomUUID(),
          'b'.repeat(64),
          s.users.operator.id,
        ],
      ),
    ).rejects.toMatchObject({ code: '23514', message: 'Server-owned mark time required' });
  });
});

describe('A3 append-only, undo and the version race', () => {
  test('a mark is never updated or deleted, not even by the schema owner', async () => {
    const id = await s.mission();
    const done = await s.mark(s.staff(), id, 'not_needed', 0);
    await expect(
      rawContext(
        s.f.runtime,
        s.staff(),
        "UPDATE app.mission_stage_mark SET reason='Changed reason text' WHERE id=$1",
        [done.id],
      ),
    ).rejects.toMatchObject({ code: '42501' });
    const immutable = { code: '23514', message: 'Immutable record; append a new record' };
    await expect(
      s.f.owner.query("UPDATE app.mission_stage_mark SET mark='needed' WHERE id=$1", [done.id]),
    ).rejects.toMatchObject(immutable);
    await expect(
      s.f.owner.query('DELETE FROM app.mission_stage_mark WHERE id=$1', [done.id]),
    ).rejects.toMatchObject(immutable);
    expect(await count(id)).toBe(1);
  });

  test('undo appends a needed row and keeps the history; a double mark and an undo of nothing are refused', async () => {
    const id = await s.mission();
    await expect(s.mark(s.staff(), id, 'needed', 0)).rejects.toMatchObject({
      code: '23514',
      message: 'Visit is not marked not needed',
    });
    await s.mark(s.staff(), id, 'not_needed', 0);
    await expect(s.mark(s.staff(), id, 'not_needed', 1)).rejects.toMatchObject({
      code: '23514',
      message: 'Visit is already marked not needed',
    });
    await s.mark(
      s.staff(s.users.owner),
      id,
      'needed',
      1,
      randomUUID(),
      'The customer asked for a visit after all',
    );
    await s.mark(s.staff(), id, 'not_needed', 2);
    const state = await s.marks.read(s.staff(s.users.viewer), id);
    expect(state).toMatchObject({ installed: true, current: { mark: 'not_needed', version: 3 } });
    if (!state.installed) throw new Error('installed');
    expect(state.history.map((row) => [row.version, row.mark, row.createdBy])).toEqual([
      [3, 'not_needed', s.users.operator.id],
      [2, 'needed', s.users.owner.id],
      [1, 'not_needed', s.users.operator.id],
    ]);
    expect(state.history[1]!.reason).toBe('The customer asked for a visit after all');
  });

  test('a stale version is refused as changed meanwhile (409), and the current version then succeeds', async () => {
    const id = await s.mission();
    await s.mark(s.staff(), id, 'not_needed', 0);
    await expect(
      raw(s.staff(), id, s.users.operator.id, { mark: 'needed', version: 5 }),
    ).rejects.toMatchObject({
      code: '40001',
      message: 'The stage mark changed meanwhile. Reload and try again',
    });
    await s.mark(s.staff(), id, 'needed', 1);
    await expect(s.mark(s.staff(), id, 'not_needed', 1)).rejects.toMatchObject({
      status: 409,
      message: 'The stage mark changed meanwhile. Reload and try again',
    });
    expect(await s.mark(s.staff(), id, 'not_needed', 2)).toMatchObject({ version: 3 });
  });

  test('two people marking the same mission at once: one wins, the other is refused with 409', async () => {
    const id = await s.mission();
    const results = await Promise.allSettled([
      s.mark(s.staff(), id, 'not_needed', 0),
      s.mark(s.staff(s.users.owner), id, 'not_needed', 0),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    // The guard runs one mark after the other, so the second sees the first and is refused as a double mark (409 on
    // the team route).
    expect(refused.reason).toMatchObject({
      code: '23514',
      message: 'Visit is already marked not needed',
    });
    expect(await count(id)).toBe(1);
  });
});

describe('A4 events', () => {
  test('one domain event, audit row, outbox row and delivery row, carrying the id, version and revoked false only', async () => {
    const id = await s.mission();
    const secret = 'Private stage reason QUOKKA-5521 never in any event';
    const done = await s.mark(s.staff(), id, 'not_needed', 0, randomUUID(), secret);
    const events = (
      await s.f.owner.query(
        "SELECT id,type,aggregate_version,payload FROM app.domain_event WHERE aggregate_type='mission_stage_mark' AND aggregate_id=$1",
        [done.id],
      )
    ).rows;
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'mission_stage_mark.insert', aggregate_version: 1 });
    expect(events[0].payload).toEqual({ id: done.id, version: 1, revoked: false });
    const eventId = events[0].id;
    const counts = (
      await s.f.owner.query(
        `SELECT (SELECT count(*) FROM app.audit_event WHERE domain_event_id=$1)::int audit,
         (SELECT count(*) FROM app.outbox WHERE event_id=$1)::int outbox,
         (SELECT count(*) FROM app.outbox_delivery WHERE event_id=$1)::int delivery`,
        [eventId],
      )
    ).rows[0];
    expect(counts).toEqual({ audit: 1, outbox: 1, delivery: 1 });
    // Every event and audit row, whole words only once generated ids and times are removed.
    const trail = (
      await s.f.owner.query(
        `SELECT (SELECT jsonb_agg(to_jsonb(e)) FROM app.domain_event e) AS events,
         (SELECT jsonb_agg(to_jsonb(a)) FROM app.audit_event a) AS audits`,
      )
    ).rows[0];
    for (const word of [secret, 'QUOKKA-5521', 'QUOKKA'])
      expect(containsLeak(trail, word)).toBe(false);
    // The mutant: the same trail with the reason copied into the event payload is caught.
    const leaked = {
      ...trail,
      events: [{ ...events[0], payload: { ...events[0].payload, secret } }],
    };
    expect(containsLeak(leaked, 'QUOKKA-5521')).toBe(true);
    // A shortened reason is still caught by its distinctive word.
    const cut = { ...trail, events: [{ ...events[0], payload: { note: secret.slice(0, 27) } }] };
    expect(containsLeak(cut, 'QUOKKA')).toBe(true);
    // Refusals never quote the reason either, in their message or any detail.
    const refused = await s
      .mark(s.staff(), id, 'not_needed', 1, randomUUID(), secret)
      .catch((error: Error) => error);
    expect(refused).toBeInstanceOf(Error);
    expect(containsLeak(refused, 'QUOKKA-5521')).toBe(false);
    expect(containsLeak(refused, 'QUOKKA')).toBe(false);
    expect(containsLeak(new Error(`Refused: ${secret}`), 'QUOKKA-5521')).toBe(true);
  });
});

describe('A5 the customer read', () => {
  test('the request author reads ["visit"] with exactly the key notNeeded, and [] after the undo', async () => {
    const r = await s.customerRequest();
    expect(await s.stageRead(r.author, r.requestId)).toEqual({ notNeeded: [] });
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    const marked = await s.stageRead(r.author, r.requestId);
    expect(marked).toEqual({ notNeeded: ['visit'] });
    expect(Object.keys(marked)).toEqual(['notNeeded']);
    // Never the reason, the person or the version: whole words, generated ids aside.
    const staffRow = (
      await s.f.owner.query(
        'SELECT id,created_by,created_at FROM app.mission_stage_mark WHERE mission_id=$1',
        [r.missionId],
      )
    ).rows[0];
    for (const word of [s.reason, 'version', 'reason', 'createdBy', 'created_by', 'created_at'])
      expect(containsLeak(marked, word)).toBe(false);
    const stamps = [staffRow.id, staffRow.created_by, staffRow.created_at.toISOString()];
    for (const stamp of stamps) expect(containsValue(marked, stamp)).toBe(false);
    // The mutants: the same answer carrying the reason, the person or the time is caught.
    expect(containsLeak({ ...marked, note: s.reason }, s.reason)).toBe(true);
    expect(containsValue({ ...marked, by: staffRow.created_by }, staffRow.created_by)).toBe(true);
    expect(containsValue({ ...marked, at: stamps[2] }, stamps[2]!)).toBe(true);
    await s.mark(s.staff(), r.missionId, 'needed', 1);
    expect(await s.stageRead(r.author, r.requestId)).toEqual({ notNeeded: [] });
  });

  test('another customer, the workspace owner and an unknown id get nothing', async () => {
    const r = await s.customerRequest();
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    const outsider = 'stage-outsider-' + randomUUID().slice(0, 8);
    await s
      .workspaces(outsider)
      .provision({ commandId: randomUUID(), name: 'Unrelated workspace' });
    for (const who of [outsider, r.owner])
      await expect(s.stageRead(who, r.requestId)).rejects.toMatchObject({ code: '42501' });
    await expect(s.stageRead(r.author, randomUUID())).rejects.toMatchObject({ code: '42501' });
  });

  test('a removed member gets nothing, and reads it again once let back in', async () => {
    const r = await s.customerRequest();
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    await r.removeAuthor(r.memberId);
    await expect(s.stageRead(r.author, r.requestId)).rejects.toMatchObject({ code: '42501' });
    await r.join();
    expect(await s.stageRead(r.author, r.requestId)).toEqual({ notNeeded: ['visit'] });
  });

  test('a revoked request gets nothing', async () => {
    const r = await s.customerRequest();
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    await s.f.owner.query(
      'INSERT INTO customer_private.request_revocation(request_id,reason) VALUES($1,$2)',
      [r.requestId, 'Revoked by the schema owner in a local fixture only'],
    );
    await expect(s.stageRead(r.author, r.requestId)).rejects.toMatchObject({ code: '42501' });
  });

  test('past the intake retention the read answers no stage', async () => {
    const r = await s.customerRequest();
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    expect(await s.stageRead(r.author, r.requestId)).toEqual({ notNeeded: ['visit'] });
    await s.f.owner.query('ALTER TABLE app.mission_intake DISABLE TRIGGER USER');
    try {
      await s.f.owner.query(
        "UPDATE app.mission_intake SET retention_until=clock_timestamp()-interval '1 second' WHERE id=$1",
        [r.missionId],
      );
    } finally {
      await s.f.owner.query('ALTER TABLE app.mission_intake ENABLE TRIGGER USER');
    }
    expect(await s.stageRead(r.author, r.requestId)).toEqual({ notNeeded: [] });
  });

  test('a customer workspace on the other side from the mission workspace gets no stage', async () => {
    const r = await s.customerRequest();
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    const setSynthetic = async (value: boolean) => {
      const db = await s.f.owner.connect();
      try {
        await db.query('BEGIN');
        await db.query('ALTER TABLE app.tenant DISABLE TRIGGER USER');
        await db.query('UPDATE app.tenant SET synthetic=$2 WHERE id=$1', [r.workspaceId, value]);
        await db.query('ALTER TABLE app.tenant ENABLE TRIGGER USER');
        await db.query('COMMIT');
      } catch (error) {
        await db.query('ROLLBACK');
        throw error;
      } finally {
        db.release();
      }
    };
    await setSynthetic(true);
    try {
      expect(await s.stageRead(r.author, r.requestId)).toEqual({ notNeeded: [] });
    } finally {
      await setSynthetic(false);
    }
    expect(await s.stageRead(r.author, r.requestId)).toEqual({ notNeeded: ['visit'] });
  });

  test('a mark stops showing by itself once the meetings command ran', async () => {
    const r = await s.customerRequest();
    await s.move(r.missionId, 'qualify', 'activate', 'targeting');
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    expect(await s.stageRead(r.author, r.requestId)).toEqual({ notNeeded: ['visit'] });
    await s.move(r.missionId, 'outreach', 'meetings');
    expect(await s.stageRead(r.author, r.requestId)).toEqual({ notNeeded: [] });
    await s.move(r.missionId, 'followup');
    expect(await s.stageRead(r.author, r.requestId)).toEqual({ notNeeded: [] });
  });
});
