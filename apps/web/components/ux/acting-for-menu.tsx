'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { CorridraIcon } from '../corridra-icon';
import { actingForCookieString, pickDestination } from '../../lib/ux/acting-for-choice';
import { newRequestFor } from '../../lib/ux/customer-navigation';
import type { ActingForChoice } from '../../lib/acting-for-workspaces';
import {
  readActingFor,
  readServerActingFor,
  setActingFor,
  subscribeActingFor,
} from './acting-for-store';
import './acting-for.css';

/** The menu's address, so a page link such as "Change" on the request page can open it (acting-for-open.ts). */
export const actingForId = 'acting-for';

const roleWord = { owner: 'Owner', admin: 'Admin', member: 'Member' } as const;

/** Hands the header the businesses the server read for this page and the one it shows. Draws nothing. */
export function ActingForNote({
  workspaces,
  chosenId,
}: {
  workspaces: readonly ActingForChoice[];
  chosenId: string | null;
}) {
  useEffect(() => {
    setActingFor({ workspaces, chosenId });
    return () => setActingFor(null);
  }, [workspaces, chosenId]);
  return null;
}

/**
 * Acting for in the customer header (customer account v18, canvas artboard 1): the chosen business, or All Businesses
 * when the person has several and chose none. The choice is one display cookie; the page is read again so Home and My
 * Work show that business. On a request page, whose business is its address, a pick opens the request page of the
 * chosen business (pickDestination), and a `?business=` word is dropped so the pick is visible. It opens nothing by
 * itself: Start a Request goes to the request page of the chosen business, which checks the person's role again.
 */
export function ActingForMenu() {
  const { workspaces, chosenId } = useSyncExternalStore(
    subscribeActingFor,
    readActingFor,
    readServerActingFor,
  );
  if (workspaces.length === 0) return null;
  return <ActingForChoices workspaces={workspaces} chosenId={chosenId} />;
}

// The router is read only here, where the menu is drawn, so a header with no businesses never needs it.
function ActingForChoices({
  workspaces,
  chosenId,
}: {
  workspaces: readonly ActingForChoice[];
  chosenId: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const chosen = workspaces.find((w) => w.id === chosenId) ?? null;
  const shown = chosen ?? (workspaces.length === 1 ? workspaces[0]! : null);
  const pick = (id: string | null) => {
    document.cookie = actingForCookieString(id, window.location.protocol === 'https:');
    setActingFor({ workspaces, chosenId: id });
    if (menu.current) menu.current.open = false;
    const to = pickDestination({
      pathname,
      search: window.location.search,
      hash: window.location.hash,
      id,
      leave: newRequestFor(workspaces),
    });
    if (to) router.replace(to, { scroll: false });
    router.refresh();
  };
  return (
    <details
      id={actingForId}
      className="acting-for"
      lang="en"
      ref={menu}
      onKeyDown={(event) => {
        // Esc closes the open menu and puts focus back on its button, wherever focus was inside it.
        if (event.key !== 'Escape' || !menu.current?.open) return;
        event.stopPropagation();
        menu.current.open = false;
        menu.current.querySelector('summary')?.focus();
      }}
    >
      <summary aria-haspopup="true">
        <span className="acting-for-label">Acting for</span>
        <strong className="acting-for-name">{shown ? shown.name : 'All Businesses'}</strong>
        <CorridraIcon name="chevron" className="acting-for-chevron" />
      </summary>
      <div className="acting-for-panel">
        <ul>
          {workspaces.length > 1 ? (
            <li>
              <button type="button" aria-pressed={!chosen} onClick={() => pick(null)}>
                <span>All Businesses</span>
              </button>
            </li>
          ) : null}
          {workspaces.map((w) => (
            <li key={w.id}>
              <button type="button" aria-pressed={w.id === shown?.id} onClick={() => pick(w.id)}>
                <span>{w.name}</span>
                <span className="acting-for-role">{roleWord[w.role]}</span>
              </button>
            </li>
          ))}
        </ul>
        <Link
          prefetch={false}
          className="acting-for-go"
          href={shown ? `/account/request/${shown.id}` : newRequestFor(workspaces)}
        >
          Start a Request
        </Link>
        <Link prefetch={false} className="text-link" href="/account/businesses">
          My Businesses
        </Link>
      </div>
    </details>
  );
}

/**
 * "Show All Businesses" (customer account v18): clears the Acting for choice for every page and reads this one again
 * without its `?business=` word. It is a button because it writes the choice; it looks like the text link beside it.
 */
export function ShowAllBusinesses() {
  const router = useRouter();
  const showAll = () => {
    document.cookie = actingForCookieString(null, window.location.protocol === 'https:');
    const state = readActingFor();
    setActingFor({ workspaces: state.workspaces, chosenId: null });
    const url = new URL(window.location.href);
    url.searchParams.delete('business');
    router.replace(url.pathname + url.search + url.hash, { scroll: false });
    router.refresh();
  };
  return (
    <button type="button" className="text-link acting-for-all" onClick={showAll}>
      Show All Businesses
    </button>
  );
}

/**
 * The quiet line under a list that shows one business: "Showing <business>. Show All Businesses". The page never
 * hides work without saying so.
 */
export function BusinessNote({ name }: { name: string }) {
  return (
    <p className="acting-for-note" lang="en">
      Showing <b dir="auto">{name}</b>. <ShowAllBusinesses />
    </p>
  );
}
