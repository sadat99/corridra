'use client';
// The "More" tab of the Inbox. The layout budget shows at most five tabs, so when more queues are offered the
// first five keep their own tab and the rest sit here. Only the queue that is chosen is drawn, so a queue that is not
// chosen reads nothing. An address such as ?tab=links opens this tab (the tab row lists the ids as aliases) and the
// chooser starts on the queue the address names. Navigation only: each queue keeps its own role and fresh check.
import { useEffect, useState, type ReactNode } from 'react';
import type { SubTab } from '../../../components/ux/sub-tabs';
import { wsLane3En as words } from '../../../lib/i18n/ws/ws-lane3';

export type InboxMoreItem = { id: string; label: string; panel: ReactNode };

export function InboxMore({ items }: { items: readonly InboxMoreItem[] }) {
  const [chosen, setChosen] = useState(items[0]?.id ?? '');
  // The address names the queue: read once in the browser, so the first draw is the same on the server.
  useEffect(() => {
    const named = new URLSearchParams(window.location.search).get('tab');
    const item = items.find((candidate) => candidate.id === named);
    if (item) void Promise.resolve().then(() => setChosen(item.id));
  }, [items]);
  const current = items.find((item) => item.id === chosen) ?? items[0];
  function choose(id: string) {
    setChosen(id);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', id);
    window.history.replaceState(window.history.state, '', url);
  }
  return (
    <div className="inbox-more">
      {items.length > 1 ? (
        <div role="group" aria-label={words['l3.inbox.moreLabel']} className="inbox-more-choice">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              className="button button-secondary"
              aria-pressed={item.id === current?.id}
              onClick={() => choose(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      {current?.panel}
    </div>
  );
}

/** The More tab for the queues past the budget, or null when there are none. Their ids are its aliases. */
export function moreTab(queues: readonly (SubTab & { label: string })[]): SubTab | null {
  if (queues.length === 0) return null;
  return {
    id: 'more',
    label: words['l3.inbox.more'],
    aliases: queues.map((queue) => queue.id),
    panel: <InboxMore items={queues} />,
  };
}
