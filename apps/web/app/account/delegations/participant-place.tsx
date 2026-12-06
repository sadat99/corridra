'use client';
import type { ReactNode } from 'react';
import type { OwnFeeStatus, OwnPlace } from '@corridra/auth/customer-programme-terms';
import { ParticipantFeeDispute } from './participant-fee-dispute';
import { ParticipantPaymentDeclaration } from './participant-payment-declaration';
import { money, participantReason, roleLabel } from './terms-client';
import { useOwnPlace, type OwnPlaceState, type PlaceProps } from './use-own-place';

type Props = PlaceProps;

// The participant's own side: read the terms and criteria, apply for a place, accept newer terms, give a place up.
export function ParticipantPlace(props: Props) {
  return (
    <ScopedPlace key={props.issuer + ':' + props.subject + ':' + props.registrationId} {...props} />
  );
}

// Per currency, as the organiser recorded it. Corridra collects nothing and checks nothing here; payment is made directly to the organiser.
export function FeeStatus({ status }: { status: OwnFeeStatus }) {
  return (
    <>
      <p>Recorded by the organiser. Corridra does not handle or check this payment.</p>
      <ul>
        {status.amounts.map((a) => (
          <li key={a.currency}>
            {a.currency}: fee due {money(a.dueMinor, a.exponent)}, recorded as received{' '}
            {money(a.recordedMinor, a.exponent)},{' '}
            {BigInt(a.outstandingMinor) < BigInt(0)
              ? 'recorded above the fee by ' + money(a.outstandingMinor.slice(1), a.exponent)
              : 'outstanding ' + money(a.outstandingMinor, a.exponent)}
            .
          </li>
        ))}
      </ul>
    </>
  );
}

export function Terms({
  terms,
  fees,
  status,
  who,
  withFeeStatus = true,
}: {
  terms: NonNullable<OwnPlace['terms']>;
  fees: OwnPlace['fees'];
  status: OwnFeeStatus | null;
  who: { subject: string; issuer: string; registrationId: string };
  /** The fee status, the payment declaration and the fee question: the programme page draws them in its own section. */
  withFeeStatus?: boolean;
}) {
  return (
    <dl>
      <dt>What is included</dt>
      <dd>{terms.included}</dd>
      {terms.excluded && (
        <>
          <dt>What is not included</dt>
          <dd>{terms.excluded}</dd>
        </>
      )}
      <dt>Cancelling</dt>
      <dd>{terms.cancellationTerms}</dd>
      <dt>If the plan changes</dt>
      <dd>{terms.changeTerms}</dd>
      <dt>Fees</dt>
      <dd>
        {terms.feesApply ? (terms.feeNote ?? 'A fee applies.') : 'No fee applies.'}
        {terms.feesApply &&
          (fees.length === 0
            ? ' The organiser has not recorded a fee for you yet.'
            : ' Recorded for you by the organiser: ' +
              fees.map((f) => money(f.dueMinor, f.exponent) + ' ' + f.currency).join(', ') +
              '. Nothing is collected here.')}
      </dd>
      {withFeeStatus && terms.feesApply && status && status.amounts.length > 0 && (
        <>
          <dt>Fee status</dt>
          <dd>
            <FeeStatus status={status} />
            <ParticipantPaymentDeclaration
              {...who}
              feeCurrencies={status.amounts
                .filter((a) => BigInt(a.dueMinor) > BigInt(0))
                .map((a) => a.currency)}
            />
            <ParticipantFeeDispute {...who} />
          </dd>
        </>
      )}
    </dl>
  );
}

/** A place this registration holds in `data`: the pieces below are drawn only once the place is read. */
export type ReadyPlace = OwnPlaceState & { data: OwnPlace };

/** Why the application was not accepted, and what to do. */
export function PlaceEligibility({ place }: { place: ReadyPlace }) {
  const { data, status } = place;
  if (status !== 'NOT_ELIGIBLE') return null;
  return (
    <>
      <p>This programme could not accept your application for these reasons:</p>
      <ul>
        {data.enrolment.reasons.map((code) => (
          <li key={code}>{participantReason[code]}</li>
        ))}
      </ul>
      <p>You can update your organisation profile and try again.</p>
    </>
  );
}

