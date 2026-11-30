'use client';
// Operator v3 (OV3-12, OV3-13): the Missions toolbar. One row of Show pills that filter in one tap, then Type, Stage
// and Route. Owner, Whose missions and Not updated since are no longer drawn; an old address that still carries one
// of them (or show=stale) is applied as before and named in one quiet line with a way to clear it, so nothing
// filters silently. Every pill maps to the server parameters the list already sends; the server is not changed.
import { missionCatalogue } from '@corridra/domain/commercial-missions';
import { missionStatus } from '@corridra/domain/missions';
import { PhoneFold } from '../../components/phone-fold';
import { SegmentedFilter } from '../../components/ux/segmented-filter';
import { w } from '../../lib/i18n/ws/ws-lane2';
import { stageLabel } from './[section]/[missionId]/mission-labels';
import './missions-filters.css';

export type MissionFilters = {
  /** The server's `filter`: open, all, overdue or stale. */
  filter: string;
  scope: '' | 'mine' | 'unassigned';
  since: string;
  route: string;
  job: string;
  owner: string;
  stage: string;
};

export type ShowPill = 'mine' | 'all' | 'unassigned' | 'overdue' | 'closed';
export type RouteChoice = { id: string; label: string };

/** The pills, in the order the owner chose. The words are English literals (the language freeze adds no key). */
const pills: { value: ShowPill; label: string }[] = [
  { value: 'mine', label: 'My missions' },
  { value: 'all', label: 'All' },
  { value: 'unassigned', label: 'Unassigned' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'closed', label: 'Closed' },
];

/** The stages that are not in the open list: choosing one of them needs every mission as the base. */
const finishedStages = ['CLOSED', 'CANCELLED'];

/** Which pill a set of filters is exactly, or none when the address asks for something no pill says. */
export function pillFor(f: MissionFilters): ShowPill | null {
  if (f.filter === 'all' && f.stage === 'CLOSED' && !f.scope) return 'closed';
  if (finishedStages.includes(f.stage)) return null;
  if (f.filter === 'overdue' && !f.scope) return 'overdue';
  if (f.filter !== 'open') return null;
  return f.scope === 'mine' ? 'mine' : f.scope === 'unassigned' ? 'unassigned' : 'all';
}

/** What one tap on a pill changes. Closed is completed missions only (show=all with stage CLOSED, no server change). */
export function pillPatch(pill: ShowPill, current: MissionFilters): Partial<MissionFilters> {
  // A finished stage left over from an earlier choice would empty an open or overdue list, so it is cleared.
  const stage = finishedStages.includes(current.stage) ? '' : current.stage;
  switch (pill) {
    case 'mine':
      return { filter: 'open', scope: 'mine', stage };
    case 'unassigned':
      return { filter: 'open', scope: 'unassigned', stage };
    case 'overdue':
      return { filter: 'overdue', scope: '', stage };
    case 'closed':
      return { filter: 'all', scope: '', stage: 'CLOSED' };
    default:
      return { filter: 'open', scope: '', stage };
  }
}

/** Choosing Closed or Cancelled in the Stage select makes every mission the base, so Cancelled stays reachable. */
export function stagePatch(stage: string, current: MissionFilters): Partial<MissionFilters> {
  if (finishedStages.includes(stage)) return { stage, filter: 'all' };
  // Leaving a finished stage returns a list that was only widened for it to the open missions.
  if (finishedStages.includes(current.stage) && current.filter === 'all')
    return { stage, filter: 'open' };
  return { stage };
}

/** The filters in force that no control on the page shows, in words. Empty when the controls say everything. */
export function alsoFilteredBy(
  f: MissionFilters,
  owners: { user_id: string; name: string }[],
): string[] {
  const items: string[] = [];
  if (f.owner) {
    const name = owners.find((o) => o.user_id === f.owner)?.name;
    items.push(name ? `Owner ${name}` : 'One owner');
  }
  if (f.since) items.push(`${w('ws2.missions.since')} ${f.since}`);
  if (f.filter === 'stale') items.push('No update in 7+ days.');
  else if (pillFor(f) === null) {
    if (f.scope) items.push(f.scope === 'mine' ? 'My missions' : 'Unassigned');
    if (f.filter === 'all' && !finishedStages.includes(f.stage))
      items.push('Closed and cancelled missions included');
  }
  return items;
}

/** What `Clear Filter` puts back: every filter the line names, and nothing a control shows. */
export function clearAlsoFiltered(f: MissionFilters): Partial<MissionFilters> {
  const patch: Partial<MissionFilters> = { owner: '', since: '' };
  if (f.filter === 'stale') patch.filter = 'open';
  else if (pillFor(f) === null) {
    patch.scope = '';
    if (f.filter === 'all' && !finishedStages.includes(f.stage)) patch.filter = 'open';
  }
  return patch;
}

const selects = [
  { key: 'job', label: 'Type', all: 'All types' },
  { key: 'stage', label: 'Stage', all: 'All stages' },
  { key: 'route', label: 'Route', all: 'All routes' },
] as const;

export function MissionsToolbar({
  filters,
  routes,
  busy,
  refreshLabel,
  onChange,
  onRefresh,
}: {
  filters: MissionFilters;
  routes: RouteChoice[];
  busy: boolean;
  refreshLabel: string;
  onChange: (patch: Partial<MissionFilters>) => void;
  onRefresh: () => void;
}) {
  const chosen = selects.filter((s) => filters[s.key]).length;
  const options: Record<(typeof selects)[number]['key'], RouteChoice[]> = {
    job: missionCatalogue.map((t) => ({ id: t.key, label: t.label })),
    stage: missionStatus.options.map((s) => ({ id: s, label: stageLabel(s) })),
    route: routes,
  };
  return (
    <div className="missions-toolbar" aria-busy={busy || undefined}>
      <SegmentedFilter<ShowPill | ''>
        label="Show"
        value={pillFor(filters) ?? ''}
        options={pills}
        onChange={(value) => {
          if (!busy && value) onChange(pillPatch(value, filters));
        }}
      />
      <PhoneFold
        summary={`Type, Stage and Route${chosen ? ` (${chosen} chosen)` : ''}`}
        className="missions-selects"
      >
        <div className="missions-selects-row">
          {selects.map((s) => (
            <label className="field" key={s.key}>
              {s.label}
              <select
                disabled={busy}
                value={filters[s.key]}
                onChange={(e) =>
                  onChange(
                    s.key === 'stage'
                      ? stagePatch(e.target.value, filters)
                      : { [s.key]: e.target.value },
                  )
                }
              >
                <option value="">{s.all}</option>
                {options[s.key].map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </PhoneFold>
      <button
        className="text-link missions-refresh"
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={onRefresh}
      >
        {refreshLabel}
      </button>
    </div>
  );
}

/** The one quiet line that names a filter from an old address, with a way to clear it. */
export function AlsoFiltered({
  items,
  busy,
  onClear,
}: {
  items: string[];
  busy: boolean;
  onClear: () => void;
}) {
  if (!items.length) return null;
  return (
    <p className="missions-also guide-hint" data-also-filtered>
      <span>Also filtered by: {items.join(' · ')}</span>{' '}
      <button className="text-link" type="button" disabled={busy} onClick={onClear}>
        Clear Filter
      </button>
    </p>
  );
}
