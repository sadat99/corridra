import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { fixture, rawContext } from './support';
import { digest, harness, options, type Fixture } from './revamp-g4-support';
import { privacyLeaks } from './lane3-privacy-scan';
import type { RequestContext } from '../../packages/db/src/index';
import { permissions } from '../../packages/domain/src/index';
import { migrateCustomerCompanies } from '../../packages/db/src/customer-company-migrate';
import { migrateCustomerDecisions } from '../../packages/db/src/customer-decision-migrate';
import { migrateCustomerDelivery } from '../../packages/db/src/customer-delivery-migrate';
import { migrateCustomerParticipants } from '../../packages/db/src/customer-participant-migrate';
import { migrateCustomerRealUse } from '../../packages/db/src/customer-real-use-migrate';
import { migrateCustomerProgrammeLifecycle } from '../../packages/db/src/customer-programme-lifecycle-migrate';
import { migrateCustomerProgrammePublication } from '../../packages/db/src/customer-programme-publication-migrate';
import { migrateOperatorDelegations } from '../../packages/db/src/operator-delegations-migrate';
import { CustomerProgrammeService } from '../../packages/auth/src/customer-programmes';
import { CustomerProgrammePublicationService } from '../../packages/auth/src/customer-programme-publication';
import { CustomerParticipantService } from '../../packages/auth/src/customer-participants';
import { provisionSyntheticContributor } from '../../packages/auth/src/bootstrap';
import {
  StaffProgrammeDesk,
  type DeskProgramme,
} from '../../packages/auth/src/staff-programme-desk';

// ADR-095 section 1 (Option D lane 3, PR 2): the staff Delegations desk of independent organiser programmes. Real
// database, real restricted roles, invented people only. Owners and admins of the staff workspace read page facts and
// counts; nobody else reads anything, no person-level value leaves the organiser's workspace and reading writes nothing.
let f: Fixture;
let h: ReturnType<typeof harness>;
let desk: StaffProgrammeDesk;
let workspaceId = '';
let otherWorkspace = '';
let published = '';
let unpublished = '';
let withdrawn = '';
let address = '';
let refusedBeforePages: unknown = null;
let catalogueBefore = '';
let rowsBefore: Record<string, string> = {};
const applicationIds: Record<string, string> = {};
const session = (person: string) => ({
  subject: `synthetic-l3d-${person}`,
  emailVerified: true,
  expiresAt: new Date(Date.now() + 3600000),
  signedInAt: new Date(),
});
const pages = (person: string) =>
  new CustomerProgrammePublicationService(f.runtime, f.auth, options, async () => session(person));
const programmes = (person: string) =>
  new CustomerProgrammeService(f.runtime, f.auth, options, async () => session(person));
const participants = (person: string) =>
  new CustomerParticipantService(f.runtime, f.auth, options, async () => session(person));
const ctxOf = (who: string): RequestContext => f.users[who]!.ctx;
const as = (ctx: RequestContext, text: string, params: unknown[] = []) =>
  rawContext(f.runtime, ctx, text, params).then((result) => result.rows[0]);
const staleAuthenticator = (who: string, stale: boolean) =>
  f.owner.query(
    `UPDATE identity.assurance SET verified_at=${stale ? "now()-interval '1 hour'" : 'now()'} WHERE session_id=$1`,
    [f.users[who]!.sessionId],
  );
const soon = () => new Date(Date.now() + 240 * 3600000).toISOString();
const copy = (title: string) => ({
  title,
  organiser: 'Synthetic Dhaka Agro Traders Association',
  summary: 'A ten company buying delegation to compare rice transplanters and combine harvesters.',
  destination: 'Guangzhou and Foshan, China',
  dates: '12 to 18 April 2027, to be confirmed',
  focus: 'Agricultural machinery for small and medium farms',
  audience: 'Owners and buyers of importers and dealers who plan to place an order within a year.',
  eligibility: 'A registered business that imports or sells farm machinery.',
  activities: [{ label: 'Factory visits in Foshan', status: 'PLANNED' }],
  included: ['Programme coordination'],
  excluded: ['Flights'],
});
const statementOf = (person: string) =>
  `Synthetic buyer ${person} wrote about two combine harvesters.`;
