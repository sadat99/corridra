import { Suspense } from 'react';
import { ActingForNote } from './acting-for-menu';

/**
 * Acting for (customer account v18): the businesses the person can start requests for, read by the same list the
 * account has always used, and the one the page shows (its cookie). The header draws the menu (customer-header.tsx).
 * It never throws: with nothing to read, or with the workspaces module off, no menu is drawn. Choosing grants nothing;
 * the request page and its API repeat the identity and role checks.
 */
async function ActingForList() {
  // Loaded here, as the closed-account gate loads its reads, so the frame itself carries no server-only import.
  let view;
  try {
    const { actingForView } = await import('../../lib/ux/acting-for-server');
    view = await actingForView();
  } catch {
    return null;
  }
  return view.workspaces.length === 0 ? null : (
    <ActingForNote workspaces={view.workspaces} chosenId={view.chosen?.id ?? null} />
  );
}

export function ActingFor() {
  return (
    <Suspense fallback={null}>
      <ActingForList />
    </Suspense>
  );
}
