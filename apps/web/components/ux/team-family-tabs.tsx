'use client';
// The family row of a staff page (operator v3, OV3-03): the pages of one menu row as links under the page title,
// "Work pages" (Missions, Meetings, Inbox) and "Network pages" (Companies, Supply, Helpers). It is the same
// strip as the segment links of a group (SegmentLinks), with one more state: the tab of a page that holds the open
// page (Companies while Sources is open) is aria-current="true" and drawn lit, and the open page itself is "page".
// Each tab is a full page link, so the workspace always reads the address again. Presentation only.
import './sub-tabs.css';
import './team-family-tabs.css';
import { useEffect, useRef } from 'react';
import type { FamilyTab } from '../../lib/ux/team-map';

export function TeamFamilyTabs({
  label,
  tabs,
  className = '',
}: {
  label: string;
  tabs: readonly FamilyTab[];
  className?: string;
}) {
  const row = useRef<HTMLUListElement>(null);
  const lit = tabs.find((tab) => tab.current)?.id ?? '';
  // Below 30 rem the row scrolls sideways inside itself; the lit tab is brought into view when it is first known.
  useEffect(() => {
    const list = row.current;
    const tab = list?.querySelector<HTMLElement>('[aria-current]');
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const box = tab.getBoundingClientRect();
    const edge = list.getBoundingClientRect();
    if (box.left < edge.left || box.right > edge.right)
      list.scrollLeft += box.left - edge.left - (edge.width - box.width) / 2;
  }, [lit]);
  if (tabs.length < 2) return null;
  return (
    <nav
      className={`ux-desk-segments ux-team-family${className ? ' ' + className : ''}`}
      aria-label={label}
      lang="en"
    >
      <ul ref={row}>
        {tabs.map((tab) => (
          <li key={tab.id}>
            <a href={tab.plain ? undefined : tab.href} aria-current={tab.current}>
              {tab.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
