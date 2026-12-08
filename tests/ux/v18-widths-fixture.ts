import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';
import { company, companyPage, context } from './v18-company-fixture';
import { resolve } from 'node:path';

// Customer account v18, widths: the real signed-in frame (header with Acting for, the rail, the phone bar and the page's quiet
// title) and, inside it, the real component of each screen with its real stylesheet, on one small bundled page. The reads each
// screen makes are answered by the spec; every name, date and company is invented. `?scene=` picks the screen; `?many=1` gives Meetings fourteen rows, so its Done disclosure is drawn. This is a
// component protocol fixture, not the production build: the server-drawn parts of a page (its own reads, its cookies) are
// measured by tests/e2e/verification/revamp-s2/customer-v18-widths.spec.ts on the database-backed server.
// Shared by v18-widths.spec.ts.
export const fixturePath = '/__v18-widths-fixture';
export const issuer = 'https://ep-ui-fixture.neonauth.c-5.eu-central-1.aws.neon.tech/corridra/auth';
export const requestId = '11111111-1111-4111-8111-111111111111';

export const scenes = [
  'home',
  'work',
  'meetings',
  'results',
  'hub',
  'taking-part',
  'organising',
  'programme',
  'join',
  'organise',
  'businesses',
  'billing',
  'more',
  'room',
  'companies',
] as const;
export type Scene = (typeof scenes)[number];

