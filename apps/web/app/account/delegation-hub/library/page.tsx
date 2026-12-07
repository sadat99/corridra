import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { customerProgrammesEnabled } from '@corridra/auth/customer-programmes';
import { customerProgrammePricingEnabled } from '@corridra/auth/customer-programme-pricing';
import { customerProgrammeTemplatesEnabled } from '@corridra/auth/customer-programme-templates';
import { readNeonAuthConfig } from '@corridra/config';
import { CustomerShell } from '../../../../components/customer-shell';
import { SegmentLinks } from '../../../../components/ux/sub-tabs';
import { neonAuth } from '../../../../lib/neon-auth';
import { uxSwitchOn } from '../../../../lib/ux-switches';
import { v18LibraryWords as words } from '../../../../lib/ux/account-v18-words';
import { loadWorkItems } from '../../../../lib/work-items/load';
import { BackContext } from '../../delegations/context-line';
import { organiseRows } from '../delegation-rows';
import { delegationHubPath } from '../delegation-tabs';
import '../delegation-hub.css';
import '../organising-list.css';
import './library.css';
import '../organising-style.css';
import { LibraryClient } from './library-client';
import { libraryHref, libraryViews, parseLibraryView } from './library-views';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Library | Corridra',
  robots: { index: false, follow: false },
};

type Query = Record<'workspace' | 'view' | 'capture', string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const organisingPath = `${delegationHubPath}?tab=organising`;

/**
 * The Library body, read after the frame is drawn. The person is checked here: a page that cannot check the account
 * draws nothing. The workspaces and programmes come from the work list the Organising list already reads; each panel
 * then makes its own reads and checks the person's role, so someone who may not use a part sees what that part says.
 */
async function Body({ query }: { query: Query }) {
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL;
  const session = issuer
    ? await neonAuth()
        ?.getSession({ query: { disableCookieCache: true } })
        .catch(() => null)
    : null;
  if (!issuer || !session) return null;
  const here = libraryHref(parseLibraryView(query.view), first(query.workspace));
  if (session.error)
    return (
      <div className="deleg18-state">
        <p role="alert" lang="en">
          {words.loadError}
        </p>
        <Link prefetch={false} className="text-link" href={here} lang="en">
          {words.tryAgain}
        </Link>
      </div>
    );
  if (!session.data?.user) redirect(`/signin?next=${encodeURIComponent(here)}`);
  if (session.data.user.emailVerified !== true) redirect('/verify-email');
  const subject = session.data.user.id;
  const list = await loadWorkItems(subject, issuer);
  const rows = organiseRows(list);
  // A workspace the address names must be one of the person's own; otherwise the first with a programme, then the first.
  const workspaces = list.workspaces.map(({ id, name }) => ({ id, name }));
  const asked = first(query.workspace);
  const workspace =
    workspaces.find((item) => item.id === asked) ??
    workspaces.find((item) => rows.some((row) => row.workspaceId === item.id)) ??
    workspaces[0];
  if (!workspace)
    return (
      <div className="deleg18-state">
        <h2 className="deleg18-name" lang="en">
          {words.noWorkspaceTitle}
        </h2>
        <p lang="en">{words.noWorkspaceLine}</p>
        <Link prefetch={false} className="text-link" href={organisingPath} lang="en">
          {words.noWorkspaceAction}
        </Link>
      </div>
    );
  const pricingOn = customerProgrammePricingEnabled();
  const offered = libraryViews.filter((view) => view === 'templates' || pricingOn);
  const requested = parseLibraryView(query.view);
  const view = offered.includes(requested) ? requested : 'templates';
  const programmes = rows
    .filter((row) => row.workspaceId === workspace.id && !row.archived && row.programmeId)
    .map((row) => ({ id: row.programmeId!, name: row.title }));
  return (
    <>
      <div className="deleg18-seg">
        <SegmentLinks
          label={words.viewsLabel}
          segments={offered.map((id) => ({
            id,
            label: words.views[id],
            href: libraryHref(id, workspace.id),
            current: id === view,
          }))}
        />
      </div>
      <LibraryClient
        subject={subject}
        issuer={issuer}
        workspaces={workspaces}
        workspaceId={workspace.id}
        view={view}
        programmes={programmes}
        capture={first(query.capture)}
        buyingTrip={uxSwitchOn('CORRIDRA_DELEGATION_BUYING_TRIP')}
      />
    </>
  );
}

/**
 * Library (owner, 6 Dec 2026): templates, fee schedules, series and exports on one page under Delegations, Organising.
 * The panels are the ones the workspace page used to hold in two tabs; their records, commands and amounts are unchanged.
 * Set to "false", the Library switch removes this page and the workspace tabs are as they were.
 */
export default async function Page({ searchParams }: { searchParams?: Promise<Query> } = {}) {
  if (
    !uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') ||
    !uxSwitchOn('CORRIDRA_UX_LIBRARY') ||
    !customerProgrammesEnabled() ||
    !customerProgrammeTemplatesEnabled()
  )
    notFound();
  const query = (await searchParams) ?? ({} as Query);
  return (
    <CustomerShell
      tab="delegations"
      eyebrow="DELEGATIONS"
      title={words.title}
      frame={{
        context: <BackContext href={organisingPath} label="Delegations" here={words.contextHere} />,
        helper: words.lead,
      }}
    >
      <div className="deleg18" data-surface="organising">
        <Suspense
          fallback={
            <p role="status" aria-busy="true">
              Loading your library…
            </p>
          }
        >
          <Body query={query} />
        </Suspense>
      </div>
    </CustomerShell>
  );
}
