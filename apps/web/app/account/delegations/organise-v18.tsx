'use client';
// The Organise pages of customer account v18 (canvas artboards 13, 16, 17, 18 and 19; owner, 29 Nov 2026, relayed via
// G77): the four labelled progress bars with the step words beside them, the review checklist, and the live page after
// Publish. They draw what the first run and the existing reads already hold and add no command, field or payload. The
// words are English constants: the programme pages are shown in English until each language has a native review.
import { useEffect, useId, useRef, useState } from 'react';
import { CorridraIcon } from '../../../components/corridra-icon';
import { CopyButton } from '../../../components/ux/copy-button';
import './organise-v18.css';
import { customerHeaders } from './pricing-client';
import { parsePageView, shortDay, type PageView } from './programme-page-client';

export const organiseSteps = [
  'Name and place',
  'Who can join',
  'Terms and fees',
  'Review and publish',
] as const;
export const organiseHeadings = [
  'Set up a delegation.',
  'Who can join.',
  'Terms and fees.',
  'Review and publish.',
] as const;
export const organiseLeads = [
  'Nothing is public until you publish. Your answers are kept as you go.',
  'Decide who may apply, how many, and how they get in.',
  'What participants agree to, and what they pay you. Corridra does not collect the money.',
  'Check everything. Publishing makes the page public and opens applications.',
] as const;
/** The honest line for what the first run does not ask: terms, more prices and the private plan live in the room. */
export const organiseAfterPublishing =
  'You add terms, more prices and your own plan in the organiser room after publishing.';
export const organiseEligibilityHelper =
  'Eligibility helps you assess applicants. You still decide each place.';
export const organisePublish = 'Publish Programme';

/** Four bars with their names, and the words "Step N of 4: Name · Next: Name". The words are the meaning. */
export function OrganiseSteps({ step }: { step: number }) {
  const next = organiseSteps[step + 1];
  return (
    <div className="org18-steps">
      <ol className="org18-bars" aria-label="Steps of setting up a delegation">
        {organiseSteps.map((name, index) => (
          <li
            key={name}
            data-state={index < step ? 'done' : index === step ? 'now' : 'later'}
            aria-current={index === step ? 'step' : undefined}
          >
            <span className="org18-bar" aria-hidden="true" />
            <span className="org18-bar-name">
              {index + 1} {name}
              {index < step ? <span className="sr-only">, done</span> : null}
            </span>
          </li>
        ))}
      </ol>
      <p className="org18-stepline">
        Step {step + 1} of {organiseSteps.length}: {organiseSteps[step]}
        {next ? <> · Next: {next}</> : null}
      </p>
    </div>
  );
}

export type ReviewItem = {
  key: string;
  label: string;
  /** What was typed, shown quietly under the label; empty when nothing was. */
  value: string;
  done: boolean;
  step: number;
};