const createProgramme = async (person: string, target: string, name: string) =>
  (
    await programmes(person).create({
      commandId: randomUUID(),
      workspaceId: target,
      name,
      reportingPurpose: 'Synthetic staff delegations desk acceptance',
      acknowledged: true,
    })
  ).id;
const publish = (
  person: string,
  target: string,
  programme: string,
  version: number,
  title: string,
) =>
  pages(person).publication({
    action: 'publish',
    commandId: randomUUID(),
    workspaceId: target,
    programmeId: programme,
    expectedVersion: version,
    copy: copy(title),
    closesAt: soon(),
    acknowledged: true,
  });
// Functions, policies, row security, grants and constraints of every existing schema the module could touch, in one digest.
const catalogue = async () =>
  (
    await f.owner.query(`SELECT md5(string_agg(x,'|' ORDER BY x)) AS d FROM (
 SELECT 'f:'||p.oid::regprocedure::text||':'||md5(p.prosrc)||':'||coalesce(p.proacl::text,'')||':'||p.proowner::regrole::text||':'||p.prosecdef::text AS x
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname IN ('app','customer','customer_private','identity') AND p.proname NOT LIKE 'staff\\_programme\\_desk%'
 UNION ALL SELECT 'p:'||schemaname||'.'||tablename||'.'||policyname||':'||coalesce(qual,'')||':'||coalesce(with_check,'')||':'||roles::text FROM pg_policies
 UNION ALL SELECT 'r:'||c.oid::regclass::text||':'||c.relrowsecurity::text||':'||coalesce(c.relacl::text,'')
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('app','customer','customer_private','identity') AND c.relkind IN ('r','v')
 UNION ALL SELECT 'c:'||conrelid::regclass::text||':'||conname||':'||pg_get_constraintdef(oid) FROM pg_constraint
  WHERE connamespace IN (SELECT oid FROM pg_namespace WHERE nspname IN ('app','customer','customer_private','identity'))
 UNION ALL SELECT 't:'||tgrelid::regclass::text||':'||tgname FROM pg_trigger WHERE NOT tgisinternal) t`)
  ).rows[0].d as string;
const watched = [
  'customer_private.programme_publication',
  'customer_private.programme_application',
  'customer_private.programme_application_decision',
  'customer_private.programme_registration',
  'customer_private.programme_application_staff_reading',
  'app.membership',
  'app.tenant',
];
const writes = async () =>
  (
    await f.owner.query(`SELECT
 (SELECT count(*)::int FROM app.domain_event) events,(SELECT count(*)::int FROM app.outbox) outbox,
 (SELECT count(*)::int FROM app.audit_event) audit,
 (SELECT count(*)::int FROM customer_private.programme_application) applications,
 (SELECT count(*)::int FROM customer_private.programme_application_decision) decisions,
 (SELECT count(*)::int FROM customer_private.programme_publication) publications`)
  ).rows[0];