/** "Programme Terms, Version N" as a disclosure. `summary` lets a page draw the row its own way. */
export function TermsDisclosure({
  place,
  who,
  withFeeStatus = true,
  summary,
}: {
  place: ReadyPlace;
  who: { subject: string; issuer: string; registrationId: string };
  withFeeStatus?: boolean;
  summary?: (version: number) => ReactNode;
}) {
  const { data, feeStatus } = place;
  if (!data.terms) return null;
  return (
    <details>
      <summary>
        {summary ? summary(data.terms.version) : 'Programme Terms, Version ' + data.terms.version}
      </summary>
      <Terms
        terms={data.terms}
        fees={data.fees}
        status={feeStatus}
        who={who}
        withFeeStatus={withFeeStatus}
      />
    </details>
  );
}

/** "Who Can Take Part": the organiser's criteria, when there are any. */
export function CriteriaDisclosure({ place, summary }: { place: ReadyPlace; summary?: ReactNode }) {
  const c = place.c;
  if (!c) return null;
  return (
    <details>
      <summary>{summary ?? 'Who Can Take Part'}</summary>
      <ul>
        {c.roles.length > 0 && (
          <li>Commercial roles: {c.roles.map((r) => roleLabel[r] ?? r).join(', ')}</li>
        )}
        {c.sectors.length > 0 && <li>Sectors: {c.sectors.join(', ')}</li>}
        {c.countries.length > 0 && <li>Countries: {c.countries.join(', ')}</li>}
        {c.sizeBands.length > 0 && <li>Company size: {c.sizeBands.join(', ')}</li>}
        {c.minProfileFields > 0 && (
          <li>At least {c.minProfileFields} of 7 organisation profile details filled in</li>
        )}
      </ul>
    </details>
  );
}

/** The terms changed after the person agreed: read them and accept the new version. */
export function ChangedTerms({ place }: { place: ReadyPlace }) {
  const { data, status, busy, agree, setAgree, send } = place;
  if (!(
    (status === 'PLACED' || status === 'WAITLISTED') &&
    data.termsCurrent === false &&
    data.terms
  ))
    return null;
  return (
    <div className="operator-form">
      <h5>The terms changed</h5>
      <p>
        {data.acceptedVersion ? 'You accepted version ' + data.acceptedVersion + '. ' : ''}
        Read version {data.terms.version} above and accept it to keep your place in good standing.
      </p>
      <label className="check-field">
        <input
          type="checkbox"
          checked={agree}
          disabled={busy}
          onChange={(e) => setAgree(e.target.checked)}
        />
        I accept version {data.terms.version} of the programme terms.
      </label>
      <button
        type="button"
        className="primary-link"
        disabled={busy || !agree}
        onClick={() =>
          void send(
            { action: 'accept_terms', termsVersion: data.terms!.version },
            'Terms accepted.',
          )
        }
      >
        Accept the New Terms
      </button>
    </div>
  );
}