const entry = `
import { createRoot } from 'react-dom/client';
import { LanguageProvider } from {{language-provider}};
import { WorkspaceShell } from {{workspace-shell}};
import { AppHeader } from {{app-header}};
import { BrandLockup } from {{site-header}};
import { LeftNavFrame } from {{left-nav}};
import { CustomerPhoneBar } from {{customer-phone-bar}};
import { CustomerRailFoot, CustomerRailTop, CustomerSideNav } from {{customer-rail}};
import { ActingForNote } from {{acting-for-menu}};
import { customerBusinessLinks, customerTabs } from {{customer-navigation}};
import { MoveView } from {{move-view}};
import { WorkListV18 } from {{work-list-v18}};
import { SavedRequestsOnly } from {{my-work-requests}};
import { MyWorkTabs } from {{my-work-tabs}};
import { ReportsTabs } from {{reports-tabs}};
import { MeetingsListV18 } from {{meetings-list-v18}};
import { DelegationTabs } from {{delegation-tabs}};
import { DelegationList } from {{delegation-list}};
import { ProgrammeJourney } from {{programme-journey}};
import { LinkCard, StartRequestCard, WayInLine } from {{join-cards-v18}};
import { OrganiseSteps, ReviewChecklist } from {{organise-v18}};
import { BusinessRows, TeamCard } from {{business-list-v18}};
import { InvoiceSummary } from {{invoice-summary-v18}};
import { MoreCards } from {{more-cards-v18}};
import { moreGroups } from {{more-cards}};
import { RoomView } from {{room-view}};
import { CompanyPortfolio } from {{company-portfolio}};
import { SubTabs } from {{sub-tabs}};
import {{assist-css}};
import {{join-css}};
import {{businesses-css}};
import {{billing-css}};
import {{organise-css}};
import {{programme-room-css}};

const q = new URLSearchParams(location.search);
const scene = q.get('scene');
const long = 'Foshan Shunde Longname Textile Manufacturing and Trading Company Limited Unbroken'.repeat(2);
const subject = 'synthetic-alice';
const issuer = ${JSON.stringify(issuer)};
const stamp = (n) => new Date(Date.UTC(2026, 10, 30 - n, 9)).toISOString();

const tabs = customerTabs({ companies: true, move: true, v18: true });
const items = tabs.map((item) => ({
  key: item.key,
  label: <span lang="en">{item.label}</span>,
  href: item.href,
  icon: item.icon,
  count: undefined,
}));
const business = customerBusinessLinks({ businesses: true, billing: true }).map((link) => ({
  ...link,
  label: <span lang="en">{link.label}</span>,
}));
const hereFor = { home: 'home', work: 'requests', meetings: 'requests', results: 'requests', hub: 'delegations', 'taking-part': 'delegations', organising: 'delegations', programme: 'delegations', join: 'delegations', organise: 'delegations', businesses: 'more', billing: 'more', more: 'more', room: 'requests', companies: 'companies' };
const words = { navLabel: 'Customer navigation', menuLabel: 'Menu', closeLabel: 'Close menu', collapseLabel: 'Collapse menu', expandLabel: 'Expand menu' };
const brand = <BrandLockup />;

function Frame({ children, title, quiet }) {
  const here = hereFor[scene] ?? 'home';
  return (
    <div className="site-shell">
    <AppHeader kind="customer" live={false} notifications brandMark={brand} />
    <LeftNavFrame
      navId="customer-navigation"
      words={words}
      narrow="tabs"
      bar={<CustomerPhoneBar label="Main places" items={items} current={here} />}
      nav={<CustomerSideNav id="customer-navigation" label={words.navLabel} items={items} current={here} journeys={[]} groups={[]} business={business} />}
      top={<CustomerRailTop />}
      foot={<CustomerRailFoot href={null} allTools />}
    >
      <ActingForNote workspaces={[{ id: 'w1', name: 'Atelier Rahman Garments', role: 'owner' }, { id: 'w2', name: 'Dhaka Trading', role: 'admin' }]} chosenId={null} />
      <WorkspaceShell title={title} quietTitle={quiet} customer>
        {children}
      </WorkspaceShell>
    </LeftNavFrame>
    </div>
  );
}

const workItem = (n, over = {}) => ({
  key: 'request:r' + n,
  kind: 'request',
  id: 'r' + n,
  workspaceId: n % 2 ? 'w1' : 'w2',
  family: ['SOURCE', 'SELL', 'ORGANISE', 'UNCLASSIFIED'][n % 4],
  title: 'Request number ' + n + ' for a long product name',
  status: 'MEETINGS',
  at: stamp(n),
  atKind: 'updated',
  href: '/account/rooms/r' + n,
  reference: 'RQ-00000' + n,
  route: { from: 'Bangladesh', to: 'China' },
  ...over,
});
const workList = {
  items: [
    workItem(1), workItem(2, { status: 'DRAFT' }), workItem(3), workItem(4, { status: 'QUALIFICATION' }), workItem(5),
    { ...workItem(6), kind: 'draft', key: 'draft:d6', id: 'd6', status: '', title: 'A saved request with a rather long title that does not fit' },
  ],
  unreadable: [], partial: false, skippedWorkspaces: 0,
  workspaces: [{ id: 'w1', name: 'Atelier Rahman Garments' }, { id: 'w2', name: 'Dhaka Trading' }],
};

// With ?requests=1 the work rows carry the private request ids the saved-request read answers with (a uuid each).
const savedId = (n) => '11111111-1111-4111-8111-00000000000' + n;
const savedWorkList = { ...workList, items: workList.items.map((item) => item.kind === 'request' ? { ...item, id: savedId(item.id.slice(1)) } : item) };

const home = {
  business: null, taskWork: {}, businessNames: { w1: 'Atelier Rahman Garments', w2: 'Dhaka Trading' },
  progress: [1, 2, 3].map((n) => ({
    key: 'request:r' + n, title: 'Request number ' + n, kind: 'request', journey: ['source', 'sell', 'organise'][n - 1], workspaceId: 'w1',
    reference: 'RQ-00000' + n, route: { from: 'Bangladesh', to: 'China' }, status: n === 2 ? 'QUALIFICATION' : 'MEETINGS',
    statusWords: n === 2 ? 'Waiting on the Corridra team' : 'Meetings are being arranged', dateWords: 'Updated', at: stamp(n), href: '/account/rooms/r' + n,
  })),
};
const moveModel = {
  cards: [
    { id: 'c1', kind: 'draft', verb: 'finish', holder: 'you', context: 'Source suppliers in Guangdong', href: '/account/request', requestId: 'r1' },
    { id: 'c2', kind: 'move', verb: 'answer', holder: 'you', context: 'Sell in Spain', object: 'Confirm the sample address', href: '/account/rooms/r2', requestId: 'r2' },
  ],
  waiting: [], replyCandidates: [], latest: null,
};
const journeyCard = (journey, n) => ({ journey, id: 'r' + n, workspaceId: 'w1', count: '1', title: 'Request ' + n, kind: 'request', status: 'MEETINGS', statusWords: 'Meetings', dateWords: 'Updated', at: stamp(n), href: '/account/rooms/r' + n, listHref: '/account?view=work' });

const meetingRow = (n, group, details) => ({
  group, journey: ['source', 'sell', 'organise'][n % 3], reference: 'RQ-00000' + n,
  card: {
    key: 'm' + n, name: 'Visit ' + n + ' with a long factory name', nameLang: undefined,
    badge: { text: group === 'past' ? 'Held' : 'Scheduled', tone: group === 'past' ? 'positive' : 'info' },
    requestTitle: 'Sell in Spain', requestLang: undefined, href: '/account/rooms/r' + n, linkLabel: 'Open the request',
    details: details === undefined ? { starts: { iso: stamp(n), text: 'Fri 13 Nov, 10:00 (Dhaka)' }, ends: { iso: stamp(n), text: 'Fri 13 Nov, 12:30 (Dhaka)' }, place: 'Gazipur factory', placeLang: undefined } : details,
  },
});

const scenesNode = {
  home: () => (
    <MoveView model={moveModel} startHref="/account/request" journeys={[journeyCard('source', 1), journeyCard('sell', 2), journeyCard('organise', 3)]} taskJourneys={{ c1: 'source', c2: 'sell' }} viewer="v" accountV18 home={home} />
  ),
  work: () => (
    <>
      <MyWorkTabs current="requests" meetings />
      {q.get('only') ? (
        <SavedRequestsOnly subject={subject} issuer={issuer} statuses={['DRAFT', 'QUALIFICATION', 'MEETINGS', 'CLOSED', 'CANCELLED']} detailsEnabled />
      ) : (
      <WorkListV18
        list={q.get('empty') ? { ...savedWorkList, items: [] } : q.get('requests') ? savedWorkList : workList}
        filter="all"
        workspacesHref="/account/businesses"
        requests={q.get('requests') ? { subject, issuer, statuses: ['DRAFT', 'QUALIFICATION', 'MEETINGS', 'CLOSED', 'CANCELLED'], detailsEnabled: true } : undefined}
      />
      )}
    </>
  ),
  meetings: () => (
    <>
      <MyWorkTabs current="meetings" meetings />
      <MeetingsListV18 opensRequest rows={q.get('many') === '1'
        ? Array.from({ length: 14 }, (_, i) => meetingRow(i + 1, i < 8 ? 'upcoming' : 'past'))
        : [meetingRow(1, 'upcoming'), meetingRow(2, 'upcoming'), meetingRow(3, 'undated', { starts: null, ends: null, place: 'Dhaka Chamber of Commerce', placeLang: undefined }), meetingRow(4, 'past')]} />
    </>
  ),
  results: () => (
    <>
      <MyWorkTabs current="results" meetings />
      <ReportsTabs delivered={<p>Delivered reports.</p>} shared={<p>Shared.</p>} saved={<p>Saved.</p>} members={<p>Members.</p>} journey={false} v18={{ deliveredCount: '3', business: false }} />
    </>
  ),
  hub: () => (
    <div className="deleg18">
      <DelegationTabs tab="taking-part" />
      <DelegationList
        tab="taking-part"
        partial={false}
        unread={false}
        startHref="/account/request?goal=delegation"
        joinHref="/account/delegations"
        stepsOn={false}
        subject={subject}
        issuer={issuer}
        rows={[
          { key: 'o1', role: 'organise', title: 'Dhaka Garment Sourcing Trip', line: 'Atelier Rahman Garments', href: '/account/delegations/w1/p1', date: '30 Nov 2026', dateWords: 'Updated' },
          { key: 'registration:p1', role: 'participate', title: long, line: 'Alice Rahman', href: '/account/delegations#registration-p1', date: '28 Nov 2026', dateWords: 'Registered' },
        ]}
      />
    </div>
  ),
  'taking-part': () => (
    <div className="deleg18">
      <DelegationTabs tab="taking-part" takingPartCount="9" />
      <DelegationList
        tab="taking-part"
        partial={false}
        unread={false}
        startHref="/account/request?goal=delegation"
        joinHref="/account/delegations?join=1"
        stepsOn
        groupedOn
        subject={subject}
        issuer={issuer}
        rows={[
          ['dhaka', 'Dhaka Buying Mission, March 2027', '4 Nov 2026'],
          ['canton', 'Canton Fair Delegation, April 2027', '19 Oct 2026'],
          ['istanbul', long, '30 Sep 2026'],
          ['seoul', 'Seoul Medical Fair Group, May 2027', '2 Oct 2026'],
          ['bangkok', 'Bangkok Electronics Fair, July 2027', '1 Sep 2026'],
          ['singapore', 'Singapore Logistics Forum, August 2027', '27 Aug 2026'],
          ['guangzhou', 'Guangzhou Sourcing Trip, November 2026', '8 Aug 2026'],
          ['delhi', 'Delhi Machinery Expo, October 2026', '14 Jul 2026'],
          ['ended', 'Yiwu Market Visit, September 2026', '2 Jul 2026'],
          ['broken', 'Hanoi Furniture Week, January 2027', '1 Jul 2026'],
        ].map(([id, title, date]) => ({ key: 'registration:' + id, role: 'participate', title, href: '/account/delegation-hub/' + id, date, dateWords: 'Registered' }))}
      />
    </div>
  ),
  organising: () => (
    <div className="deleg18">
      <DelegationTabs tab="organising" takingPartCount="9" />
      <DelegationList
        tab="organising"
        partial={false}
        unread={false}
        startHref="/account/request?goal=delegation"
        stepsOn
        groupedOn
        organising={{
          workspaces: [{ id: 'w1', name: 'Acme Textiles' }, { id: 'w2', name: 'Beta Imports' }],
          workspace: q.get('workspace') ?? undefined,
          archived: q.get('archived') === '1',
          participantsOn: true,
          projectionsOn: true,
          pagesOn: true,
          libraryOn: true,
        }}
        subject={subject}
        issuer={issuer}
        rows={[
          ['p1', 'Guangzhou Buying Trip, March 2027', 'w1', false],
          ['p2', 'Dhaka Textile Mission, April 2027', 'w2', false],
          ['p3', 'Istanbul Furniture Visit, May 2027', 'w1', false],
          ['p4', 'Seoul Medical Fair, June 2027', 'w2', false],
          ['p5', 'Bangkok Electronics Fair, July 2027', 'w1', false],
          ['p6', 'Singapore Logistics Forum, August 2027', 'w1', false],
          ['p7', 'Yiwu Market Visit, September 2026', 'w1', false],
          ['p8', 'Pilot Visit, 2025', 'w1', true],
          ['p9', 'Hanoi Furniture Week, January 2027', 'w2', false],
        ].map(([id, title, ws, archived]) => ({ key: 'programme:' + id, role: 'organise', title, line: ws === 'w1' ? 'Acme Textiles' : 'Beta Imports', href: '/account/delegations/' + ws, workspaceId: ws, programmeId: id, archived, date: '3 Nov 2026', dateWords: 'Created' }))}
      />
    </div>
  ),
  programme: () => (
    <ProgrammeJourney
      subject={subject}
      issuer={issuer}
      registration={{ id: 'canton', name: 'Canton Fair Delegation, April 2027', programmeId: 'p-canton', registeredOn: '19 Oct 2026', displayLabel: 'Procurement lead', labelVersion: 1, labelChangedBy: 'participant', reportingPurpose: 'your company buying plan for April.' }}
      flags={{ termsEnabled: true, contextEnabled: false, missionSharesEnabled: true, coordinationEnabled: true, projectionsEnabled: false, objectivePathEnabled: false, draftsEnabled: false }}
    />
  ),
  join: () => (
    <div className="join18">
      <div className="join18-cards">
        <LinkCard />
        <StartRequestCard href="/account/request" />
      </div>
      <div className="join18-lower">
        <section className="join18-continue">
          <h2>Continue</h2>
          <WayInLine way={{ step: 4, name: 'Confirm your place', next: 'Fee and payment' }} />
          <dl className="join18-facts">
            <div><dt>Registered as</dt><dd>{long}</dd></div>
            <div><dt>Programme</dt><dd>Canton Fair Visit</dd></div>
          </dl>
        </section>
      </div>
    </div>
  ),
  organise: () => (
    <div className="first-run" data-account="v18">
      <OrganiseSteps step={1} />
      <div className="org18-card">
        <ReviewChecklist locked={false} onEdit={() => {}} items={[
          { key: 'a', label: 'Programme name', value: long, done: true, step: 0 },
          { key: 'b', label: 'Eligibility', value: '', done: false, step: 1 },
        ]} />
      </div>
    </div>
  ),
  businesses: () => (
    <div className="biz18">
      <BusinessRows rows={[
        { id: 'w1', name: long, archived: false, requests: { active: 2, total: 3 }, isDefault: true, link: null, menu: <details className="ux-menu"><summary className="ux-menu-button">Manage</summary></details> },
        { id: 'w2', name: 'Dhaka Trading', archived: true, requests: { active: 0, total: 0 }, isDefault: false, link: null, menu: <details className="ux-menu"><summary className="ux-menu-button">Manage</summary></details> },
      ]} />
      <TeamCard />
    </div>
  ),
  billing: () => (
    <>
      <SubTabs label="Billing sections" className="billing18-tabs" tabs={[
        { id: 'plan', label: 'Plan', panel: <p>Plan</p> },
        { id: 'invoices', label: 'Invoices', panel: (
          <InvoiceSummary kind="real" invoices={[
            { id: 'i1', number: 'INV-2026-0001', planTitle: 'Team plan for a year', currency: 'USD', totalMinor: '1840000', status: 'unpaid', overdue: true },
            { id: 'i2', number: 'INV-2026-0002', planTitle: null, currency: 'BDT', totalMinor: '9900', status: 'paid', overdue: false },
          ]} />
        ) },
      ]} />
    </>
  ),
  more: () => (
    <MoreCards groups={moreGroups({ businesses: true, billing: true, programmes: true, notifications: true, allTools: true })} />
  ),
  room: () => (
    <RoomView requestId={${JSON.stringify(requestId)}} subject={subject} issuer={issuer} link={{ reportAvailable: false, savedResourceId: null }} serviceRequestsEnabled decisionsEnabled={false} lenses trip={false} accountV18 />
  ),
  companies: () => <CompanyPortfolio subject={subject} issuer={issuer} serviceRequestsEnabled v18 />,
};

const quiet = !['companies'].includes(scene);
createRoot(document.getElementById('app')).render(
  <LanguageProvider offered={[{ code: 'en', draft: false }]}>
    <Frame title={quiet ? null : 'Companies'} quiet={quiet ? true : undefined}>{scenesNode[scene]()}</Frame>
  </LanguageProvider>,
);
`;