beforeAll(async () => {
  f = await fixture();
  await migrateCustomerCompanies(f.owner);
  await migrateCustomerDecisions(f.owner);
  await migrateCustomerDelivery(f.owner);
  await migrateCustomerParticipants(f.owner);
  await migrateCustomerRealUse(f.owner);
  await migrateCustomerProgrammeLifecycle(f.owner);
  // Before the programme pages module is installed, the desk module refuses and names the step to run first.
  refusedBeforePages = await migrateOperatorDelegations(f.owner).then(
    () => null,
    (error: unknown) => error,
  );
  await migrateCustomerProgrammePublication(f.owner);
  desk = new StaffProgrammeDesk(f.runtime);
  h = harness(f, 'l3d');
  await h.admit(['alice', 'bob', 'carol', 'dana', 'erin', 'frank', 'gita']);
  workspaceId = await h.provision('alice', 'Synthetic organiser workspace');
  otherWorkspace = await h.provision('gita', 'Synthetic second organiser workspace');
  for (const person of ['bob', 'carol', 'dana', 'erin', 'frank'])
    await h.provision(person, `Synthetic ${person} workspace`);
  published = await createProgramme('alice', workspaceId, 'Synthetic private programme name');
  unpublished = await createProgramme('alice', workspaceId, 'Synthetic never published name');
  withdrawn = await createProgramme('gita', otherWorkspace, 'Synthetic withdrawn programme');
  address = (await publish('alice', workspaceId, published, 0, 'Synthetic first page title'))
    .address;
  await publish('alice', workspaceId, published, 1, 'Synthetic China machinery delegation');
  await pages('alice').publication({
    action: 'schedule',
    commandId: randomUUID(),
    workspaceId,
    programmeId: published,
    version: 2,
    startsOn: '2027-04-12',
    endsOn: '2027-04-18',
  });
  for (const person of ['bob', 'carol', 'dana', 'erin', 'frank'])
    applicationIds[person] = (
      await pages(person).application({
        action: 'apply',
        commandId: randomUUID(),
        address,
        version: 2,
        displayLabel: `Synthetic ${person} traders`,
        statement: statementOf(person),
        consented: true,
      })
    ).id;
  // frank applied before staff could read applications (the ADR-080 moment): staff must not count him.
  await f.owner.query('ALTER TABLE customer_private.programme_application DISABLE TRIGGER USER');
  await f.owner.query(
    `UPDATE customer_private.programme_application SET created_at=(SELECT effective_from FROM customer_private.programme_application_staff_reading)-interval '1 day' WHERE id=$1`,
    [applicationIds.frank],
  );
  await f.owner.query('ALTER TABLE customer_private.programme_application ENABLE TRIGGER USER');
  const decide = (person: string, decision: string, note?: string) =>
    pages('alice').application({
      action: 'decide',
      commandId: randomUUID(),
      workspaceId,
      programmeId: published,
      applicationId: applicationIds[person],
      expectedVersion: 0,
      decision,
      ...(note ? { note } : {}),
      acknowledged: true,
    });
  await decide('carol', 'DECLINED', 'Synthetic private note: places are full this round.');
  await decide('dana', 'WAITLISTED');
  // Two people register through the organiser's invitation; the organiser then revokes one. Staff count the current one.
  const registrationIds: string[] = [];
  for (const person of ['bob', 'carol']) {
    const invitation = await participants('alice').command({
      action: 'invite',
      commandId: randomUUID(),
      workspaceId,
      programmeId: published,
      label: 'Synthetic desk invitation',
      acknowledged: true,
    });
    registrationIds.push(
      (
        await participants(person).command({
          action: 'accept',
          commandId: randomUUID(),
          programmeId: published,
          token: invitation.token,
          displayLabel: `Synthetic ${person} participant`,
          consented: true,
        })
      ).id,
    );
  }
  await f.owner.query(
    "INSERT INTO customer_private.programme_participant_revocation(workspace_id,programme_id,registration_id,created_by,reason) SELECT workspace_id,programme_id,id,(SELECT created_by FROM customer_private.programme_invitation WHERE id=r.invitation_id),'Synthetic organiser revoked this registration' FROM customer_private.programme_registration r WHERE id=$1",
    [registrationIds[0]],
  );
  await publish('gita', otherWorkspace, withdrawn, 0, 'Synthetic withdrawn page title');
  await pages('gita').publication({
    action: 'withdraw',
    commandId: randomUUID(),
    workspaceId: otherWorkspace,
    programmeId: withdrawn,
    acknowledged: true,
  });
  catalogueBefore = await catalogue();
  rowsBefore = await digest(f, watched);
  await migrateOperatorDelegations(f.owner);
}, 300000);
afterAll(async () => {
  await f?.close();
});

