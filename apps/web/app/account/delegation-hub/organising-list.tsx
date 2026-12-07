'use client';
// The Organising list (owner prototype, 6 Dec 2026), built like the Taking part list: the programmes grouped as Needs you,
// On track and Finished, each group showing its top two with See All in its header. A programme is grouped only from its
// own reads, which arrive in the browser three at a time; until they arrive, or if they fail, it sits under a neutral
// Checking group that claims nothing, and moves when they arrive. Every line comes from `organisingStanding()`; there
// is no money and no participant detail on a card. The workspace filter and the Archived filter live in the address.
import Link from 'next/link';
import { useId, useMemo, useState } from 'react';
import { v18OrganisingWords as words } from '../../../lib/ux/account-v18-words';
import type { DelegationRow } from './delegation-rows';
import { libraryEntryHref } from './library/library-views';
import {
  nextHref,
  organisingStanding,
  summaryOf,
  type OrganisingGroup,
  type OrganisingReads,
  type OrganisingStanding,
} from './organising-model';
import { useOrganisingReads, type ReadItem } from './organising-reads';
import { groupShown } from './taking-part-list';
import '../../../components/mr/stage-bar-row.css';
import './delegation-hub.css';
import './taking-part-list.css';
import './organising-list.css';
import './organising-style.css';

export type OrganisingProps = {
  /** The person's workspaces, for the filter. */
  workspaces: readonly { id: string; name: string }[];
  /** The workspace the address named (`?workspace=`), if any. */
  workspace?: string;
  /** The address named `?archived=1`. */
  archived: boolean;
  /** The programmes' people read is on, so a card can be checked. Off, every card stays unchecked. */
  participantsOn: boolean;
  projectionsOn: boolean;
  pagesOn: boolean;
  /** The Library is on for this person (its switch, programmes and templates), so the list offers the Library card. */
  libraryOn?: boolean;
  /** The organising room is on, so a next step about applications opens the applications view of the room. */
  roomV2?: boolean;
};

type Entry = { row: DelegationRow; state: OrganisingStanding; failed: boolean };

/**
 * The six stages, labelled: the Programme Room's stage bar (its classes and stylesheet). Names and states sit under the
 * segments from 48rem; below that the stage line says where the programme is. A compact bar is the segments alone.
 */
