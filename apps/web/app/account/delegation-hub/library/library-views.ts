// The Library's four views and their addresses (owner, 6 Dec 2026). Pure, so a server page, a client page and the
// redirects from the old workspace tabs share one reading of `?view=`. Navigation only: it grants nothing.
export const libraryViews = ['templates', 'fee-schedules', 'series', 'exports'] as const;
export type LibraryView = (typeof libraryViews)[number];
export const libraryPath = '/account/delegation-hub/library';

/** The view an address names: Templates for none or an unknown word. */
export function parseLibraryView(value: string | string[] | undefined): LibraryView {
  const word = Array.isArray(value) ? value[0] : value;
  return libraryViews.find((view) => view === word) ?? 'templates';
}

/** The address of one view, for one workspace when it is known. `capture` asks Templates to capture that programme's plan. */
export function libraryHref(view: LibraryView, workspaceId?: string, capture?: string): string {
  const query = new URLSearchParams();
  if (workspaceId) query.set('workspace', workspaceId);
  query.set('view', view);
  if (capture) query.set('capture', capture);
  return `${libraryPath}?${query}`;
}

/** The Library's front door (its first view), for one workspace when the list was filtered to it. */
export function libraryEntryHref(workspaceId?: string): string {
  return workspaceId
    ? `${libraryPath}?${new URLSearchParams({ workspace: workspaceId })}`
    : libraryPath;
}

/**
 * Where an old workspace-page address now lands: `?tab=templates` is Templates, `?tab=pricing` is Fee Schedules, and
 * `?section=series|exports` of the pricing tab are Series and Exports. Any other tab stays where it was (null).
 */
export function libraryViewForOldTab(
  tab: string | undefined,
  section: string | undefined,
): LibraryView | null {
  if (tab === 'templates') return 'templates';
  if (tab !== 'pricing') return null;
  return section === 'series' || section === 'exports' ? section : 'fee-schedules';
}

/** Old `#pricing-panel-<section>` and `#templates` addresses (a fragment is never seen by a server). */
export function libraryViewForOldHash(hash: string): LibraryView | null {
  const word = hash.replace(/^#/, '');
  if (word === 'templates') return 'templates';
  if (word === 'pricing' || word === 'pricing-panel-pricing') return 'fee-schedules';
  if (word === 'pricing-panel-series') return 'series';
  if (word === 'pricing-panel-exports') return 'exports';
  return null;
}