describe('the install', () => {
  test('refuses before the programme pages module, naming the step', () => {
    expect(refusedBeforePages).toBeInstanceOf(Error);
    expect((refusedBeforePages as Error).message).toBe(
      'Install the programme pages module first (field_modules_action=programme_pages).',
    );
  });

  test('installs as one file, twice without change, and every existing function, grant, policy, constraint and row digest is unchanged', async () => {
    await migrateOperatorDelegations(f.owner);
    expect(
      (
        await f.owner.query(
          'SELECT name FROM operator_delegations_migrations.applied ORDER BY name',
        )
      ).rows.map((row) => row.name),
    ).toEqual(['0001_staff_programme_desk.sql']);
    expect(await catalogue()).toBe(catalogueBefore);
    expect(await digest(f, watched)).toEqual(rowsBefore);
    expect(
      (
        await f.owner.query(
          "SELECT count(*)::int n FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE c.relname ILIKE '%programme_desk%'",
        )
      ).rows[0].n,
    ).toBe(0);
  });

  test('grants the runtime role the two reads only, and nobody the authority or the helpers', async () => {
    const grants = async (signature: string) =>
      (
        await f.owner.query(
          `SELECT coalesce(string_agg(r.rolname,',' ORDER BY r.rolname),'') g FROM pg_proc p, aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
           JOIN pg_roles r ON r.oid=a.grantee WHERE p.oid=$1::regprocedure AND a.privilege_type='EXECUTE' AND a.grantee<>p.proowner`,
          [signature],
        )
      ).rows[0].g as string;
    expect(await grants('customer.staff_programme_desk(uuid,integer)')).toBe('corridra_runtime');
    expect(await grants('customer.staff_programme_desk_detail(uuid)')).toBe('corridra_runtime');
    for (const hidden of [
      'customer_private.staff_programme_desk_actor()',
      'customer_private.staff_programme_desk_rows(boolean)',
      'customer_private.staff_programme_desk_item(uuid,timestamptz)',
    ]) {
      expect(await grants(hidden)).toBe('');
    }
    await expect(
      f.runtime.query('SELECT customer_private.staff_programme_desk_actor()'),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      f.runtime.query('SELECT * FROM customer_private.staff_programme_desk_rows(true)'),
    ).rejects.toMatchObject({ code: '42501' });
    expect(await desk.offered()).toBe(true);
  });

  test('the permission matrix differs from its snapshot before this change by exactly programme.desk.read', () => {
    const all = ['owner', 'admin', 'operator', 'reviewer', 'viewer'];
    const noViewer = ['owner', 'admin', 'operator', 'reviewer'];
    const manage = ['owner', 'admin', 'operator'];
    const lead = ['owner', 'admin'];
    // The matrix on main before Option D lane 3 PR 2, row by row.
    const snapshot = {
      'delivery.read': all,
      'delivery.read_body': noViewer,
      'delivery.manage': manage,
      'delivery.share': lead,
      'opportunities.read': all,
      'opportunities.manage': manage,
      'opportunities.accounting': lead,
      'communications.read': all,
      'communications.read_body': noViewer,
      'communications.manage': manage,
      'communications.approve': lead,
      'meetings.read': all,
      'meetings.manage': manage,
      'research.read': all,
      'research.manage': manage,
      'research.resolve': ['owner', 'admin', 'reviewer'],
      'research.redact': lead,
      'missions.read': all,
      'missions.manage': manage,
      'trust.read': all,
      'trust.write': noViewer,
      'trust.verify': ['owner', 'admin', 'reviewer'],
      'members.manage': ['owner'],
      'config.manage': ['owner'],
      'audit.read': lead,
      'problems.report': all,
      'problems.triage': lead,
      'programme.applications.read': lead,
      'helper.interest.read': lead,
      'helper.interest.remove': lead,
      'viewas.open': lead,
    };
    const { 'programme.desk.read': added, ...rest } = permissions;
    expect(added).toEqual(['owner', 'admin']);
    expect(rest).toEqual(snapshot);
  });
});