const app = (path: string) => JSON.stringify(resolve('apps/web', path));
const modules: Record<string, string> = {
  'language-provider': app('components/language-provider.tsx'),
  'workspace-shell': app('components/workspace-shell.tsx'),
  'app-header': app('components/ux/app-header.tsx'),
  'site-header': app('components/site-header.tsx'),
  'left-nav': app('components/ux/left-nav.tsx'),
  'customer-phone-bar': app('components/ux/customer-phone-bar.tsx'),
  'customer-rail': app('components/ux/customer-rail.tsx'),
  'acting-for-menu': app('components/ux/acting-for-menu.tsx'),
  'customer-navigation': app('lib/ux/customer-navigation.ts'),
  'move-view': app('app/account/move/move-view.tsx'),
  'work-list-v18': app('app/account/work-list-v18.tsx'),
  'my-work-requests': app('app/account/my-work-requests.tsx'),
  'my-work-tabs': app('components/ux/my-work-tabs.tsx'),
  'reports-tabs': app('app/account/reports-tabs.tsx'),
  'meetings-list-v18': app('app/account/meetings/meetings-list-v18.tsx'),
  'delegation-tabs': app('app/account/delegation-hub/delegation-tabs.tsx'),
  'delegation-list': app('app/account/delegation-hub/delegation-list.tsx'),
  'programme-journey': app('app/account/delegation-hub/[registrationId]/programme-journey.tsx'),
  'join-cards-v18': app('app/account/delegations/join-cards-v18.tsx'),
  'organise-v18': app('app/account/delegations/organise-v18.tsx'),
  'business-list-v18': app('app/account/businesses/business-list-v18.tsx'),
  'invoice-summary-v18': app('app/account/billing/invoice-summary-v18.tsx'),
  'more-cards-v18': app('app/account/more-cards-v18.tsx'),
  'more-cards': app('lib/ux/more-cards.ts'),
  'room-view': app('app/account/rooms/[requestId]/room-view.tsx'),
  'company-portfolio': app('app/account/companies/company-portfolio.tsx'),
  'sub-tabs': app('components/ux/sub-tabs.tsx'),
  'assist-css': app('app/account/delegations/assist/assist-v18.css'),
  'join-css': app('app/account/delegations/join-v18.css'),
  'businesses-css': app('app/account/businesses/businesses-v18.css'),
  'billing-css': app('app/account/billing/billing-v18.css'),
  'organise-css': app('app/account/delegations/organise-v18.css'),
  'programme-room-css': app('app/account/delegations/programme-room-v18.css'),
};