/** The review as a checklist: a tick shape and the word Done or Not set for each, never colour alone. */
export function ReviewChecklist({
  items,
  locked,
  onEdit,
}: {
  items: ReviewItem[];
  locked: boolean;
  onEdit: (step: number) => void;
}) {
  const id = useId();
  return (
    <section className="org18-checks" aria-labelledby={id}>
      <h2 id={id} className="org18-label">
        Checks
      </h2>
      <ul>
        {items.map((item) => (
          <li key={item.key} data-done={item.done ? 'true' : 'false'}>
            <span className="org18-tick" aria-hidden="true">
              {item.done ? <CorridraIcon name="check" /> : null}
            </span>
            <span className="org18-check-words">
              <span className="org18-check-label">
                {item.label}
                <span className="org18-check-state">: {item.done ? 'Done' : 'Not set'}</span>
              </span>
              {item.value ? <span className="org18-check-value">{item.value}</span> : null}
            </span>
            <button
              type="button"
              className="text-link"
              disabled={locked}
              aria-label={`Edit ${item.label}`}
              onClick={() => onEdit(item.step)}
            >
              Edit
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const whatNext = [
  'Someone applies. The application waits for you on the Participants board.',
  'You place, wait-list or decline them there.',
  'Placed people confirm, accept terms and declare payment.',
  'You plan the days, run it and report.',
] as const;

type Read = 'loading' | 'ready' | 'failed';

/**
 * After Publish: the programme is live. The public link, the share links and the closing date come from the page's
 * own record (the existing read the page editor makes), so a part the record does not hold is not drawn. Nothing is
 * written here. "Create Invitation Code" and "Open the Organiser Room" hand over to the room.
 */
export function OrganiseLive({
  subject,
  issuer,
  workspaceId,
  programmeId,
  name,
  canInvite,
  onOpenRoom,
}: {
  subject: string;
  issuer: string;
  workspaceId: string;
  programmeId: string;
  name: string;
  /** The room has its Participants view, where invitation codes are made. */
  canInvite: boolean;
  onOpenRoom: (lens: 'overview' | 'people') => void;
}) {
  const [view, setView] = useState<PageView | null>(null);
  const [read, setRead] = useState<Read>('loading');
  const [origin, setOrigin] = useState('');
  const headersRef = useRef(customerHeaders(subject, issuer));
  const link = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const linkId = useId();
  useEffect(() => {
    const task = new AbortController();
    void Promise.resolve().then(async () => {
      setOrigin(window.location.origin);
      heading.current?.focus();
      try {
        const response = await fetch(
          `/api/customer-programme-pages?view=page&workspaceId=${workspaceId}&programmeId=${programmeId}`,
          {
            cache: 'no-store',
            credentials: 'same-origin',
            headers: headersRef.current,
            signal: task.signal,
          },
        );
        if (!response.ok) throw Error('Unread');
        const parsed = parsePageView(await response.json());
        if (!task.signal.aborted) {
          setView(parsed);
          setRead('ready');
        }
      } catch {
        if (!task.signal.aborted) setRead('failed');
      }
    });
    return () => task.abort();
  }, [workspaceId, programmeId]);
  // Only a published page has a public address to give out.
  const open = view?.state === 'OPEN';
  const url = open && view?.address && origin ? `${origin}/delegations/${view.address}` : '';
  const title = view?.copy?.title?.trim() || name;
  const until = open && view?.closesAt ? shortDay(view.closesAt) : '';
  return (
    <section className="org18-live" aria-labelledby={`${linkId}-title`}>
      <h1 id={`${linkId}-title`} ref={heading} tabIndex={-1}>
        Your programme is live.
      </h1>
      {read === 'ready' && open ? (
        <p className="org18-lead">
          {title} is open for applications{until ? ` until ${until} (UTC)` : ''}.
        </p>
      ) : null}
      {read === 'loading' ? <p role="status">Checking your public page…</p> : null}
      {read === 'failed' ? (
        <p role="status">
          Your programme is saved and published. Its public link could not be read just now. Open
          the organiser room to copy it.
        </p>
      ) : null}
      {url ? (
        <section className="org18-card org18-link" aria-labelledby={linkId}>
          <h2 id={linkId} className="org18-label">
            Your public page link
          </h2>
          <div className="ux-copy-row">
            <label className="field">
              <span className="sr-only">Public page link</span>
              <input ref={link} readOnly autoComplete="off" value={url} />
            </label>
            <CopyButton value={url} target={link} label="Copy Link" copiedLabel="Link copied." />
            <a
              className="secondary-link"
              href={`https://wa.me/?text=${encodeURIComponent(url)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Share on WhatsApp<span className="sr-only"> (opens in a new tab)</span>
            </a>
            <a
              className="secondary-link"
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Share on Facebook<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
          <p className="org18-note">
            The share links open WhatsApp or Facebook in a new tab. Only the public page address is
            sent. Edit the page or take it down at any time from the organiser room.
          </p>
        </section>
      ) : null}
      <div className="org18-pair">
        {canInvite ? (
          <section className="org18-card" aria-labelledby={`${linkId}-invite`}>
            <h2 id={`${linkId}-invite`} className="org18-label">
              Invite people directly
            </h2>
            <p>
              Create an invitation code for each company you want to bring in. You share each code
              yourself; Corridra does not email it.
            </p>
            <button type="button" className="secondary-link" onClick={() => onOpenRoom('people')}>
              Create Invitation Code
            </button>
          </section>
        ) : null}
        <section className="org18-card" aria-labelledby={`${linkId}-next`}>
          <h2 id={`${linkId}-next`} className="org18-label">
            What happens next
          </h2>
          <ol className="org18-next">
            {whatNext.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </section>
      </div>
      <div>
        <button type="button" className="primary-link" onClick={() => onOpenRoom('overview')}>
          Open the Organiser Room
        </button>
      </div>
    </section>
  );
}