function Bar({
  state,
  title,
  compact = false,
}: {
  state: OrganisingStanding;
  title: string;
  compact?: boolean;
}) {
  if (state.dots.length === 0) return null;
  return (
    <div
      className="mr-stage-wrap deleg18-bar deleg18-stages"
      data-variant="row"
      data-compact={compact ? 'true' : 'false'}
    >
      {/* A group of six plain stages, not six list items: the programme cards are the list here, and each stage says its own state. */}
      <ol className="mr-stage" role="group" aria-label={words.stagesLabelFor(title)}>
        {state.dots.map((dot) => {
          // A stage with no record is drawn and said as "Not tracked yet", never as Done or Later.
          const shape = dot.tracked ? dot.state : 'notTracked';
          const word = words.stageStates[shape];
          return (
            <li key={dot.key} data-shape={shape} role="presentation">
              <i className="mr-stage-shape" aria-hidden="true" />
              <span className="mr-stage-name" aria-hidden="true">
                {dot.label}
              </span>
              <span className="sr-only">
                {dot.label}, {word}
              </span>
              <span className="mr-stage-state" aria-hidden="true">
                {word}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const hrefOf = (entry: Entry, roomV2: boolean) =>
  nextHref(entry.row.href, entry.row.programmeId ?? '', entry.state.next?.target ?? null, roomV2);
const metaOf = (entry: Entry) =>
  [entry.row.line, entry.state.dates ?? (entry.row.date ? words.created(entry.row.date) : null)]
    .filter(Boolean)
    .join(' · ');

/** What to do next and why, in words: Next only where the button leads to a view, Why only where the decision names a cause. */
function NextWhy({ state }: { state: OrganisingStanding }) {
  if (!state.next?.target && !state.why) return null;
  return (
    <div className="deleg18-nextwhy">
      {state.next?.target ? (
        <p className="deleg18-next" lang="en">
          {words.next(state.next.button)}
        </p>
      ) : null}
      {state.why ? (
        <p className="deleg18-why" lang="en">
          {words.why(state.why)}
        </p>
      ) : null}
    </div>
  );
}

/** A programme that needs the owner: the six stages, the stage, what the records say and one primary button. */
function NeedsCard({ entry, roomV2 }: { entry: Entry; roomV2: boolean }) {
  const { row, state } = entry;
  return (
    <li className="deleg18-card">
      <div className="deleg18-words">
        <h3 className="deleg18-name" lang={row.titleLang} dir="auto">
          {row.title}
        </h3>
        <p className="deleg18-meta" lang="en">
          {metaOf(entry)}
        </p>
        <Bar state={state} title={row.title} />
        <p className="deleg18-step" lang="en">
          {state.stage}
        </p>
        <p className="deleg18-meta" lang="en">
          {state.line}
        </p>
        <NextWhy state={state} />
      </div>
      <Link
        prefetch={false}
        className="button deleg18-btn"
        href={hrefOf(entry, roomV2)}
        aria-label={words.nextFor(state.next?.button ?? words.open, row.title)}
        lang="en"
      >
        {state.next?.button}
      </Link>
    </li>
  );
}

/** A quieter card: the name, what the records say and Open. On a phone the whole card opens the programme. */
function CompactCard({ entry, roomV2 }: { entry: Entry; roomV2: boolean }) {
  const { row, state } = entry;
  const meta = [metaOf(entry), state.stage].filter(Boolean).join(' · ');
  return (
    <li className="deleg18-card deleg18-compact">
      <div className="deleg18-words">
        <h3 className="deleg18-name" lang={row.titleLang} dir="auto">
          {row.title}
        </h3>
        <p className="deleg18-meta" lang="en">
          {meta}
        </p>
        <Bar state={state} title={row.title} compact />
        <p className="deleg18-meta" lang="en">
          {state.line}
        </p>
      </div>
      <Link
        prefetch={false}
        className="button button-secondary deleg18-btn deleg18-open"
        href={hrefOf(entry, roomV2)}
        aria-label={words.openFor(row.title)}
        lang="en"
      >
        {words.open}
      </Link>
    </li>
  );
}

/** A programme whose reads have not arrived or failed: its name and nothing claimed. Try Again only after a failure. */
function CheckingCard({ entry, onRetry }: { entry: Entry; onRetry: (key: string) => void }) {
  const { row } = entry;
  return (
    <li className="deleg18-card">
      <div className="deleg18-words">
        <h3 className="deleg18-name" lang={row.titleLang} dir="auto">
          {row.title}
        </h3>
        <p className="deleg18-meta" lang="en">
          {metaOf(entry)}
        </p>
        <p
          className="deleg18-meta"
          lang="en"
          role={entry.failed ? 'alert' : 'status'}
          aria-busy={!entry.failed}
        >
          {entry.failed ? words.failedLine : words.checkingLine}
        </p>
      </div>
      <div className="deleg18-actions">
        {entry.failed ? (
          <button
            type="button"
            className="button button-secondary deleg18-btn"
            onClick={() => onRetry(row.key)}
            lang="en"
          >
            {words.tryAgain}
          </button>
        ) : null}
        <Link
          prefetch={false}
          className="button button-secondary deleg18-btn"
          href={row.href}
          aria-label={words.openFor(row.title)}
          lang="en"
        >
          {words.open}
        </Link>
      </div>
    </li>
  );
}

function Group({
  group,
  heading,
  entries,
  all,
  onToggle,
  onRetry,
  roomV2,
}: {
  group: OrganisingGroup;
  heading: string;
  entries: readonly Entry[];
  all: boolean;
  onToggle: () => void;
  onRetry: (key: string) => void;
  roomV2: boolean;
}) {
  const listId = useId();
  if (entries.length === 0) return null;
  const shown = all ? entries : entries.slice(0, groupShown);
  return (
    <section className="deleg18-group" data-group={group} aria-label={heading}>
      <div className="deleg18-head">
        <h2 className="deleg18-h2" lang="en">
          {heading} · {entries.length}
        </h2>
        {entries.length > groupShown ? (
          <button
            type="button"
            className="text-link deleg18-see-all"
            aria-expanded={all}
            aria-controls={listId}
            aria-label={all ? words.showFewerFor(heading) : words.seeAllFor(heading)}
            onClick={onToggle}
            lang="en"
          >
            {all ? words.showFewer : words.seeAll}
          </button>
        ) : null}
      </div>
      <ul id={listId} className="deleg18-cards">
        {shown.map((entry) =>
          group === 'needs' ? (
            <NeedsCard key={entry.row.key} entry={entry} roomV2={roomV2} />
          ) : group === 'unchecked' ? (
            <CheckingCard key={entry.row.key} entry={entry} onRetry={onRetry} />
          ) : (
            <CompactCard key={entry.row.key} entry={entry} roomV2={roomV2} />
          ),
        )}
      </ul>
    </section>
  );
}

const groupOrder = ['needs', 'onTrack', 'finished', 'unchecked'] as const;

export function OrganisingList({
  rows,
  subject,
  issuer,
  workspaces,
  workspace: asked,
  archived: archivedAsked,
  participantsOn,
  projectionsOn,
  pagesOn,
  libraryOn = false,
  roomV2 = false,
}: { rows: readonly DelegationRow[]; subject: string; issuer: string } & OrganisingProps) {
  // Only a workspace that has a programme here can be chosen; an address naming another shows all.
  const offered = useMemo(
    () => workspaces.filter((workspace) => rows.some((row) => row.workspaceId === workspace.id)),
    [workspaces, rows],
  );
  const [workspace, setWorkspace] = useState(
    asked && offered.some((item) => item.id === asked) ? asked : '',
  );
  const [archived, setArchived] = useState(archivedAsked);
  const [open, setOpen] = useState<ReadonlySet<OrganisingGroup>>(new Set());
  const flags = useMemo(() => ({ projectionsOn, pagesOn }), [projectionsOn, pagesOn]);
  const matching = rows.filter(
    (row) => (!workspace || row.workspaceId === workspace) && (archived || !row.archived),
  );

  const today = new Date();
  const entriesFrom = (
    reads: Record<string, OrganisingReads | undefined>,
    failed: ReadonlySet<string>,
  ) => {
    const entries = matching.map<Entry>((row) => ({
      row,
      state: organisingStanding(reads[row.key] ?? null, today, row.archived === true),
      failed: failed.has(row.key),
    }));
    const of = (group: OrganisingGroup) => {
      const inGroup = entries.filter((entry) => entry.state.group === group);
      // Programmes still being checked come first, so a failed one never holds up the rest.
      return group === 'unchecked'
        ? [...inGroup.filter((e) => !e.failed), ...inGroup.filter((e) => e.failed)]
        : inGroup;
    };
    return groupOrder.map((group) => ({ group, entries: of(group), all: open.has(group) }));
  };
  const { reads, failed, retry, readers } = useOrganisingReads(
    (reads, failedKeys) =>
      entriesFrom(reads, failedKeys).flatMap(({ entries, all }) =>
        (all ? entries : entries.slice(0, groupShown))
          .filter((entry) => !entry.row.archived && entry.row.workspaceId && entry.row.programmeId)
          .map<ReadItem>((entry) => ({
            key: entry.row.key,
            workspaceId: entry.row.workspaceId!,
            programmeId: entry.row.programmeId!,
          })),
      ),
    participantsOn,
    subject,
    issuer,
    flags,
  );
  const groups = entriesFrom(reads, failed);
  const headings: Record<OrganisingGroup, string> = {
    needs: words.groups.needs,
    onTrack: words.groups.onTrack,
    finished: words.groups.finished,
    unchecked: participantsOn ? words.groups.unchecked : words.groups.programmes,
  };
  const choose = (id: string) => {
    setWorkspace(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('workspace', id);
    else url.searchParams.delete('workspace');
    window.history.replaceState(window.history.state, '', url);
  };
  const showArchived = (on: boolean) => {
    setArchived(on);
    const url = new URL(window.location.href);
    if (on) url.searchParams.set('archived', '1');
    else url.searchParams.delete('archived');
    window.history.replaceState(window.history.state, '', url);
  };
  const workspaceId = useId();
  const [howOpen, setHowOpen] = useState(false);
  const howId = useId();
  // Counts claim nothing while the reads are off: every programme then stays under one neutral heading.
  const summary = participantsOn ? summaryOf(groups) : '';
  return (
    <div className="deleg18-groups">
      <div className="deleg18-filters">
        {offered.length > 1 ? (
          <div className="field deleg18-filter">
            <label htmlFor={workspaceId} lang="en">
              {words.workspaceLabel}
            </label>
            <select id={workspaceId} value={workspace} onChange={(e) => choose(e.target.value)}>
              <option value="">{words.allWorkspaces}</option>
              {offered.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        {summary ? (
          <p className="deleg18-summary" lang="en">
            {summary}
          </p>
        ) : null}
        <div className="deleg18-filter-actions">
          <button
            type="button"
            className="text-link deleg18-how"
            aria-expanded={howOpen}
            aria-controls={howId}
            onClick={() => setHowOpen(!howOpen)}
            lang="en"
          >
            {howOpen ? words.howClose : words.howOpen}
          </button>
          <button
            type="button"
            className="text-link deleg18-archived"
            aria-pressed={archived}
            onClick={() => showArchived(!archived)}
            lang="en"
          >
            {archived ? words.hideArchived : words.showArchived}
          </button>
        </div>
      </div>
      <div id={howId} className="deleg18-card deleg18-how-body" hidden={!howOpen}>
        <div className="deleg18-words">
          <h2 className="deleg18-name" lang="en">
            {words.howTitle}
          </h2>
          <p className="deleg18-meta" lang="en">
            {words.howBody}
          </p>
        </div>
      </div>
      {matching.length === 0 ? (
        <div className="deleg18-state">
          <h2 className="deleg18-name" lang="en">
            {words.noneTitle}
          </h2>
          <p lang="en">
            {!archived && rows.every((row) => row.archived) ? words.noneActiveLine : words.noneLine}
          </p>
        </div>
      ) : null}
      {groups.map(({ group, entries, all }) => (
        <Group
          key={group}
          group={group}
          heading={headings[group]}
          entries={entries}
          all={all}
          onToggle={() =>
            setOpen((current) => {
              const next = new Set(current);
              if (next.has(group)) next.delete(group);
              else next.add(group);
              return next;
            })
          }
          onRetry={retry}
          roomV2={roomV2}
        />
      ))}
      {libraryOn ? (
        <div className="deleg18-card deleg18-library-card">
          <div className="deleg18-words">
            <p className="room-tag deleg18-eyebrow" data-journey="organise" lang="en">
              {words.libraryCard.eyebrow}
            </p>
            <h2 className="deleg18-name" lang="en">
              {words.libraryCard.title}
            </h2>
            <p className="deleg18-meta" lang="en">
              {words.libraryCard.body}
            </p>
          </div>
          <Link
            prefetch={false}
            className="button button-secondary deleg18-btn"
            href={libraryEntryHref(workspace || undefined)}
            lang="en"
          >
            {words.libraryCard.action}
          </Link>
        </div>
      ) : null}
      <div className="deleg18-readers" aria-hidden="true">
        {readers}
      </div>
    </div>
  );
}