describe('who may read', () => {
  test('an owner reads published programmes with page state and counts; no name, email, statement, label, price, note or person id appears', async () => {
    const page = await desk.list(ctxOf('owner'), {});
    expect(page.total).toBe(2);
    expect(page.nextAfter).toBeNull();
    const row = page.programmes.find((item) => item.programmeId === published)!;
    expect(row).toMatchObject({
      workspaceId,
      title: 'Synthetic China machinery delegation',
      organiser: 'Synthetic Dhaka Agro Traders Association',
      address,
      pageState: 'OPEN',
      pageVersion: 2,
      startsOn: '2027-04-12',
      endsOn: '2027-04-18',
      archived: false,
      counts: {
        applications: { SUBMITTED: 2, DECLINED: 1, WAITLISTED: 1 },
        // Two registered, one of them revoked by the organiser.
        registrations: 1,
      },
    });
    expect(Object.keys(row).sort()).toEqual(
      (
        [
          'address',
          'archived',
          'closesAt',
          'counts',
          'endsOn',
          'organiser',
          'pageState',
          'pageVersion',
          'programmeId',
          'publishedAt',
          'startsOn',
          'title',
          'workspaceId',
        ] satisfies (keyof DeskProgramme)[]
      ).sort(),
    );
    const principals = (
      await f.owner.query('SELECT id::text FROM customer_private.principal')
    ).rows.map((r) => r.id as string);
    // Ids are compared as whole ids and random values are taken out before the words are looked for (lane3-privacy-scan.ts).
    expect(
      privacyLeaks(page, {
        ids: [...principals, ...Object.values(applicationIds), f.users.owner!.id],
        // Only the random end of the public address (ten characters); its readable words stay in the scan.
        randomTokens: [address.slice(-10)],
        words: [
          'Synthetic private programme name',
          'Synthetic bob traders',
          'Synthetic bob participant',
          'Synthetic carol participant',
          'Synthetic desk invitation',
          statementOf('erin'),
          'Synthetic private note',
          '@example.invalid',
          'email',
          'principal',
          'statement',
          'displayLabel',
          'price',
          'fee',
          'note',
        ],
      }),
    ).toEqual([]);
  });

  test('an admin reads; an operator, a reviewer and a viewer get 403 from list and detail', async () => {
    await as(
      ctxOf('owner'),
      "INSERT INTO app.membership(tenant_id,user_id,role) VALUES($1,$2,'admin')",
      [f.tenantA, f.users.other!.id],
    );
    const admin: RequestContext = { ...f.users.other!.ctx, tenantId: f.tenantA };
    expect((await desk.list(admin, {})).total).toBe(2);
    expect((await desk.detail(admin, published)).programmeId).toBe(published);
    for (const who of ['operator', 'reviewer', 'viewer']) {
      await expect(desk.list(ctxOf(who), {})).rejects.toMatchObject({ status: 403 });
      await expect(desk.detail(ctxOf(who), published)).rejects.toMatchObject({ status: 403 });
      // The database refuses them as well, without the service in front.
      await expect(
        as(ctxOf(who), 'SELECT customer.staff_programme_desk(NULL,25) AS r'),
      ).rejects.toMatchObject({ code: '42501' });
      await expect(
        as(ctxOf(who), 'SELECT customer.staff_programme_desk_detail($1) AS r', [published]),
      ).rejects.toMatchObject({ code: '42501' });
    }
  });

  test('a customer organiser, a helper and an outsider session are refused', async () => {
    await expect(desk.list(ctxOf('outsider'), {})).rejects.toMatchObject({ status: 403 });
    await expect(
      h.sql('alice', 'SELECT customer.staff_programme_desk(NULL,25) AS r'),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      h.sql('alice', 'SELECT customer.staff_programme_desk_detail($1) AS r', [published]),
    ).rejects.toMatchObject({ code: '42501' });
    // A helper: a reviewed invitation identity with an authenticator and a live session, and no staff role.
    const helper = await provisionSyntheticContributor(f.owner, ctxOf('owner'), {
      email: 'delegations-helper@example.invalid',
      name: 'Synthetic delegations helper',
      password: randomBytes(18).toString('base64url'),
      operatingCountry: 'BD',
    });
    const token = randomBytes(32).toString('hex');
    const sessionId = randomUUID();
    await f.owner.query(
      'INSERT INTO identity.session(id,"userId",token,"expiresAt") SELECT $1,identity_id,$2,now()+interval \'1 hour\' FROM identity.principal WHERE id=$3',
      [sessionId, token, helper.principalId],
    );
    await f.owner.query("INSERT INTO identity.assurance VALUES($1,now(),'totp')", [sessionId]);
    const helperCtx: RequestContext = {
      token,
      tenantId: f.tenantA,
      purpose: 'synthetic_validation',
    };
    await expect(desk.list(helperCtx, {})).rejects.toMatchObject({ status: 403 });
    await expect(desk.detail(helperCtx, published)).rejects.toMatchObject({ status: 403 });
    await expect(
      as(helperCtx, 'SELECT customer.staff_programme_desk(NULL,25) AS r'),
    ).rejects.toMatchObject({ code: '42501' });
    // An owner of another staff workspace, asking in the name of this one, is refused.
    await expect(desk.list({ ...ctxOf('other'), tenantId: workspaceId }, {})).rejects.toMatchObject(
      { status: 403 },
    );
  });

  test('a stale authenticator gets STEP_UP_REQUIRED and reads again once verified', async () => {
    await staleAuthenticator('owner', true);
    await expect(desk.list(ctxOf('owner'), {})).rejects.toMatchObject({
      status: 401,
      code: 'STEP_UP_REQUIRED',
    });
    await expect(desk.detail(ctxOf('owner'), published)).rejects.toMatchObject({
      status: 401,
      code: 'STEP_UP_REQUIRED',
    });
    // The database refuses a stale check on its own too.
    await expect(
      as(ctxOf('owner'), 'SELECT customer.staff_programme_desk(NULL,25) AS r'),
    ).rejects.toMatchObject({ code: '42501' });
    await staleAuthenticator('owner', false);
    expect((await desk.list(ctxOf('owner'), {})).total).toBe(2);
  });
});

