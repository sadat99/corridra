import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { fixture } from './support';
import { migrateCustomerRealUse } from '../../packages/db/src/customer-real-use-migrate';
import { migrateCustomerRequestMessages } from '../../packages/db/src/customer-request-message-migrate';
import { migrateCustomerRequestWithdrawal } from '../../packages/db/src/customer-request-withdrawal-migrate';
import { pinCustomerAuthority } from '../../packages/auth/src/customer-authority-pin';
import { configureCustomerRealUse } from '../../packages/auth/src/customer-real-use-configuration';
import { configureSyntheticIntake } from '../../packages/missions/src/bootstrap';
import { configureRequestMessages } from '../../packages/auth/src/customer-request-message-configuration';

// ADR-098 installer: refused before the real-use modules and writes nothing, inert until installed, installed once with its
// file hashes recorded and its control closed, a second run changes nothing, an edited history is refused, opening and
// pausing write new immutable control rows, and the request withdrawal module keeps its own three files.
let f: Awaited<ReturnType<typeof fixture>>;
const reason = 'Owner approved request messages for the installer tests';
const names = async (schema: string) =>
  (await f.owner.query(`SELECT name FROM ${schema}.applied ORDER BY name`)).rows.map((r) => r.name);
const snapshot = async () =>
  (
    await f.owner.query(`SELECT
      (SELECT count(*)::int FROM app.mission) AS missions,
      (SELECT count(*)::int FROM app.mission_reply) AS replies,
      (SELECT count(*)::int FROM app.domain_event) AS events,
      (SELECT count(*)::int FROM customer_private.owned_request) AS requests`)
  ).rows[0];

beforeAll(async () => {
  f = await fixture();
}, 240000);
afterAll(async () => {
  await f?.close();
});

describe('request message installer', () => {
  test('refuses to install before the real-use modules and writes nothing', async () => {
    await expect(migrateCustomerRequestMessages(f.owner)).rejects.toThrow(
      'The customer real-use schema is not current',
    );
    expect(
      (
        await f.owner.query(
          "SELECT to_regclass('customer_request_message_migrations.applied') IS NULL AND to_regclass('customer_private.request_message') IS NULL AND to_regclass('customer_request_withdrawal_migrations.applied') IS NULL AS clean",
        )
      ).rows[0].clean,
    ).toBe(true);
  });

  test('installs once, closed, with both files recorded; a second run changes nothing', async () => {
    await migrateCustomerRealUse(f.owner);
    const before = await snapshot();
    await migrateCustomerRequestMessages(f.owner);
    expect(await names('customer_request_message_migrations')).toEqual([
      '0001_request_messages.sql',
      '0002_staff_withdrawal_reason.sql',
    ]);
    const applied = (
      await f.owner.query('SELECT * FROM customer_request_message_migrations.applied ORDER BY name')
    ).rows;
    await migrateCustomerRequestMessages(f.owner);
    expect(
      (
        await f.owner.query(
          'SELECT * FROM customer_request_message_migrations.applied ORDER BY name',
        )
      ).rows,
    ).toEqual(applied);
    expect(await snapshot()).toEqual(before);
    expect(
      (await f.owner.query('SELECT count(*)::int n FROM customer_private.request_message_control'))
        .rows[0].n,
    ).toBe(0);
    expect(
      (await f.owner.query('SELECT customer_private.request_message_open() AS o')).rows[0].o,
    ).toBe(false);
  });

  test('brings the request withdrawal module with exactly its own three files, unchanged', async () => {
    expect(await names('customer_request_withdrawal_migrations')).toEqual([
      '0001_request_withdrawal.sql',
      '0002_staff_withdrawal_signal.sql',
      '0003_removed_member_withdrawals.sql',
    ]);
    await migrateCustomerRequestWithdrawal(f.owner);
    expect(await names('customer_request_withdrawal_migrations')).toHaveLength(3);
  });

  test('an edited history is refused and nothing is applied', async () => {
    const original = (
      await f.owner.query(
        'SELECT name,sha256 FROM customer_request_message_migrations.applied ORDER BY name',
      )
    ).rows;
    await f.owner.query(
      "UPDATE customer_request_message_migrations.applied SET sha256=repeat('0',64) WHERE name='0001_request_messages.sql'",
    );
    await expect(migrateCustomerRequestMessages(f.owner)).rejects.toThrow('history mismatch');
    await f.owner.query(
      "DELETE FROM customer_request_message_migrations.applied WHERE name='0002_staff_withdrawal_reason.sql'",
    );
    await expect(migrateCustomerRequestMessages(f.owner)).rejects.toThrow('history mismatch');
    await f.owner.query('DELETE FROM customer_request_message_migrations.applied');
    for (const row of original)
      await f.owner.query(
        'INSERT INTO customer_request_message_migrations.applied(name,sha256) VALUES($1,$2)',
        [row.name, row.sha256],
      );
    await migrateCustomerRequestMessages(f.owner);
  });

  test('opening and pausing add new immutable control rows, and a repeat adds none', async () => {
    await pinCustomerAuthority(f.owner, {
      issuer: 'https://ep-installer.neonauth.c-5.eu-central-1.aws.neon.tech/corridra/auth',
      executorId: f.serviceId,
    });
    // Real use needs the pinned service identity and an existing intake owner, as in the install order fixture.
    await configureSyntheticIntake(f.owner, f.tenantA, f.users.owner.id);
    await configureCustomerRealUse(f.owner, {
      enabled: true,
      reason: 'Owner approved real work for the request message installer tests',
    });
    await configureRequestMessages(f.owner, { enabled: false, reason });
    expect(
      (await f.owner.query('SELECT count(*)::int n FROM customer_private.request_message_control'))
        .rows[0].n,
    ).toBe(0);
    await configureRequestMessages(f.owner, { enabled: true, reason });
    await configureRequestMessages(f.owner, { enabled: true, reason });
    await configureRequestMessages(f.owner, { enabled: false, reason });
    expect(
      (
        await f.owner.query(
          'SELECT version,enabled FROM customer_private.request_message_control ORDER BY version',
        )
      ).rows,
    ).toEqual([
      { version: 1, enabled: true },
      { version: 2, enabled: false },
    ]);
    await expect(
      f.owner.query('UPDATE customer_private.request_message_control SET enabled=true'),
    ).rejects.toThrow(/Immutable record/);
    await expect(
      configureRequestMessages(f.owner, { enabled: true, reason: 'too short' }),
    ).rejects.toThrow();
  });
});
