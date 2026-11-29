'use client';
// The frame both programme pages share (S07): the way back to Delegations, the title slot and one tab row. The server
// draws the page title before the programme is read in the browser, so the title says "Programme" until the body
// publishes the name it read (the same slot pattern as the mission page title). Five tabs at most (layout budget).
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { SubTabs } from '../../../components/ux/sub-tabs';
import { wsLane3En as words } from '../../../lib/i18n/ws/ws-lane3';
import { SupplyCrumbs } from '../supply/supply-ui';
import { delegationsHref } from './delegations-read';
import './delegations.css';

let current = '';
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
function publish(next: string) {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}

/** The page title: the programme's name once read, "Programme" until then. */
export function ProgrammeTitle() {
  const name = useSyncExternalStore(
    subscribe,
    () => current,
    () => '',
  );
  return <>{name || words['l3.del.programme']}</>;
}

/** The way back: Delegations, then the programme in view (not a link). */
export function ProgrammeCrumbs({ tenant }: { tenant: string }) {
  const name = useSyncExternalStore(
    subscribe,
    () => current,
    () => '',
  );
  return (
    <div className="del-crumbs">
      <SupplyCrumbs
        trail={[
          { label: words['l3.del.crumbs'], href: delegationsHref(tenant) },
          { label: name || words['l3.del.programme'] },
        ]}
      />
    </div>
  );
}

export type ProgrammeTabId = 'overview' | 'people' | 'schedule' | 'delivery' | 'history';

/** The body of one programme page, once read: publishes its name and draws the five tabs. */
export function ProgrammeTabs({
  name,
  panels,
}: {
  name: string;
  panels: Record<ProgrammeTabId, ReactNode>;
}) {
  useEffect(() => {
    publish(name);
    const before = document.title;
    document.title = `${name} | Corridra`;
    return () => {
      publish('');
      document.title = before;
    };
  }, [name]);
  const tabs: { id: ProgrammeTabId; label: string }[] = [
    { id: 'overview', label: words['l3.del.tab.overview'] },
    { id: 'people', label: words['l3.del.tab.people'] },
    { id: 'schedule', label: words['l3.del.tab.schedule'] },
    { id: 'delivery', label: words['l3.del.tab.delivery'] },
    { id: 'history', label: words['l3.del.tab.history'] },
  ];
  return (
    <SubTabs
      className="del-programme-tabs"
      label={words['l3.del.tabs']}
      tabs={tabs.map((tab) => ({ ...tab, panel: panels[tab.id] }))}
    />
  );
}

/** A labelled fact: the label above, the value under it. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
