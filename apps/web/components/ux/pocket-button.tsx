'use client';
// Pocket (phone), UI/UX.v3 "Pocket (phone)": ONE round "+" button in the end corner of signed-in customer pages (owner,
// 14 November 2026: "i asked for one +, u got me two buttons ... why cant u put just + with all these option, including
// New Request in blue"). A tap, Enter or Space opens one compact list above it; the plus turns into a close mark while
// it is open. Press, slide up and release on a row of the list chooses it too, but nothing needs the gesture.
//
// The list, in this order: the Next Move first and in the primary cobalt (lib/ux/next-move.ts: Review N Quotes, Finish
// Your Draft or New Request), then Get Help (the whole existing help content, customerHelpGroups, the same rows the header
// Help menu draws), Search, Meetings, Shortcuts, Continue Your Saved Request (only when a saved request exists and it is not already the Next Move) and
// New Request (only when it is not already the Next Move), so no row is ever drawn twice. The first row is the one
// nearest the thumb, and the first in reading and Tab order.
//
// It reads nothing of its own: the signals come from the sidebar's work list through the shell, streamed, so the list
// is drawn at once with New Request first and its words upgrade when the signals arrive. Every destination is an
// existing page that still checks on the server. Drawn on phones only (the stylesheet), never on a form step
// (lib/ux/pocket-pages.ts). Nothing here commits money, a permission or personal data, and no gesture is the only way in.
import './pocket-button.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { CorridraIcon } from '../corridra-icon';
import { useScrollHide } from '../corner-dock';
import { pocketHiddenOn } from '../../lib/ux/pocket-pages';
import { newRequestHref } from '../../lib/ux/customer-navigation';
import { nextMove, type PocketSignals } from '../../lib/ux/next-move';
import { Entry, useCustomerHelpGroups, useListen } from './utility-menus';

/** How far the press must travel upward before it counts as a slide and not a tap, in CSS px. */
const slideThreshold = 14;
/** Slack above and below a row while sliding, so a thumb between two rows still chooses the nearer one. */
const hitSlack = 6;
/** The Shortcuts panel: the three places the Move page used to offer as tiles. */
const shortcuts = [
  { label: 'Check a Request Receipt', href: '/plan#receipt-check' },
  { label: 'Open a Shared Mission', href: '/account?view=results&tab=shared' },
  { label: 'See All Requests', href: '/account?view=work' },
] as const;
const openSearchEvent = 'corridra:open-customer-search';

type Row = {
  key: string;
  label: string;
  icon: string;
  href?: string;
  /** For a row that is an action, not a page. */
  run?: () => void;
  /** The Next Move: first, and drawn in the primary cobalt. */
  primary?: boolean;
  /** A small count after the words, only above zero; read aloud as "N waiting". */
  badge?: string | null;
};

/** True when the document is scrolled to its end, where the button gives way so the last row is never covered. */
function useAtEnd(enabled: boolean) {
  const [atEnd, setAtEnd] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const check = () => {
      const root = document.documentElement;
      const scrollable = root.scrollHeight - window.innerHeight > 80;
      setAtEnd(scrollable && window.innerHeight + window.scrollY >= root.scrollHeight - 8);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [enabled]);
  return atEnd;
}

export function PocketButton({
  signals,
  whatsappHref,
}: {
  /** The shell's streamed read of the sidebar's work list. Resolves to null when it could not be read. */
  signals?: Promise<PocketSignals | null>;
  whatsappHref?: string;
}) {
  const pathname = usePathname() ?? '';
  return pocketHiddenOn(pathname) ? null : (
    <PocketView signals={signals} whatsappHref={whatsappHref} />
  );
}

