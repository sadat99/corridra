'use client';
import { useEffect } from 'react';

const homes: Record<string, string> = {
  'my-work': 'work',
  'customer-workspaces': 'work',
  'customer-requests': 'work',
  results: 'results',
  'customer-missions': 'results',
  'saved-commercial-missions': 'results',
  more: 'more',
};

/**
 * Older links point at a section of one long page. Send them to the tab that now holds it.
 *
 * Customer account v18: Requests no longer holds the workspaces (they live on My Businesses), so an old link to them, by
 * `#customer-workspaces`, a `#workspace-` anchor or `?tab=workspaces`, goes there. `#customer-requests` still lands on
 * the saved requests of the Requests tab.
 */
export function AccountHashRedirect({ view, v18 = false }: { view: string; v18?: boolean }) {
  useEffect(() => {
    const word = window.location.hash.slice(1);
    if (
      v18 &&
      view === 'work' &&
      (word === 'customer-workspaces' ||
        word.startsWith('workspace-') ||
        new URLSearchParams(window.location.search).get('tab') === 'workspaces')
    ) {
      window.location.replace('/account/businesses' + window.location.hash);
      return;
    }
    const target = homes[word];
    if (target && target !== view)
      window.location.replace('/account?view=' + target + window.location.hash);
  }, [view, v18]);
  return null;
}
