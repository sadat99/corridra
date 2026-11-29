'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { CorridraIcon } from '../corridra-icon';
import { actingForCookieString } from '../../lib/ux/acting-for-choice';
import { newRequestFor } from '../../lib/ux/customer-navigation';
import type { ActingForChoice } from '../../lib/acting-for-workspaces';
import {
  readActingFor,
  readServerActingFor,
  setActingFor,
  subscribeActingFor,
} from './acting-for-store';
import './acting-for.css';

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
 * Work show that business. It opens nothing by itself: Start a Request goes to the request page of the chosen
 * business, which checks the person's role again.
 */
export function ActingForMenu() {
  const { workspaces, chosenId } = useSyncExternalStore(
    subscribeActingFor,
    readActingFor,
    readServerActingFor,
  );
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  if (workspaces.length === 0) return null;
  const chosen = workspaces.find((w) => w.id === chosenId) ?? null;
  const shown = chosen ?? (workspaces.length === 1 ? workspaces[0]! : null);
  const pick = (id: string | null) => {
    document.cookie = actingForCookieString(id, window.location.protocol === 'https:');
    setActingFor({ workspaces, chosenId: id });
    if (menu.current) menu.current.open = false;
    router.refresh();
  };
  return (
    <details className="acting-for" lang="en" ref={menu}>
      <summary>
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