function PocketView({
  signals,
  whatsappHref,
}: {
  signals?: Promise<PocketSignals | null>;
  whatsappHref?: string;
}) {
  const [read, setRead] = useState<PocketSignals | null>(null);
  useEffect(() => {
    let live = true;
    signals?.then(
      (value) => {
        if (live) setRead(value);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [signals]);
  const move = nextMove(read);

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'list' | 'help' | 'shortcuts'>('list');
  const [hot, setHot] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const help = useRef<HTMLDivElement>(null);
  const press = useRef<{ y: number; slid: boolean; hot: number } | null>(null);
  const suppressUntil = useRef(0);
  const focusFirst = useRef(false);
  const listId = `pocket-list-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const scrolledAway = useScrollHide(true);
  const atEnd = useAtEnd(true);
  const helpGroups = useCustomerHelpGroups(whatsappHref);
  const listen = useListen();

  // The Next Move is the first row. Continue Your Saved Request and New Request are listed only when the Next Move is not already
  // that same thing, so neither is ever drawn twice.
  const rows: Row[] = [
    {
      key: 'move',
      label: move.label,
      icon: move.icon,
      href: move.href,
      primary: true,
      badge: move.badge,
    },
    { key: 'help', label: 'Get Help', icon: 'help', run: () => setView('help') },
    {
      key: 'search',
      label: 'Search',
      icon: 'search',
      run: () => window.dispatchEvent(new Event(openSearchEvent)),
    },
    { key: 'meetings', label: 'Meetings', icon: 'calendar', href: '/account/meetings' },
    { key: 'shortcuts', label: 'Shortcuts', icon: 'list', run: () => setView('shortcuts') },
    ...(read?.drafts.href && move.key !== 'draft'
      ? [
          {
            key: 'draft',
            label: 'Continue Your Saved Request',
            icon: 'document',
            href: read.drafts.href,
          },
        ]
      : []),
    ...(move.key !== 'new'
      ? [
          {
            key: 'new',
            label: 'New Request',
            icon: 'draft',
            href: newRequestHref(read?.hasWorkspace ?? false),
          },
        ]
      : []),
  ];

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setView('list');
    setHot(-1);
    if (returnFocus) plus.current?.focus();
  }, []);

  // While a slide is in progress no text is selected and no long press menu opens.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const guard = (event: Event) => {
      if (press.current) event.preventDefault();
    };
    el.addEventListener('selectstart', guard);
    return () => el.removeEventListener('selectstart', guard);
  }, []);

  // Escape closes the list and puts focus back on the plus, wherever focus is.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close(true);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, close]);

  // Opened with the keyboard: focus goes to the first row. The help panel takes focus when it opens.
  useEffect(() => {
    if (!open) return;
    if (view === 'help' || view === 'shortcuts') {
      help.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    } else if (focusFirst.current) {
      focusFirst.current = false;
      list.current?.querySelector<HTMLElement>('[data-pocket-row]')?.focus();
    }
  }, [open, view]);

  const rowAt = useCallback((y: number) => {
    const items = Array.from(
      list.current?.querySelectorAll<HTMLElement>('[data-pocket-row]') ?? [],
    );
    let found = -1;
    items.forEach((item, index) => {
      const box = item.getBoundingClientRect();
      if (y >= box.top - hitSlack && y <= box.bottom + hitSlack) found = index;
    });
    return found;
  }, []);

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    press.current = { y: event.clientY, slid: false, hot: -1 };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A browser that cannot capture still gets the tap and the keyboard.
    }
  }
  function onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = press.current;
    if (!current) return;
    if (!current.slid && current.y - event.clientY > slideThreshold) {
      current.slid = true;
      setView('list');
      setOpen(true);
    }
    if (current.slid) {
      current.hot = rowAt(event.clientY);
      setHot(current.hot);
    }
  }
  function onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = press.current;
    press.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Already released.
    }
    if (!current?.slid) return;
    // A slide never also toggles the plus: the click that follows the release is cancelled.
    suppressUntil.current = performance.now() + 400;
    const chosen = list.current?.querySelectorAll<HTMLElement>('[data-pocket-row]')[current.hot];
    setHot(-1);
    if (chosen) chosen.click();
    else close(false);
  }
  function onPointerCancel() {
    press.current = null;
    close(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Tab' || !open) return;
    // Tabbing off either end of the group (the plus, the last row) leaves it, so the list goes too. The browser gives
    // the blur no target when focus leaves the page itself, so the end is decided here.
    const stops = Array.from(
      root.current?.querySelectorAll<HTMLElement>(
        'button:not([tabindex="-1"]), a[href]:not([tabindex="-1"]), [role="menuitem"]:not([tabindex="-1"]), [role="menuitemcheckbox"], [role="menuitemradio"]',
      ) ?? [],
    ).filter((item) => item.offsetParent !== null);
    const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
    if (edge && document.activeElement === edge) close(false);
  }

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    // Tabbing out of the plus, the list and the help panel closes the list. A press with no focus target (Safari does
    // not focus a tapped link) is the scrim's to handle, so the list is never torn down under a tap.
    const next = event.relatedTarget as Node | null;
    if (open && next && !event.currentTarget.contains(next)) close(false);
  }

  const hidden = (scrolledAway || atEnd) && !open;
  const rowBody = (row: Row) => (
    <>
      <CorridraIcon name={row.icon} />
      <span className="ux-pocket-label">{row.label}</span>
      {row.badge ? (
        <span className="ux-pocket-badge" aria-hidden="true">
          {row.badge}
        </span>
      ) : null}
      {row.badge ? <span className="sr-only">, {row.badge} waiting</span> : null}
    </>
  );
  return (
    <div
      ref={root}
      className="ux-pocket"
      data-hidden={hidden ? 'true' : undefined}
      data-open={open ? 'true' : undefined}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
    >
      {open ? (
        <div className="ux-pocket-scrim" aria-hidden="true" onClick={() => close(true)} />
      ) : null}
      <button
        ref={plus}
        type="button"
        className="ux-pocket-plus"
        aria-label={open ? 'Close Quick Menu' : 'Open Quick Menu'}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        draggable={false}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => {
          if (performance.now() < suppressUntil.current) {
            event.preventDefault();
            return;
          }
          if (open) close(true);
          else {
            // Enter and Space arrive as a click with no pointer: focus then goes into the list.
            focusFirst.current = event.detail === 0;
            setView('list');
            setOpen(true);
          }
        }}
      >
        <CorridraIcon name={open ? 'close' : 'plus'} />
        {/* UI/UX.v4 "Quick": the visible word. The accessible name stays "Open Quick Menu" / "Close Quick Menu". */}
        <span className="ux-pocket-word" aria-hidden="true">
          Quick
        </span>
      </button>
      {open ? (
        view === 'list' ? (
          <div className="ux-pocket-panel" id={listId} role="group" aria-label="Quick Menu">
            <p className="ux-pocket-why">{move.reason}</p>
            <ul ref={list} className="ux-pocket-list">
              {rows.map((row, index) => (
                <li key={row.key}>
                  {row.href ? (
                    <Link
                      prefetch={false}
                      href={row.href}
                      className="ux-pocket-row"
                      data-pocket-row={row.key}
                      data-primary={row.primary ? 'true' : undefined}
                      data-hot={hot === index ? 'true' : undefined}
                      onClick={() => close(false)}
                    >
                      {rowBody(row)}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="ux-pocket-row"
                      data-pocket-row={row.key}
                      data-hot={hot === index ? 'true' : undefined}
                      onClick={row.run}
                    >
                      {rowBody(row)}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div
            className="ux-pocket-panel ux-pocket-help"
            id={listId}
            ref={help}
            role="menu"
            aria-label={view === 'shortcuts' ? 'Shortcuts' : 'Get Help'}
            onClick={(event) => {
              const target = event.target as HTMLElement;
              if (target.closest('a[href], [data-menu-close]')) close(false);
            }}
            onKeyDown={(event) => {
              const items = Array.from(
                help.current?.querySelectorAll<HTMLElement>(
                  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]',
                ) ?? [],
              ).filter((item) => item.offsetParent !== null);
              const at = items.indexOf(document.activeElement as HTMLElement);
              const go = (to: number) => {
                event.preventDefault();
                items[(to + items.length) % items.length]?.focus();
              };
              if (event.key === 'ArrowDown') go(at + 1);
              else if (event.key === 'ArrowUp') go(at - 1);
              else if (event.key === 'Home') go(0);
              else if (event.key === 'End') go(items.length - 1);
            }}
          >
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="ux-menu-row ux-pocket-back"
              onClick={() => {
                setView('list');
                requestAnimationFrame(() =>
                  list.current?.querySelector<HTMLElement>(`[data-pocket-row="${view}"]`)?.focus(),
                );
              }}
            >
              Back
            </button>
            {view === 'shortcuts'
              ? shortcuts.map((item) => (
                  <Link
                    key={item.href}
                    prefetch={false}
                    href={item.href}
                    role="menuitem"
                    tabIndex={-1}
                    className="ux-menu-row"
                  >
                    {item.label}
                  </Link>
                ))
              : null}
            {(view === 'help' ? helpGroups : []).map((group) => (
              <div
                key={group.label}
                role="group"
                aria-label={group.label}
                className="ux-menu-group"
              >
                <p className="ux-menu-heading" aria-hidden="true">
                  {group.label}
                </p>
                {group.items.map((entry) => (
                  <Entry key={entry.label} entry={entry} listen={listen} />
                ))}
              </div>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
