'use client';
// The Today view pills (operator v3, OV3-09): links, not radios. Each pill is a real link to this page with
// `?view=` named, so a reload, a copied address and "open in a new tab" all keep the view. A plain click switches
// the view without a page load and adds a history entry (Back returns to the view before); a modified or middle
// click is left to the browser. It reuses the segment links markup and classes of the team shell
// (components/ux/sub-tabs.tsx, not edited here) and draws nothing the caller did not name. Navigation only: a
// view grants nothing, each view still checks the role on the server.
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { TodayView } from '@corridra/auth/team-today-items';
import '../../components/ux/sub-tabs.css';
import './today-views.css';

export const VIEW_PARAM = 'view';

/** The address of one view: this page, `?view=` named, every other word in the address and the # part kept. */
export function todayViewHref(
  location: { pathname: string; search: string; hash: string },
  view: TodayView,
) {
  const params = new URLSearchParams(location.search);
  params.set(VIEW_PARAM, view);
  return `${location.pathname}?${params.toString()}${location.hash}`;
}

/** True for a click the page may take over: the primary button with no modifier key. */
export function isPlainClick(event: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function TodayViewLinks({
  label,
  views,
  current,
  onSelect,
}: {
  /** The accessible name of the row ("Today views"). */
  label: string;
  views: readonly { view: TodayView; label: string }[];
  current: TodayView;
  /** Called after a plain click, once the address has the view. Never called for a modified click. */
  onSelect: (view: TodayView) => void;
}) {
  const row = useRef<HTMLUListElement>(null);
  // Before the browser is read each pill still names its view; the rest of the address is added once it is known.
  const [place, setPlace] = useState<{ pathname: string; search: string; hash: string } | null>(
    null,
  );
  useEffect(() => {
    const read = () =>
      setPlace({
        pathname: window.location.pathname,
        search: window.location.search,
        hash: window.location.hash,
      });
    read();
    window.addEventListener('popstate', read);
    window.addEventListener('hashchange', read);
    return () => {
      window.removeEventListener('popstate', read);
      window.removeEventListener('hashchange', read);
    };
  }, [current]);
  // The view in use is brought into a row that scrolls sideways when this changes, and at no other redraw.
  useEffect(() => {
    const list = row.current;
    const item = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !item || list.scrollWidth <= list.clientWidth) return;
    const box = item.getBoundingClientRect();
    const rowBox = list.getBoundingClientRect();
    if (box.left < rowBox.left || box.right > rowBox.right)
      list.scrollLeft += box.left - rowBox.left - (rowBox.width - box.width) / 2;
  }, [current]);
  const press = (event: MouseEvent<HTMLAnchorElement>, view: TodayView) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    if (view === current) return;
    onSelect(view);
  };
  return (
    <nav className="ux-desk-segments ux-today-views-nav" aria-label={label} lang="en">
      <ul ref={row}>
        {views.map((item) => (
          <li key={item.view}>
            <a
              href={place ? todayViewHref(place, item.view) : `?${VIEW_PARAM}=${item.view}`}
              aria-current={item.view === current ? 'page' : undefined}
              onClick={(event) => press(event, item.view)}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