describe('what staff see', () => {
  test('a programme with no publication is in no page, count or detail', async () => {
    const page = await desk.list(ctxOf('owner'), {});
    expect(page.programmes.map((row) => row.programmeId)).not.toContain(unpublished);
    expect(JSON.stringify(page)).not.toContain('Synthetic never published name');
    await expect(desk.detail(ctxOf('owner'), unpublished)).rejects.toMatchObject({
      status: 403,
    });
    await expect(desk.detail(ctxOf('owner'), randomUUID())).rejects.toMatchObject({
      status: 403,
    });
  });

  test('applications before the ADR-080 staff moment are not counted', async () => {
    const detail = await desk.detail(ctxOf('owner'), published);
    const counted = Object.values(detail.counts.applications).reduce((a, b) => a + b, 0);
    expect(counted).toBe(4);
    const all = (
      await f.owner.query(
        'SELECT count(*)::int n FROM customer_private.programme_application WHERE programme_id=$1',
        [published],
      )
    ).rows[0].n;
    expect(all).toBe(5);
  });

  test('the detail adds the page history and a withdrawn page shows its state and time', async () => {
    const detail = await desk.detail(ctxOf('owner'), published);
    expect(detail.history.map((item) => item.version)).toEqual([2, 1]);
    expect(detail.history.every((item) => item.withdrawnAt === undefined)).toBe(true);
    const gone = await desk.detail(ctxOf('owner'), withdrawn);
    expect(gone.pageState).toBe('WITHDRAWN');
    expect(gone.history).toHaveLength(1);
    expect(gone.history[0]!.withdrawnAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(gone.startsOn).toBeUndefined();
    expect(gone.counts).toEqual({ applications: {}, registrations: 0, places: 0 });
  });

  test('with the terms and lifecycle modules, places held and archived are known; no place limit set means none is sent', async () => {
    const detail = await desk.detail(ctxOf('owner'), published);
    expect(detail.counts.places).toBe(0);
    expect('capacity' in detail.counts).toBe(false);
    expect(detail.archived).toBe(false);
  });

  test('without the terms or the lifecycle module the field is absent, never zero or false', async () => {
    // The two optional objects the desk reads are hidden for this test only, as on a database without those modules.
    await f.owner.query(
      'ALTER FUNCTION customer_private.terms_taken(uuid,uuid) RENAME TO terms_taken_hidden',
    );
    await f.owner.query(
      'ALTER FUNCTION customer_private.terms_maximum(uuid) RENAME TO terms_maximum_hidden',
    );
    await f.owner.query(
      'ALTER VIEW customer_private.programme_current RENAME TO programme_current_hidden',
    );
    try {
      const detail = await desk.detail(ctxOf('owner'), published);
      expect('places' in detail.counts).toBe(false);
      expect('capacity' in detail.counts).toBe(false);
      expect('archived' in detail).toBe(false);
      const row = (await desk.list(ctxOf('owner'), {})).programmes.find(
        (item) => item.programmeId === published,
      )!;
      expect('places' in row.counts).toBe(false);
      expect('archived' in row).toBe(false);
    } finally {
      await f.owner.query(
        'ALTER FUNCTION customer_private.terms_taken_hidden(uuid,uuid) RENAME TO terms_taken',
      );
      await f.owner.query(
        'ALTER FUNCTION customer_private.terms_maximum_hidden(uuid) RENAME TO terms_maximum',
      );
      await f.owner.query(
        'ALTER VIEW customer_private.programme_current_hidden RENAME TO programme_current',
      );
    }
  });

  test('pages run latest published first and a cursor never repeats or skips a programme', async () => {
    const first = await desk.list(ctxOf('owner'), { pageSize: 1 });
    expect(first.programmes).toHaveLength(1);
    expect(first.nextAfter).toBe(first.programmes[0]!.programmeId);
    const second = await desk.list(ctxOf('owner'), { pageSize: 1, after: first.nextAfter });
    expect(second.nextAfter).toBeNull();
    expect(new Set([...first.programmes, ...second.programmes].map((p) => p.programmeId))).toEqual(
      new Set([published, withdrawn]),
    );
    // The withdrawn page was published last.
    expect(first.programmes[0]!.programmeId).toBe(withdrawn);
    await expect(desk.list(ctxOf('owner'), { after: unpublished })).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      as(ctxOf('owner'), 'SELECT customer.staff_programme_desk(NULL,26) AS r'),
    ).rejects.toMatchObject({ code: '22023' });
  });

  test('sample staff read only sample workspaces; real staff read real ones only while real use is allowed', async () => {
    await f.owner.query('UPDATE app.tenant SET synthetic=false WHERE id=$1', [otherWorkspace]);
    try {
      const page = await desk.list(ctxOf('owner'), {});
      expect(page.programmes.map((row) => row.programmeId)).toEqual([published]);
      expect(page.total).toBe(1);
      await expect(desk.detail(ctxOf('owner'), withdrawn)).rejects.toMatchObject({
        status: 403,
      });
    } finally {
      await f.owner.query('UPDATE app.tenant SET synthetic=true WHERE id=$1', [otherWorkspace]);
    }
    await f.owner.query('UPDATE app.tenant SET synthetic=false WHERE id=$1', [f.tenantA]);
    try {
      await expect(desk.list(ctxOf('owner'), {})).rejects.toMatchObject({ status: 403 });
    } finally {
      await f.owner.query('UPDATE app.tenant SET synthetic=true WHERE id=$1', [f.tenantA]);
    }
    // Real use allowed (the switch, an enabled real-use configuration and the real processing purpose on the owner's
    // membership): the owner of a real staff workspace reads the real organiser workspace's programme and never a
    // sample one. Only the database owner can change these rows, as in ai-connect.test.ts.
    const existing = (
      await f.owner.query('SELECT enabled FROM customer_private.real_use_configuration')
    ).rows[0] as { enabled: boolean } | undefined;
    const configuration = async (enabled: boolean | null) => {
      await f.owner.query(
        'ALTER TABLE customer_private.real_use_configuration DISABLE TRIGGER USER',
      );
      try {
        if (enabled === null)
          await f.owner.query('DELETE FROM customer_private.real_use_configuration');
        else
          await f.owner.query('UPDATE customer_private.real_use_configuration SET enabled=$1', [
            enabled,
          ]);
      } finally {
        await f.owner.query(
          'ALTER TABLE customer_private.real_use_configuration ENABLE TRIGGER USER',
        );
      }
    };
    const purposesBefore = (
      await f.owner.query(
        'SELECT allowed_purposes FROM app.membership WHERE tenant_id=$1 AND user_id=$2',
        [f.tenantA, f.users.owner!.id],
      )
    ).rows[0].allowed_purposes as string[];
    const purposes = async (next: string[]) => {
      await f.owner.query('ALTER TABLE app.membership DISABLE TRIGGER USER');
      try {
        await f.owner.query(
          'UPDATE app.membership SET allowed_purposes=$3 WHERE tenant_id=$1 AND user_id=$2',
          [f.tenantA, f.users.owner!.id, next],
        );
      } finally {
        await f.owner.query('ALTER TABLE app.membership ENABLE TRIGGER USER');
      }
    };
    const switchBefore = process.env.CORRIDRA_REAL_USE_ENABLED;
    try {
      if (existing) await configuration(true);
      else
        await f.owner.query(
          "INSERT INTO customer_private.real_use_configuration(issuer,executor_id,intake_tenant_id,owner_id,notice_version,enabled) VALUES('https://delegations-desk-fixture.example/auth',$1,$2,$3,'real-intake-2026-10-21-v1',true)",
          [f.serviceId, f.tenantA, f.users.owner!.id],
        );
      await purposes([...purposesBefore, 'commercial_qualification']);
      await f.owner.query('UPDATE app.tenant SET synthetic=false WHERE id = ANY($1::uuid[])', [
        [f.tenantA, otherWorkspace],
      ]);
      process.env.CORRIDRA_REAL_USE_ENABLED = 'true';
      const page = await desk.list(ctxOf('owner'), {});
      expect(page.programmes.map((row) => row.programmeId)).toEqual([withdrawn]);
      expect(page.total).toBe(1);
      expect((await desk.detail(ctxOf('owner'), withdrawn)).programmeId).toBe(withdrawn);
      await expect(desk.detail(ctxOf('owner'), published)).rejects.toMatchObject({
        status: 403,
      });
      // The same staff workspace with real use switched off again reads nothing.
      await configuration(false);
      await expect(desk.list(ctxOf('owner'), {})).rejects.toMatchObject({ status: 403 });
    } finally {
      if (switchBefore === undefined) delete process.env.CORRIDRA_REAL_USE_ENABLED;
      else process.env.CORRIDRA_REAL_USE_ENABLED = switchBefore;
      await f.owner.query('UPDATE app.tenant SET synthetic=true WHERE id = ANY($1::uuid[])', [
        [f.tenantA, otherWorkspace],
      ]);
      await purposes(purposesBefore);
      await configuration(existing ? existing.enabled : null);
    }
    expect((await desk.list(ctxOf('owner'), {})).total).toBe(2);
  });
});