/** The programme tasks of a confirmed place. */
export function PlaceTasks({ place }: { place: ReadyPlace }) {
  const { data, status } = place;
  if (!(status === 'PLACED' && data.tasks.length > 0)) return null;
  return (
    <>
      <h5>Programme tasks</h5>
      <ul>
        {data.tasks.map((t, i) => (
          <li key={i}>
            {t.title}
            {t.dueOn ? ' · due ' + t.dueOn : ''}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Confirm a place (or join the waiting list), or confirm it again after a refusal. */
export function ApplyForm({ place }: { place: ReadyPlace }) {
  const {
    data,
    status,
    canApply,
    full,
    busy,
    agree,
    setAgree,
    profile,
    setProfile,
    needsProfile,
    needsTerms,
    applyReady,
    send,
  } = place;
  if (!canApply) return null;
  return (
    <form
      className="operator-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!applyReady) return;
        void send(
          {
            action: 'apply',
            termsVersion: data.terms ? data.terms.version : null,
            profileWorkspaceId: needsProfile ? profile : null,
          },
          data.placesAvailable
            ? 'Your request for a place was received.'
            : 'You are on the waiting list.',
        );
      }}
    >
      <h5>
        {status === 'NOT_APPLIED' ? 'Your place on this programme' : 'Confirm your place again'}
      </h5>
      {full && <p role="status">This programme is full and has no waiting list.</p>}
      {!full && !data.placesAvailable && (
        <p role="status">All places are taken. You can join the waiting list.</p>
      )}
      {needsProfile && (
        <label className="field">
          Organisation profile to check
          <select value={profile} disabled={busy} onChange={(e) => setProfile(e.target.value)}>
            <option value="">Choose a workspace</option>
            {data.profileChoices.map((w) => (
              <option key={w.workspaceId} value={w.workspaceId}>
                {w.name}
                {w.hasProfile ? '' : ' (no profile yet)'}
              </option>
            ))}
          </select>
        </label>
      )}
      {needsTerms && (
        <label className="check-field">
          <input
            type="checkbox"
            checked={agree}
            disabled={busy}
            onChange={(e) => setAgree(e.target.checked)}
          />
          I have read and accept version {data.terms!.version} of the programme terms.
        </label>
      )}
      <button type="submit" className="primary-link" disabled={!applyReady}>
        {!data.placesAvailable && data.waitlist ? 'Join the Waiting List' : 'Confirm My Place'}
      </button>
    </form>
  );
}

/** Give the place (or the waiting-list spot) up; the next person waiting is offered it. */
export function GiveUpPlace({ place }: { place: ReadyPlace }) {
  const { status, busy, confirmCancel, setConfirmCancel, send } = place;
  if (!(status === 'PLACED' || status === 'WAITLISTED')) return null;
  return (
    <div className="operator-form">
      <h5>Give up my place</h5>
      <label className="check-field">
        <input
          type="checkbox"
          checked={confirmCancel}
          disabled={busy}
          onChange={(e) => setConfirmCancel(e.target.checked)}
        />
        I want to give up my place. The next person waiting is offered it. My registration stays.
      </label>
      <button
        type="button"
        className="text-link"
        disabled={busy || !confirmCancel}
        onClick={() => void send({ action: 'cancel' }, 'You gave up your place.')}
      >
        Give Up My Place
      </button>
    </div>
  );
}

/** The words for where the person stands, as the status capsule says them. */
export function PlaceStatus({ place }: { place: ReadyPlace }) {
  const { data, status } = place;
  return (
    <span
      className="ux-status"
      data-tone={status === 'PLACED' ? 'positive' : status === 'NOT_ELIGIBLE' ? 'critical' : 'info'}
    >
      {status === 'PLACED'
        ? 'Your place is confirmed'
        : status === 'WAITLISTED'
          ? 'On the waiting list' +
            (data.enrolment.position ? ', number ' + data.enrolment.position : '')
          : status === 'NOT_ELIGIBLE'
            ? 'Not eligible'
            : status === 'CANCELLED'
              ? 'You gave up your place'
              : 'No place yet'}
    </span>
  );
}

function ScopedPlace(props: Props) {
  const place = useOwnPlace(props);
  const { phase, data, busy, notice, error, load } = place;
  const who = {
    subject: props.subject,
    issuer: props.issuer,
    registrationId: props.registrationId,
  };
  return (
    <section
      className="detail-card"
      aria-label={'Your place in ' + (data?.programmeName ?? 'this programme')}
      aria-busy={phase === 'loading' || busy}
    >
      <h4>Your place</h4>
      {phase === 'loading' && <p role="status">Checking your place…</p>}
      {phase === 'unavailable' && <p role="status">Places are unavailable right now.</p>}
      {phase === 'denied' && (
        <p role="alert">Your access changed. Private details were cleared. Reload your account.</p>
      )}
      {phase === 'failed' && (
        <>
          <p role="alert">Your place could not be loaded. Reload to check access and try again.</p>
          <button type="button" className="text-link" onClick={() => void load()}>
            Reload My Place
          </button>
        </>
      )}
      {phase === 'ready' && data && (
        <>
          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}
          <p>
            <PlaceStatus place={{ ...place, data }} />
          </p>
          <PlaceEligibility place={{ ...place, data }} />
          <TermsDisclosure place={{ ...place, data }} who={who} />
          <CriteriaDisclosure place={{ ...place, data }} />
          <ChangedTerms place={{ ...place, data }} />
          <PlaceTasks place={{ ...place, data }} />
          <ApplyForm place={{ ...place, data }} />
          <GiveUpPlace place={{ ...place, data }} />
          <button
            type="button"
            className="text-link reload-v18"
            disabled={busy}
            onClick={() => void load()}
          >
            Reload My Place
          </button>
        </>
      )}
    </section>
  );
}
