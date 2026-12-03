'use client';
import { useRouter } from 'next/navigation';
import { SegmentedFilter, type SegmentOption } from '../../components/ux/segmented-filter';
import type { WorkFilter, WorkStatusFilter } from '../../lib/work-items/view';
import { rememberJourneyMode, useJourneyMode } from '../../components/ux/journey-mode-context';

/**
 * The filter of the Requests tab. A choice applies at once: the address changes to ?work= (every other word in
 * the address, such as the chosen tab, is kept) and the page reads the new list. No Show button.
 */
export function WorkFilterBar({
  filter,
  options,
  label = 'Show',
}: {
  filter: WorkFilter;
  options: SegmentOption<WorkFilter>[];
  /** The group's name for assistive technology. */
  label?: string;
}) {
  const router = useRouter();
  // Journey modes: a chip is the same choice as the sidebar's Journey, so it is written to the same cookie.
  const modes = useJourneyMode() !== null;
  return (
    <SegmentedFilter
      label={label}
      value={filter}
      options={options}
      onChange={(next) => {
        if (modes) rememberJourneyMode(next === 'other' ? 'all' : next);
        const url = new URL(window.location.href);
        url.searchParams.set('view', 'work');
        if (next === 'all') url.searchParams.delete('work');
        else url.searchParams.set('work', next);
        router.replace(url.pathname + url.search + url.hash, { scroll: false });
      }}
    />
  );
}

/**
 * My Work's status control on customer account v18 (canvas, 3 Dec 2026): All, Needs You, Active and Closed as one radio group
 * named "Filter requests". A choice applies at once: the address changes to ?status= (every other word in it, such as the
 * type chosen under ?work=, is kept) and the page reads the list again.
 */
export function WorkStatusBar({
  status,
  options,
}: {
  status: WorkStatusFilter;
  options: SegmentOption<WorkStatusFilter>[];
}) {
  const router = useRouter();
  return (
    <SegmentedFilter
      label="Filter requests"
      value={status}
      options={options}
      onChange={(next) => {
        const url = new URL(window.location.href);
        url.searchParams.set('view', 'work');
        if (next === 'all') url.searchParams.delete('status');
        else url.searchParams.set('status', next);
        router.replace(url.pathname + url.search + url.hash, { scroll: false });
      }}
    />
  );
}