/**
 * The app's global stylesheet as the build makes it: Tailwind's reset (border-box sizing, list and button resets) is part of
 * it, and the widths below mean nothing without it. Built once with the app's own PostCSS plugin.
 */
let globals: Promise<string> | undefined;
function globalStyles(): Promise<string> {
  globals ??= (async () => {
    const web = createRequire(resolve('apps/web/package.json'));
    const tailwind = web('@tailwindcss/postcss');
    const postcss = createRequire(web.resolve('@tailwindcss/postcss'))('postcss');
    const file = resolve('apps/web/app/globals.css');
    const result = await postcss([tailwind()]).process(readFileSync(file, 'utf8'), { from: file });
    return result.css as string;
  })();
  return globals;
}

/** The fixture page: a next/link and next/navigation stand-in, the real stylesheets, one bundle for every scene. */
export async function widthsFixtureHtml(): Promise<string> {
  const contents = entry.replace(/\{\{([a-z0-9-]+)\}\}/g, (_, key: string) => modules[key]!);
  const bundle = await build({
    stdin: { contents, loader: 'tsx', resolveDir: resolve('apps/web') },
    plugins: [
      {
        name: 'next-fixture',
        setup(b) {
          b.onResolve({ filter: /^next\/(link|navigation)$/ }, (args) => ({
            path: args.path,
            namespace: 'fixture',
          }));
          b.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({
            loader: 'tsx',
            resolveDir: resolve('apps/web'),
            contents:
              args.path === 'next/link'
                ? 'export default function Link({prefetch,...props}){return <a {...props}/>}'
                : "const router={replace(){},push(){},refresh(){},back(){},prefetch(){}};export function useRouter(){return router}export const usePathname=()=>new URLSearchParams(location.search).get('path')??'/account';export const useSearchParams=()=>new URLSearchParams(location.search);",
          }));
        },
      },
    ],
    nodePaths: [resolve('apps/web/node_modules')],
    bundle: true,
    external: ['/flags/*'],
    outdir: 'out',
    loader: { '.css': 'css', '.woff2': 'empty' },
    write: false,
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
  });
  const js = bundle.outputFiles.find((file) => file.path.endsWith('.js'))!.text;
  const bundled = bundle.outputFiles.find((file) => file.path.endsWith('.css'))?.text ?? '';
  const css = [
    await globalStyles(),
    readFileSync(resolve('apps/web/components/ux/shells.css'), 'utf8'),
    bundled,
  ].join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Widths fixture</title><style>${css}</style></head><body><div id="app"></div><script type="module">${js.replace(/<\/script/g, '<\\/script')}</script></body></html>`;
}

const long =
  'Foshan Shunde Longname Textile Manufacturing and Trading Company Limited Unbroken'.repeat(2);

/** What the Room reads for its request: a sent request at the Visit stage with one team reply. */
const roomDetail = {
  id: requestId,
  synthetic: true,
  available: true,
  original: { objective: 'Source suppliers in Guangdong for the autumn range', market: 'CN' },
  progress: {
    status: 'MEETINGS',
    receivedAt: '2026-10-02T09:00:00Z',
    replies: [
      { body: 'Meetings are being arranged for November.', createdAt: '2026-10-09T10:00:00Z' },
    ],
  },
};

/** A read stays valid for an hour: a far date would overflow the page's expiry timer and end the read at once. */
const soon = () => new Date(Date.now() + 3_600_000).toISOString();
const feeTerms = {
  version: 3,
  included: 'Sample inclusions',
  excluded: null,
  cancellationTerms: 'Sample cancelling',
  changeTerms: 'Sample changes',
  feesApply: true,
  feeNote: null,
  reason: 'Sample',
  publishedAt: '2026-11-01T00:00:00Z',
};
/** What each fixture registration's place read says (the fee read answers for the ones whose terms say fees apply). */
const termsPlaces: Record<string, Record<string, unknown> | undefined> = {
  dhaka: { enrolment: { status: 'NOT_APPLIED', position: null, reasons: [] } },
  istanbul: { enrolment: { status: 'NOT_APPLIED', position: null, reasons: [] } },
  canton: {
    terms: feeTerms,
    acceptedVersion: 3,
    termsCurrent: true,
    enrolment: { status: 'PLACED', position: null, reasons: [] },
    fees: [{ currency: 'USD', exponent: 2, dueMinor: '240000' }],
    tasks: [
      { title: 'Upload your passport copy', dueOn: '2026-12-12' },
      { title: 'Confirm your arrival flight', dueOn: '2027-03-02' },
    ],
  },
  seoul: { enrolment: { status: 'WAITLISTED', position: 3, reasons: [] } },
  bangkok: { enrolment: { status: 'WAITLISTED', position: 5, reasons: [] } },
  singapore: { enrolment: { status: 'WAITLISTED', position: 7, reasons: [] } },
  guangzhou: { enrolment: { status: 'PLACED', position: null, reasons: [] } },
  delhi: { enrolment: { status: 'PLACED', position: null, reasons: [] } },
  ended: { enrolment: { status: 'CANCELLED', position: null, reasons: [] } },
};

const fixtureUuid = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
/** What each Organising fixture programme's own reads say (people, projection and page counts). */
type OrganisingFixtureRead = {
  invitations: number;
  registered: number;
  starts: string;
  ends: string;
  overlaps: number;
  applications: number;
  awaiting: number;
  people?: 'fails';
  projection?: 'fails';
};
const upcoming = { starts: '2027-03-01T00:00:00Z', ends: '2099-03-05T00:00:00Z' };
const organisingReads: Record<string, OrganisingFixtureRead | undefined> = {
  // Needs you: four applications wait; no invitation sent; two activities overlap.
  p1: { invitations: 1, registered: 1, ...upcoming, overlaps: 0, applications: 4, awaiting: 4 },
  p2: { invitations: 0, registered: 0, ...upcoming, overlaps: 0, applications: 0, awaiting: 0 },
  p3: { invitations: 2, registered: 2, ...upcoming, overlaps: 1, applications: 2, awaiting: 0 },
  // On track.
  p4: { invitations: 3, registered: 3, ...upcoming, overlaps: 0, applications: 3, awaiting: 0 },
  p5: { invitations: 1, registered: 1, ...upcoming, overlaps: 0, applications: 1, awaiting: 0 },
  p6: { invitations: 2, registered: 2, ...upcoming, overlaps: 0, applications: 2, awaiting: 0 },
  // Finished: the recorded end day has passed.
  p7: {
    invitations: 2,
    registered: 2,
    starts: '2020-03-01T00:00:00Z',
    ends: '2020-03-05T00:00:00Z',
    overlaps: 0,
    applications: 2,
    awaiting: 0,
  },
  // The people read of this one fails, so it claims nothing.
  p9: {
    invitations: 0,
    registered: 0,
    ...upcoming,
    overlaps: 0,
    applications: 0,
    awaiting: 0,
    people: 'fails',
  },
};

/** Answers every read the scenes make; any other API call is a 404, so a scene that needs one fails loudly. */
export async function answerFixtureApis(
  page: Page,
  html: string,
  options: { longNames?: boolean } = {},
) {
  const name = options.longNames ? long : 'Foshan Shunde Textile Manufacturing Limited';
  await page.route('**/api/**', (route) => route.fulfill({ status: 404, json: {} }));
  await page.route('**/api/customer-requests/**', (route) => route.fulfill({ json: roomDetail }));
  await page.route('**/api/customer-companies*', (route) =>
    route.fulfill({
      json: companyPage(
        [
          company(1, [
            context(1, {
              company: name,
              missionTitle: 'Source suppliers in Guangdong for the autumn range',
            }),
            context(2, { company: name, missionTitle: 'A second report about the same company' }),
          ]),
          company(2, [
            context(3, {
              company: 'Dubai Retail',
              objective: 'Sell in a new market',
              country: 'Bangladesh',
            }),
          ]),
          company(3, [context(4, { company: 'Unclear Ltd', verification: 'Reviewed by someone' })]),
        ],
        null,
      ),
    }),
  );
  // The registrations list the withdrawal control loads: none, so only its own control is drawn. The Organising scene's
  // per-programme reads (people, projection, page counts) are answered from `organisingReads` below.
  await page.route('**/api/customer-programme-participants*', (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('view') !== 'manage')
      return route.fulfill({ json: { synthetic: true, registrations: [], nextAfter: null } });
    const read = organisingReads[url.searchParams.get('programmeId') ?? ''];
    if (!read || read.people === 'fails') return route.fulfill({ status: 500, json: {} });
    return route.fulfill({
      json: {
        synthetic: true,
        workspaceId: url.searchParams.get('workspaceId'),
        programmeId: url.searchParams.get('programmeId'),
        invitations: Array.from({ length: read.invitations }, (_, i) => ({
          id: fixtureUuid(100 + i),
          label: 'Synthetic invitation ' + (i + 1),
          expiresAt: soon(),
          status: 'USED',
        })),
        registrations: Array.from({ length: read.registered }, (_, i) => ({
          id: fixtureUuid(200 + i),
          status: 'REGISTERED',
          displayLabel: 'Synthetic participant ' + (i + 1),
          consentedAt: '2026-11-05T09:00:00Z',
        })),
        nextInvitationAfter: null,
        nextRegistrationAfter: null,
      },
    });
  });
  await page.route('**/api/customer-programme-projections*', (route) => {
    const url = new URL(route.request().url());
    const read = organisingReads[url.searchParams.get('programmeId') ?? ''];
    if (!read || read.projection === 'fails') return route.fulfill({ status: 500, json: {} });
    return route.fulfill({
      json: {
        workspaceId: url.searchParams.get('workspaceId'),
        programmeId: url.searchParams.get('programmeId'),
        expiresAt: soon(),
        readiness: {
          activeParticipants: read.registered,
          readyParticipants: read.registered,
          definition: 'Sample',
        },
        companies: [],
        context: { version: 1, startsAt: read.starts, endsAt: read.ends, timezone: 'UTC' },
        agenda: [],
        conflicts: Array.from({ length: read.overlaps }, () => ({ left: 'a', right: 'b' })),
        meetings: { state: 'NOT_SHARED', scheduled: null, qualifiedHeld: null },
        nextAfter: null,
      },
    });
  });
  await page.route('**/api/customer-programme-pages*', (route) => {
    const url = new URL(route.request().url());
    const read = organisingReads[url.searchParams.get('programmeId') ?? ''];
    if (!read) return route.fulfill({ status: 500, json: {} });
    return route.fulfill({
      json: {
        version: 1,
        state: 'OPEN',
        applications: read.applications,
        awaiting: read.awaiting,
        sample: true,
      },
    });
  });
  await page.route('**/api/customer-programme-terms*', (route) => {
    const url = new URL(route.request().url());
    const id = url.searchParams.get('registrationId') ?? '';
    const view = url.searchParams.get('view');
    const place = termsPlaces[id];
    if (!place) return route.fulfill({ status: 500, json: {} });
    if (view === 'fees')
      return route.fulfill({
        json: {
          registrationId: id,
          programmeId: 'p-' + id,
          expiresAt: soon(),
          provenance: 'ORGANISER_RECORDED',
          verified: false,
          collectsPayments: false,
          amounts: [
            {
              currency: 'USD',
              exponent: 2,
              dueMinor: '240000',
              recordedMinor: '0',
              outstandingMinor: '240000',
            },
          ],
        },
      });
    return route.fulfill({
      json: {
        registrationId: id,
        programmeId: 'p-' + id,
        programmeName: id,
        expiresAt: soon(),
        terms: null,
        acceptedVersion: null,
        termsCurrent: null,
        criteria: null,
        placesAvailable: true,
        waitlist: false,
        fees: [],
        tasks: [],
        profileChoices: [],
        sendsMessages: false,
        ...place,
      },
    });
  });
  await page.route('**' + fixturePath + '*', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
}
