'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { realCustomerInput } from '@corridra/domain/customer-input-mode';
import { v18RoomWords } from '../../../../lib/ux/account-v18-words';
import { requestTitle } from '../../request-words';
import { classifyObjective } from '../../../../lib/work-items/classify';
import { roomTabHref } from '../../../../lib/ux/room-tabs';
import {
  callServiceApi,
  unconfirmed,
  validCatalogue,
  type CatalogueResult,
  type ServiceRequestSummary,
} from '../../service-requests/service-request-client';
import { useRoomDetail } from './room-data';
import '../../service-requests/service-request.css';

const words = v18RoomWords.help;
// The three helps of the canvas are the catalogue's own services, in this order. A service the catalogue does not list is not offered.
const offered = ['managed-sourcing', 'managed-market-access', 'managed-delegation'] as const;
const preselected = {
  SOURCE: 'managed-sourcing',
  SELL: 'managed-market-access',
  ORGANISE: 'managed-delegation',
} as const;
const fallbackRegion = 'Scope agreed per request';

/**
 * The Overview card "Need hands-on help?": one plain card with one button to the help page. It is drawn only where the
 * service request flow it leads to is on.
 */
export function RoomHelpCard({ requestId }: { requestId: string }) {
  const copy = v18RoomWords.help;
  return (
    <section className="room18-card" aria-labelledby="room18-help" lang="en">
      <h3 id="room18-help">{copy.heading}</h3>
      <div className="room18-help-words">
        <b>{copy.title}</b>
        <p className="room-note">{copy.body}</p>
      </div>
      <Link prefetch={false} className="button button-secondary" href={helpHref(requestId)}>
        {copy.action}
      </Link>
    </section>
  );
}

export const helpHref = (requestId: string) =>
  `/account/rooms/${encodeURIComponent(requestId)}/help`;

/**
 * Get paid local help, prefilled from the request (canvas): which of the three helps, chosen from the request's type, and one
 * button. It sends the existing service request command (`/api/customer-service-requests`, action create) for this request;
 * no new command exists and nothing is charged.
 */
export function RoomHelp({
  requestId,
  subject,
  issuer,
  workspaceId,
  business,
  reference,
}: {
  requestId: string;
  subject: string;
  issuer: string;
  /** The business the request belongs to, from the person's own list; without it the full help form is offered instead. */
  workspaceId?: string;
  business?: string;
  reference?: string;
}) {
  const { detail } = useRoomDetail(requestId, subject, issuer);
  const [catalogue, setCatalogue] = useState<CatalogueResult | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [done, setDone] = useState<ServiceRequestSummary | null>(null);
  const pending = useRef<Record<string, unknown> | null>(null);
  const doneNote = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const result = await callServiceApi<CatalogueResult>(
        { subject, issuer },
        { scope: 'catalogue' },
        null,
        validCatalogue,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (!result.ok) {
        setState('failed');
        return;
      }
      setCatalogue(result.data);
      setState('ready');
    })();
    return () => controller.abort();
  }, [subject, issuer, attempt]);

  useEffect(() => {
    if (done) doneNote.current?.focus();
  }, [done]);

  const original = detail?.original ?? null;
  const title = requestTitle(original) ?? (original?.objective?.trim() || 'your request');
  const family = classifyObjective(original?.objective);
  const options = offered
    .map((key) => catalogue?.services.find((service) => service.key === key))
    .filter((service): service is NonNullable<typeof service> => !!service);
  const preferred = family === 'UNCLASSIFIED' ? undefined : preselected[family];
  const selected =
    options.find((option) => option.key === chosen) ??
    options.find((option) => option.key === preferred) ??
    options[0] ??
    null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !selected || !workspaceId) return;
    const body = pending.current ?? {
      action: 'create',
      commandId: crypto.randomUUID(),
      workspaceId,
      contextKind: 'request',
      contextRef: requestId,
      serviceKey: selected.key,
      need: `${realCustomerInput() ? '' : 'Synthetic '}Paid local help for ${title}${reference ? ` (${reference})` : ''}`,
      preferredFrom: null,
      preferredTo: null,
      region: selected.regions[0] ?? fallbackRegion,
    };
    pending.current = body;
    setBusy(true);
    setMessage('');
    const result = await callServiceApi<ServiceRequestSummary>(
      { subject, issuer },
      null,
      body,
      (value) => typeof (value as ServiceRequestSummary | null)?.id === 'string',
    );
    setBusy(false);
    if (!result.ok) {
      // A lost answer keeps the same command id, so sending again cannot create a second request.
      if (!unconfirmed(result.status)) pending.current = null;
      setMessage(unconfirmed(result.status) ? words.unsure : words.failed);
      return;
    }
    pending.current = null;
    setDone(result.data);
  }

  return (
    <div className="room18-help" lang="en">
      <Link prefetch={false} className="room18-back" href={roomTabHref(requestId, 'overview')}>
        {words.crumb}
      </Link>
      <h1>{words.h1}</h1>
      <p className="room18-help-lead">{words.lead(title, reference, business)}</p>
      {state === 'loading' ? (
        <p role="status" aria-busy="true" className="room-note">
          …
        </p>
      ) : null}
      {state === 'failed' ? (
        <div role="alert">
          <p>{words.loadError}</p>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              setState('loading');
              setAttempt((n) => n + 1);
            }}
          >
            {words.retry}
          </button>
        </div>
      ) : null}
      {state === 'ready' && done ? (
        <div className="room18-sent" role="status">
          <p ref={doneNote} tabIndex={-1}>
            {words.sentDone}
          </p>
          <Link
            prefetch={false}
            className="button button-secondary"
            href={roomTabHref(requestId, 'overview')}
          >
            {words.open}
          </Link>
        </div>
      ) : null}
      {state === 'ready' && !done && options.length === 0 ? (
        <p className="room-note" role="status">
          {words.none}
        </p>
      ) : null}
      {state === 'ready' && !done && options.length > 0 && !workspaceId ? (
        <p className="room-note" role="status">
          {words.noBusiness}{' '}
          <Link
            prefetch={false}
            className="text-link"
            href={`/account/service-requests/new?kind=request&ref=${encodeURIComponent(requestId)}`}
          >
            {words.fullForm}
          </Link>
        </p>
      ) : null}
      {state === 'ready' && !done && options.length > 0 && workspaceId ? (
        <form onSubmit={(event) => void submit(event)}>
          <fieldset className="room18-options" disabled={busy}>
            <legend>{words.group}</legend>
            {options.map((option) => (
              <label key={option.key} className="room18-option">
                <input
                  type="radio"
                  name="service"
                  value={option.key}
                  checked={selected?.key === option.key}
                  onChange={() => {
                    setChosen(option.key);
                    pending.current = null;
                  }}
                />
                <span>
                  <b>{option.title}</b>
                  <span>{words.hints[option.key] ?? option.summary}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="room-note">{words.note}</p>
          {message ? <p role="alert">{message}</p> : null}
          <button type="submit" className="button" aria-disabled={busy}>
            {busy ? words.busy : words.send}
          </button>
        </form>
      ) : null}
    </div>
  );
}
