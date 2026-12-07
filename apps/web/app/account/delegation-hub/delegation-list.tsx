'use client';
// The list under the Delegations tabs (customer account v18, canvas 3 Dec 2026): the cards of the tab the address names,
// from the two reads the account already makes. Taking part cards say the step when the registration's own reads do;
// Organising cards open the programme (with the switch on, they are grouped from each programme's own reads, in
// organising-list.tsx). No status, places or application count is drawn from the rows themselves (ADR-096, contract 7).
// One empty sentence and one action per tab, and one error line with a way to try again.
import Link from 'next/link';
import {
  v18DelegationWords as words,
  v18OrganisingWords as organisingWords,
} from '../../../lib/ux/account-v18-words';
import { delegationHubPath, type DelegationTab } from './delegation-tabs';
import type { DelegationRow } from './delegation-rows';
import { TakingPartCard } from './taking-part-card';
import { OrganisingList, type OrganisingProps } from './organising-list';
import { TakingPartList } from './taking-part-list';
import './delegation-hub.css';

function OrganisingCard({ row }: { row: DelegationRow }) {
  return (
    <li className="deleg18-card">
      <div className="deleg18-words">
        <h3 className="deleg18-name" lang={row.titleLang} dir="auto">
          {row.title}
        </h3>
        <p className="deleg18-meta" lang="en">
          {words.yourProgramme}
          {row.line ? (
            <>
              {' · '}
              <span dir="auto">{row.line}</span>
            </>
          ) : null}
        </p>
      </div>
      <Link
        prefetch={false}
        className="button button-secondary deleg18-btn"
        href={row.href}
        lang="en"
      >
        {words.reviewApplications}
      </Link>
    </li>
  );
}

export function DelegationList({
  rows,
  tab,
  partial,
  unread,
  startHref,
  joinHref,
  stepsOn,
  groupedOn = false,
  organising,
  subject,
  issuer,
}: {
  rows: readonly DelegationRow[];
  tab: DelegationTab;
  /** The list of this tab may be longer than what was read. */
  partial: boolean;
  /** A part that is on could not be read, so the list may miss something. */
  unread: boolean;
  /** New Request with the delegation goal chosen. */
  startHref: string;
  /** The page that takes an invitation code or link, when taking part is on. */
  joinHref?: string;
  stepsOn: boolean;
  /** Taking part list and programme page (CORRIDRA_UX_TAKING_PART_V2): groups, one next step and the programme page. */
  groupedOn?: boolean;
  /** Organising list (CORRIDRA_UX_ORGANISING_V2): groups, stage dots and one next step. Absent, the earlier card list. */
  organising?: OrganisingProps;
  subject: string;
  issuer: string;
}) {
  const role = tab === 'organising' ? 'organise' : 'participate';
  const shown = rows.filter((row) => row.role === role);
  const here = `${delegationHubPath}?tab=${tab}`;
  if (shown.length === 0 && unread)
    return (
      <div className="deleg18-state">
        <p role="alert" lang="en">
          {words.loadError}
        </p>
        <Link prefetch={false} className="text-link" href={here} lang="en">
          {words.tryAgain}
        </Link>
      </div>
    );
  return (
    <section
      className="deleg18-list"
      aria-label={tab === 'organising' ? words.organising : words.takingPart}
    >
      {shown.length === 0 ? (
        <div className="deleg18-state">
          <p lang="en">{tab === 'organising' ? words.emptyOrganising : words.emptyTakingPart}</p>
          {organising && tab === 'organising' ? <p lang="en">{organisingWords.emptyHelp}</p> : null}
          <Link prefetch={false} className="button deleg18-btn" href={startHref} lang="en">
            {words.startRequest}
          </Link>
        </div>
      ) : organising && tab === 'organising' ? (
        <OrganisingList rows={shown} subject={subject} issuer={issuer} {...organising} />
      ) : groupedOn && tab === 'taking-part' ? (
        <TakingPartList rows={shown} stepsOn={stepsOn} subject={subject} issuer={issuer} />
      ) : (
        <ul className="deleg18-cards">
          {shown.map((row) =>
            tab === 'organising' ? (
              <OrganisingCard key={row.key} row={row} />
            ) : (
              <TakingPartCard
                key={row.key}
                row={row}
                stepsOn={stepsOn}
                subject={subject}
                issuer={issuer}
              />
            ),
          )}
        </ul>
      )}
      {shown.length > 0 && (unread || partial) ? (
        <p role="status" className="deleg18-quiet" lang="en">
          {words.partial}{' '}
          <Link prefetch={false} className="text-link" href={here}>
            {words.tryAgain}
          </Link>
        </p>
      ) : null}
      {tab === 'taking-part' && joinHref && !groupedOn ? (
        <p className="deleg18-quiet" lang="en">
          <Link prefetch={false} className="text-link" href={joinHref}>
            {words.haveCode}
          </Link>
        </p>
      ) : null}
    </section>
  );
}
