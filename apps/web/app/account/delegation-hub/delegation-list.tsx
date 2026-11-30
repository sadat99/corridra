'use client';
// The list under the Delegations cards (customer account v18, canvas artboard 6): the pill filter All, I organise and
// I take part with counts, then one row per delegation. The filter is a view of the rows already read, so it needs no
// new read. "Managed by Corridra" is not drawn: nothing records a managed delegation yet (ADR-096, contract 7).
import Link from 'next/link';
import { useState } from 'react';
import { SegmentedFilter } from '../../../components/ux/segmented-filter';
import { v18Count } from '../../../lib/ux/account-v18-words';
import type { DelegationRow } from './delegation-rows';
import '../my-work-v18.css';
import '../move/move-v18.css';
import './delegation-hub.css';

type Choice = 'all' | 'organise' | 'participate';
const labels: Record<Choice, string> = {
  all: 'All',
  organise: 'I organise',
  participate: 'I take part',
};

function Row({ row }: { row: DelegationRow }) {
  return (
    <li className="deleg18-row">
      <div className="work18-words">
        <Link prefetch={false} href={row.href} className="work18-title">
          <span lang={row.titleLang} dir="auto">
            {row.title}
          </span>
        </Link>
        <p className="work18-line">
          <span className="move18-tag" data-journey="organise" lang="en">
            {row.role === 'organise' ? 'Organise' : 'Participate'}
          </span>
          {row.line ? (
            <span dir="auto">
              <span className="sr-only" lang="en">
                {row.role === 'organise' ? 'Business: ' : 'Registered as: '}
              </span>
              {row.line}
            </span>
          ) : null}
        </p>
      </div>
      <p className="deleg18-date" lang="en">
        {row.date ? (
          <>
            <span className="sr-only">{row.dateWords} </span>
            {row.date}
          </>
        ) : null}
      </p>
    </li>
  );
}

export function DelegationList({
  rows,
  organisePartial,
  participatePartial,
  unread,
}: {
  rows: readonly DelegationRow[];
  organisePartial: boolean;
  participatePartial: boolean;
  unread: boolean;
}) {
  const [choice, setChoice] = useState<Choice>('all');
  const organise = rows.filter((row) => row.role === 'organise').length;
  const participate = rows.length - organise;
  const counts: Record<Choice, string> = {
    all: v18Count(rows.length, organisePartial || participatePartial),
    organise: v18Count(organise, organisePartial),
    participate: v18Count(participate, participatePartial),
  };
  const shown = choice === 'all' ? rows : rows.filter((row) => row.role === choice);
  return (
    <section className="work18 deleg18-list" aria-labelledby="deleg18-list-title">
      <h2 id="deleg18-list-title" className="sr-only" lang="en">
        Your delegations
      </h2>
      {unread ? (
        <p role="status" className="work18-quiet" lang="en">
          We could not check everything just now. Something may be missing from this list. Your
          delegations are safe.{' '}
          <Link prefetch={false} className="text-link" href="/account/delegation-hub">
            Try again
          </Link>
        </p>
      ) : null}
      {rows.length === 0 ? (
        !unread && (
          <p className="work18-quiet" lang="en">
            You are not organising or taking part in a delegation yet.
          </p>
        )
      ) : (
        <>
          <div className="work18-pills" lang="en">
            <SegmentedFilter
              label="Show"
              value={choice}
              options={(Object.keys(labels) as Choice[]).map((value) => ({
                value,
                label: labels[value],
                count: counts[value],
              }))}
              onChange={setChoice}
            />
          </div>
          {shown.length === 0 ? (
            <p className="work18-quiet" lang="en">
              Nothing here.{' '}
              <button type="button" className="text-link" onClick={() => setChoice('all')}>
                Show All
              </button>
            </p>
          ) : (
            <ul className="deleg18-rows" aria-labelledby="deleg18-list-title">
              {shown.map((row) => (
                <Row key={row.key} row={row} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
