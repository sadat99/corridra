'use client';
// My businesses in customer account v18 (canvas, 3 Dec 2026): one row per business with its logo letter, name, one line
// about its requests, the Default capsule on the one the person acts for by default, and the existing Actions menu as
// Manage. The line holds only what was read: a count of active requests, "No requests yet" when the business has none at
// all, nothing when the list of requests could not be read in full. The team card says Invite a colleague is coming and
// draws no button: the owner's invitation code stays in Manage, Manage Team.
import type { ReactNode } from 'react';
import { v18BusinessWords as words } from '../../../lib/ux/account-v18-words';
import { requestLine, type RequestCount } from '../../../lib/ux/business-requests';
import { StatusPill } from '../move/status-pill';
import './businesses-v18.css';

export type BusinessRowView = {
  id: string;
  name: string;
  archived: boolean;
  /** What was read about the business's requests, or null while unread or when the list could not be read in full. */
  requests: RequestCount | null;
  /** The business Acting for opens by default: the one chosen, else the only one. */
  isDefault: boolean;
  /** The company link status the list already shows, or nothing. */
  link: ReactNode;
  /** The existing Actions menu, labelled Manage; nothing when the person has no action here. */
  menu: ReactNode;
};

/** The first letter of the name, upper case, as the logo; a name with no letter or digit gets none. */
export const logoLetter = (name: string): string => {
  const first = Array.from(name.trim().normalize('NFC')).find((char) => /[\p{L}\p{N}]/u.test(char));
  return first ? first.toLocaleUpperCase() : '';
};

export function BusinessRows({ rows }: { rows: readonly BusinessRowView[] }) {
  return (
    <ul className="biz18-rows" aria-label={words.listLabel}>
      {rows.map((row) => {
        const line = requestLine(row.requests);
        return (
          <li key={row.id} className="biz18-row">
            <span className="biz18-logo" aria-hidden="true">
              {logoLetter(row.name)}
            </span>
            <div className="biz18-words">
              <p className="biz18-name">
                <strong dir="auto">{row.name}</strong>
                {row.archived ? (
                  <>
                    {' '}
                    <span className="ux-badge" lang="en">
                      Archived
                    </span>
                  </>
                ) : null}
              </p>
              {line ? (
                <p className="biz18-line" lang="en">
                  {line}
                </p>
              ) : null}
              {row.link}
            </div>
            {row.isDefault ? <StatusPill words={words.defaultPill} tone="info" /> : null}
            <div className="biz18-manage">{row.menu}</div>
          </li>
        );
      })}
    </ul>
  );
}

/** Team: Invite a colleague is not available yet, so it is words and a capsule, never a button. */
export function TeamCard({ note, label }: { note?: ReactNode; label?: ReactNode }) {
  return (
    <section className="biz18-team" aria-labelledby="biz18-team-title">
      <h2 id="biz18-team-title" className="biz18-h2" lang="en">
        {words.teamHeading}
      </h2>
      <div className="biz18-card">
        <div className="biz18-card-words">
          <p className="biz18-card-title" lang="en">
            {words.inviteTitle}
          </p>
          <p lang="en">{words.inviteLine}</p>
          {note ? <p>{note}</p> : null}
        </div>
        <span className="move18-pill biz18-soon-pill" data-tone="unknown" lang="en">
          <i aria-hidden="true" />
          {label ? <span className="sr-only">{label}: </span> : null}
          {words.comingSoon}
        </span>
      </div>
    </section>
  );
}
