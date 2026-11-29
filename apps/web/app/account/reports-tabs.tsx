import type { ReactNode } from 'react';
import { NotSortedByJourney } from '../../components/ux/journey-not-sorted';
import { SubTabs, type SubTab } from '../../components/ux/sub-tabs';
import './my-work-v18.css';

/**
 * The Reports page as three tabs on the shared sub-tabs (customer experience spec): Delivered, Saved Missions
 * and Shared With Me. The tab is kept in ?tab=. Every old address still lands: #customer-missions opens
 * Shared With Me (where the invitation lives), and #saved-commercial-missions and anything inside a panel open the tab that holds it. A tab
 * appears only when its content exists, and a single one is shown without a tab list. Nothing is removed from
 * any panel and no access is added. Members' Reports (ADR-087 U5) comes last and exists only while
 * CORRIDRA_MEMBER_ACCESS is on (decided on the server).
 */
/** A panel that carries no request, so a chosen journey cannot sort it (journey modes 3.7): whole, and it says so. */
const notSorted = (what: string, panel: ReactNode) => (
  <>
    <NotSortedByJourney what={what} />
    {panel}
  </>
);

/** Customer account v18: a list that carries no request cannot be sorted by the business Acting for, so it is whole and says so. */
const notSortedByBusiness = (what: string, panel: ReactNode) => (
  <>
    <p className="work18-quiet" lang="en">
      {what} are not sorted by business.
    </p>
    {panel}
  </>
);

export function ReportsTabs({
  delivered,
  saved,
  shared,
  members,
  journey = false,
  v18,
}: {
  delivered?: ReactNode;
  saved?: ReactNode;
  shared?: ReactNode;
  members?: ReactNode;
  /** A journey is chosen (journey modes): the lists no journey can sort say so. Off, every panel is as it was. */
  journey?: boolean;
  /**
   * Customer account v18 (canvas artboard 23): Delivered then Shared With Me, then the earlier Saved Missions and Members'
   * Reports, as a pill row. `deliveredCount` is left out where the page does not hold the whole list, so no count is guessed.
   * `business` is true while one business is chosen: the lists that carry no request say they are not sorted by it.
   */
  v18?: { deliveredCount?: string; business: boolean };
}) {
  if (v18) return <ReportsTabsV18 {...{ delivered, saved, shared, members, journey }} v18={v18} />;
  const tabs: SubTab[] = [];
  if (delivered)
    tabs.push({
      id: 'delivered',
      label: 'Delivered',
      panel: delivered,
    });
  if (saved)
    tabs.push({
      id: 'saved',
      label: 'Saved Missions',
      // These three lists carry no request, so a chosen journey cannot sort them (journey modes 3.7): each stays
      // whole and says so. The line draws nothing in Everything or while journey modes are off.
      panel: journey ? notSorted('Saved missions', saved) : saved,
      aliases: ['saved-commercial-missions'],
    });
  // "My shared missions" and the invitation links point at #customer-missions, so it opens Shared With Me.
  if (shared)
    tabs.push({
      id: 'shared',
      label: 'Shared With Me',
      panel: journey ? notSorted('Missions shared with you', shared) : shared,
      aliases: ['customer-missions'],
    });
  if (members)
    tabs.push({
      id: 'members',
      label: "Members' Reports",
      panel: journey ? notSorted('Members’ reports', members) : members,
    });
  if (tabs.length === 0) return null;
  if (tabs.length === 1) return <>{tabs[0]!.panel}</>;
  return <SubTabs tabs={tabs} label="Reports sections" className="ux-subtabs-segmented" />;
}

function ReportsTabsV18({
  delivered,
  saved,
  shared,
  members,
  journey,
  v18,
}: {
  delivered?: ReactNode;
  saved?: ReactNode;
  shared?: ReactNode;
  members?: ReactNode;
  journey: boolean;
  v18: { deliveredCount?: string; business: boolean };
}) {
  // The word first, then, where a count is known, the count: a count nobody read is never drawn.
  const unsorted = (what: string, panel: ReactNode) => {
    const byBusiness = v18.business ? notSortedByBusiness(what, panel) : panel;
    return journey ? notSorted(what, byBusiness) : byBusiness;
  };
  const tabs: SubTab[] = [];
  if (delivered)
    tabs.push({
      id: 'delivered',
      label: (
        <>
          Delivered
          {v18.deliveredCount === undefined ? null : (
            <>
              {' '}
              <span className="work18-count">{v18.deliveredCount}</span>
            </>
          )}
        </>
      ),
      panel: delivered,
    });
  if (shared)
    tabs.push({
      id: 'shared',
      label: 'Shared With Me',
      panel: unsorted('Missions shared with you', shared),
      aliases: ['customer-missions'],
    });
  if (saved)
    tabs.push({
      id: 'saved',
      label: 'Saved Missions',
      panel: unsorted('Saved missions', saved),
      aliases: ['saved-commercial-missions'],
    });
  if (members)
    tabs.push({
      id: 'members',
      label: "Members' Reports",
      panel: unsorted('Members’ reports', members),
    });
  if (tabs.length === 0) return null;
  if (tabs.length === 1) return <>{tabs[0]!.panel}</>;
  return (
    <SubTabs tabs={tabs} label="Reports sections" className="ux-subtabs-segmented work18-pills" />
  );
}
