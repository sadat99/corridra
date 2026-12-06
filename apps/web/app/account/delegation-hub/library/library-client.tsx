'use client';
// The Library's body (owner, 6 Dec 2026): the existing Templates, Fee Schedules, Series and Exports panels, shown one
// view at a time for one workspace. Nothing here reads or writes by itself: each panel makes the calls it always made,
// with the same commands and payloads, and checks the person's role itself. A programme list that changes (a template
// applied, a series edition created) is read again by the page.
import { lazy, Suspense, useId, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { v18LibraryWords as words } from '../../../../lib/ux/account-v18-words';
import { libraryHref, type LibraryView } from './library-views';

const ProgrammeTemplates = lazy(() =>
  import('../../delegations/programme-templates').then((module) => ({
    default: module.ProgrammeTemplates,
  })),
);
const ProgrammePricing = lazy(() =>
  import('../../delegations/programme-pricing').then((module) => ({
    default: module.ProgrammePricing,
  })),
);

export type LibraryProgramme = { id: string; name: string };

export function LibraryClient({
  subject,
  issuer,
  workspaces,
  workspaceId,
  view,
  programmes,
  capture,
  buyingTrip,
}: {
  subject: string;
  issuer: string;
  workspaces: readonly { id: string; name: string }[];
  workspaceId: string;
  view: LibraryView;
  /** The workspace's programmes that are not archived, for the capture list, the series and the exports. */
  programmes: readonly LibraryProgramme[];
  /** Save as Template from a programme's More menu: the programme whose plan Templates captures once it is read. */
  capture?: string;
  buyingTrip: boolean;
}) {
  const router = useRouter();
  const selectId = useId();
  const list = useMemo(() => [...programmes], [programmes]);
  // The turn is fixed: an address asks for one capture, and a new address is a new page.
  const captureRequest = useMemo(
    () =>
      capture && list.some((p) => p.id === capture) ? { programmeId: capture, turn: 1 } : null,
    [capture, list],
  );
  const onChanged = () => router.refresh();
  return (
    <div className="library18">
      {workspaces.length > 1 ? (
        <div className="deleg18-filters">
          <div className="field deleg18-filter">
            <label htmlFor={selectId} lang="en">
              {words.workspaceLabel}
            </label>
            <select
              id={selectId}
              value={workspaceId}
              onChange={(event) => router.push(libraryHref(view, event.target.value))}
            >
              {workspaces.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : null}
      {/* Each panel keys itself by account and workspace, so choosing another workspace never carries typed text across. */}
      {view === 'templates' ? (
        <Suspense fallback={<p role="status">Loading templates…</p>}>
          <ProgrammeTemplates
            subject={subject}
            issuer={issuer}
            workspaceId={workspaceId}
            buyingTrip={buyingTrip}
            captureRequest={captureRequest}
            programmes={list}
            library
            onChanged={onChanged}
          />
        </Suspense>
      ) : (
        <Suspense fallback={<p role="status">Loading…</p>}>
          <ProgrammePricing
            subject={subject}
            issuer={issuer}
            workspaceId={workspaceId}
            programmes={list}
            view={view === 'fee-schedules' ? 'pricing' : view}
            onChanged={onChanged}
          />
        </Suspense>
      )}
    </div>
  );
}
