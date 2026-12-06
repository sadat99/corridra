'use client';
// The Taking part list (owner prototype, 6 Dec 2026): the registrations grouped as Needs you, Waiting and Up to date,
// each group showing its top two with See All for the rest, and the ended ones behind one disclosure. A registration is
// grouped only from its own place and fee reads, which arrive one by one in the browser; until they arrive, or if they fail
// or are off, it sits under a neutral group that claims nothing, and moves when they arrive. No count, step or amount is
// invented here: every line comes from `standing()` over those reads, and money stays in each currency as recorded.
import Link from 'next/link';
import { useId, useState } from 'react';
import { v18TakingPartWords as words, v18DelegationWords } from '../../../lib/ux/account-v18-words';
import { wayInSteps } from '../delegations/participant-home-model';
import type { DelegationRow } from './delegation-rows';
import { standing, type Standing, type TakingPartGroup } from './taking-part-model';
import { useRegistrationReads } from './taking-part-reads';
import './delegation-hub.css';
import './taking-part-list.css';

/** How many cards a group shows before See All. */
export const groupShown = 2;

type Entry = { row: DelegationRow; state: Standing };

function Bar({ step }: { step: number }) {
  return (
    <span className="deleg18-bar" aria-hidden="true">
      {wayInSteps.map((name, index) => (
        <i
          key={name}
          data-state={index + 1 < step ? 'done' : index + 1 === step ? 'now' : 'later'}
        />
      ))}
    </span>
  );
}

const registered = (row: DelegationRow) =>
  row.date ? words.registeredOn(row.date) : v18DelegationWords.registration;

function stepWords(state: Standing) {
  return state.way
    ? v18DelegationWords.stepOf(state.way.step, wayInSteps.length, state.way.name)
    : null;
}

/** A card that needs the person: the six steps, the line the records give and one primary button. */
function NeedsCard({ entry }: { entry: Entry }) {
  const { row, state } = entry;
  const meta = [registered(row), state.taskDue ? words.taskDue(state.taskDue) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className="deleg18-card">
      <div className="deleg18-words">
        <h3 className="deleg18-name" lang={row.titleLang} dir="auto">
          {row.title}
        </h3>
        <p className="deleg18-meta" lang="en">
          {meta}
        </p>
        {state.way ? <Bar step={state.way.step} /> : null}
        <p className="deleg18-step" lang="en">
          {stepWords(state)}
        </p>
        <p className="deleg18-meta" lang="en">
          {state.line}
        </p>
      </div>
      <Link prefetch={false} className="button deleg18-btn" href={row.href} lang="en">
        {state.next?.button}
      </Link>
    </li>
  );
}

/** A quieter card: the name, what the records say and Open. On a phone the whole card opens the programme. */
function CompactCard({ entry }: { entry: Entry }) {
  const { row, state } = entry;
  const sentence = state.line
    ? [state.line, stepWords(state)].filter(Boolean).join(' · ')
    : registered(row);
  return (
    <li className="deleg18-card deleg18-compact">
      <div className="deleg18-words">
        <h3 className="deleg18-name" lang={row.titleLang} dir="auto">
          {row.title}
        </h3>
        <p className="deleg18-meta" lang="en">
          {sentence}
        </p>
      </div>
      <Link
        prefetch={false}
        className="button button-secondary deleg18-btn deleg18-open"
        href={row.href}
        aria-label={`${words.open}: ${row.title}`}
        lang="en"
      >
        {words.open}
      </Link>
    </li>
  );
}

function Group({
  group,
  heading,
  entries,
}: {
  group: TakingPartGroup;
  heading: string;
  entries: readonly Entry[];
}) {
  const [all, setAll] = useState(false);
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
            onClick={() => setAll(!all)}
            lang="en"
          >
            {all ? words.showFewer : words.seeAll}
          </button>
        ) : null}
      </div>
      <ul id={listId} className="deleg18-cards">
        {shown.map((entry) =>
          group === 'needs' ? (
            <NeedsCard key={entry.row.key} entry={entry} />
          ) : (
            <CompactCard key={entry.row.key} entry={entry} />
          ),
        )}
      </ul>
    </section>
  );
}

function Ended({ entries }: { entries: readonly Entry[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (entries.length === 0) return null;
  return (
    <div className="deleg18-ended">
      <p className="deleg18-meta" lang="en">
        <button
          type="button"
          className="text-link deleg18-ended-link"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen(!open)}
        >
          {open ? words.endedHide : words.endedLink(entries.length)}
        </button>{' '}
        {words.endedNote}
      </p>
      {open ? (
        <ul id={listId} className="deleg18-cards">
          {entries.map((entry) => (
            <CompactCard key={entry.row.key} entry={entry} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function TakingPartList({
  rows,
  stepsOn,
  subject,
  issuer,
}: {
  rows: readonly DelegationRow[];
  /** The terms read is on, so a registration's step can be known. */
  stepsOn: boolean;
  subject: string;
  issuer: string;
}) {
  const reads = useRegistrationReads(
    rows.map((row) => row.key),
    stepsOn,
    subject,
    issuer,
  );
  const entries: Entry[] = rows.map((row) => ({ row, state: standing(reads[row.key] ?? null) }));
  const of = (group: TakingPartGroup) => entries.filter((entry) => entry.state.group === group);
  const neutral = stepsOn ? words.groups.unchecked : words.groups.registrations;
  return (
    <div className="deleg18-groups">
      <Group group="needs" heading={words.groups.needs} entries={of('needs')} />
      <Group group="waiting" heading={words.groups.waiting} entries={of('waiting')} />
      <Group group="upToDate" heading={words.groups.upToDate} entries={of('upToDate')} />
      <Group group="unchecked" heading={neutral} entries={of('unchecked')} />
      <Ended entries={of('ended')} />
    </div>
  );
}