describe('read only', () => {
  test('reading writes no row anywhere', async () => {
    const before = await writes();
    const rows = await digest(f, watched);
    for (let n = 0; n < 3; n++) {
      await desk.list(ctxOf('owner'), {});
      await desk.detail(ctxOf('owner'), published);
    }
    expect(await writes()).toEqual(before);
    expect(await digest(f, watched)).toEqual(rows);
  });

  test('the module adds only the desk functions: no command exists', async () => {
    const names = (
      await f.owner.query(
        `SELECT p.oid::regprocedure::text AS n FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace
         WHERE s.nspname IN ('customer','customer_private') AND p.proname ILIKE '%programme\\_desk%' ORDER BY 1`,
      )
    ).rows.map((row) => row.n);
    expect(names.sort()).toEqual([
      'customer.staff_programme_desk(uuid,integer)',
      'customer.staff_programme_desk_detail(uuid)',
      'customer_private.staff_programme_desk_actor()',
      'customer_private.staff_programme_desk_item(uuid,timestamp with time zone)',
      'customer_private.staff_programme_desk_rows(boolean)',
    ]);
  });

  test('a staff session calling the organiser decision function is refused and nothing is decided', async () => {
    await expect(
      as(ctxOf('owner'), 'SELECT customer.programme_application_command($1,$2,$3) AS r', [
        randomUUID(),
        'decide',
        JSON.stringify({
          workspaceId,
          programmeId: published,
          applicationId: applicationIds.erin,
          expectedVersion: 0,
          decision: 'DECLINED',
          note: 'Synthetic staff attempt to decide for the organiser.',
        }),
      ]),
    ).rejects.toMatchObject({ code: expect.stringMatching(/^(42501|22023|23514)$/) });
    expect(
      (
        await f.owner.query(
          'SELECT count(*)::int n FROM customer_private.programme_application_decision WHERE application_id=$1',
          [applicationIds.erin],
        )
      ).rows[0].n,
    ).toBe(0);
  });
});
