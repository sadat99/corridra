'use client';
// One delegation the person takes part in (customer account v18, canvas 3 Dec 2026): the programme's name, the date they
// registered, six dots and "Step N of 6: name" when the registration's own place and fee reads say which step, then
// Continue. The two reads are the ones the registration list already makes (`termsApi`); when they are off, still
// loading or fail, no step is claimed and the card is the name, the date and Continue. A step is never shown beside
// "No place yet": the words say the step and nothing else.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { OwnFeeStatus, OwnPlace } from '@corridra/auth/customer-programme-terms';
import { v18DelegationWords } from '../../../lib/ux/account-v18-words';
import { wayIn, wayInSteps, type WayIn } from '../delegations/participant-home-model';
import {
  parseOwnFeeStatus,
  parseOwnPlace,
  termsApi,
  TermsError,
} from '../delegations/terms-client';
import type { DelegationRow } from './delegation-rows';
import './delegation-hub.css';

/** The registration's id, from its row key (`registration:<id>`). */
const registrationId = (key: string) => key.slice('registration:'.length);

function useWay(
  row: DelegationRow,
  enabled: boolean,
  subject: string,
  issuer: string,
): WayIn | null {
  const [way, setWay] = useState<WayIn | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const id = registrationId(row.key);
    const controller = new AbortController();
    const api = termsApi(subject, issuer);
    (async () => {
      const place: OwnPlace = parseOwnPlace(
        await api.get({ view: 'place', registrationId: id }, controller.signal),
        id,
      );
      let fees: OwnFeeStatus | null = null;
      if (place.terms?.feesApply) {
        try {
          fees = parseOwnFeeStatus(
            await api.get({ view: 'fees', registrationId: id }, controller.signal),
            id,
          );
        } catch (error) {
          if (error instanceof TermsError && error.kind === 'denied') throw error;
        }
      }
      if (!controller.signal.aborted) setWay(wayIn(place, fees));
    })().catch(() => {
      if (!controller.signal.aborted) setWay(null);
    });
    return () => controller.abort();
  }, [row.key, enabled, subject, issuer]);
  return way;
}

export function TakingPartCard({
  row,
  stepsOn,
  subject,
  issuer,
}: {
  row: DelegationRow;
  /** The terms read is on, so the step can be known. */
  stepsOn: boolean;
  subject: string;
  issuer: string;
}) {
  const way = useWay(row, stepsOn, subject, issuer);
  return (
    <li className="deleg18-card">
      <div className="deleg18-words">
        <h3 className="deleg18-name" lang={row.titleLang} dir="auto">
          {row.title}
        </h3>
        {row.date ? (
          <p className="deleg18-meta" lang="en">
            {v18DelegationWords.registration} · {row.date}
          </p>
        ) : null}
        {way ? (
          <>
            <span className="deleg18-dots" aria-hidden="true">
              {wayInSteps.map((name, index) => (
                <i
                  key={name}
                  data-state={
                    index + 1 < way.step ? 'done' : index + 1 === way.step ? 'now' : 'later'
                  }
                />
              ))}
            </span>
            <p className="deleg18-step" lang="en">
              {v18DelegationWords.stepOf(way.step, wayInSteps.length, way.name)}
            </p>
          </>
        ) : null}
      </div>
      <Link prefetch={false} className="button deleg18-btn" href={row.href} lang="en">
        {v18DelegationWords.continueAction}
      </Link>
    </li>
  );
}
