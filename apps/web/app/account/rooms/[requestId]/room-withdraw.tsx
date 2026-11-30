'use client';

import { useEffect, useId, useRef, useState } from 'react';

// Counted in characters, the way the database counts them, not in UTF-16 units.
const reasonLength = (value: string) => [...value.trim()].length;
const minReason = 10;
const maxReason = 500;

/**
 * Withdraw request, in the header of one request (canvas Home_V18_Account). It uses the withdrawal command the
 * requests list already uses (`/api/customer-request-withdrawals`): nothing is offered unless that command says
 * it is open, a reason of 10 to 500 characters is needed, and a withdrawn request can be restored from My Work.
 */
export function RoomWithdraw({
  requestId,
  subject,
  issuer,
  outlined = false,
}: {
  requestId: string;
  subject: string;
  issuer: string;
  /** Customer account v18 (canvas artboard 3): the action is an outlined pill button in the header, not a text link. */
  outlined?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState<{ text: string; alert: boolean } | null>(null);
  const [done, setDone] = useState(false);
  const command = useRef<string | null>(null);
  const field = useId();

  useEffect(() => {
    const pending = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/customer-request-withdrawals', {
          cache: 'no-store',
          signal: pending.signal,
          headers: {
            'x-corridra-customer-subject': subject,
            'x-corridra-customer-issuer': issuer,
          },
        });
        if (!response.ok) return;
        const value = (await response.json()) as {
          open?: unknown;
          items?: { requestId?: unknown }[];
        };
        const gone = (Array.isArray(value.items) ? value.items : []).some(
          (item) => item.requestId === requestId,
        );
        if (value.open === true) {
          setOpen(true);
          setDone(gone);
        }
      } catch {
        // Anything that goes wrong leaves the page as it was, with no withdraw action.
      }
    })();
    return () => pending.abort();
  }, [requestId, subject, issuer]);

  async function send() {
    if (working) return;
    const length = reasonLength(reason);
    if (length < minReason || length > maxReason) {
      setNote({ text: 'Check the reason: it needs 10 to 500 characters.', alert: true });
      return;
    }
    if (typeof crypto.randomUUID !== 'function') {
      setNote({ text: 'Use a current browser to change this securely.', alert: true });
      return;
    }
    command.current ??= crypto.randomUUID();
    setWorking(true);
    setNote(null);
    try {
      const response = await fetch('/api/customer-request-withdrawals', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'x-corridra-customer-subject': subject,
          'x-corridra-customer-issuer': issuer,
        },
        body: JSON.stringify({
          action: 'withdraw',
          requestId,
          commandId: command.current,
          reason: reason.trim(),
        }),
      });
      const data: { withdrawn?: unknown; reason?: unknown } | null = await response
        .json()
        .catch(() => null);
      if (!response.ok || typeof data?.withdrawn !== 'boolean') {
        setNote({
          text:
            response.status === 403
              ? 'This request is not available to change.'
              : response.status === 400
                ? 'Check the reason: it needs 10 to 500 characters.'
                : 'The change was not confirmed. Try the same request again.',
          alert: true,
        });
        return;
      }
      if (data.reason === 'closed' || data.reason === 'not-withdrawable') {
        setNote({
          text:
            data.reason === 'closed'
              ? 'Withdrawing requests is not open yet.'
              : 'This request is closed, so there is nothing left to withdraw.',
          alert: true,
        });
        return;
      }
      command.current = null;
      setDone(data.withdrawn);
      setAsking(false);
      setNote({
        text: 'Request withdrawn. You can restore it from My Work, Withdrawn.',
        alert: false,
      });
    } catch {
      setNote({ text: 'We could not reach Corridra. Try the same request again.', alert: true });
    } finally {
      setWorking(false);
    }
  }

  if (!open) return null;
  return (
    <div
      className={outlined ? 'room-withdraw room18-withdraw' : 'room-withdraw'}
      lang="en"
      dir="ltr"
    >
      {done ? (
        <p role="status">
          {note?.text ?? 'This request is withdrawn. You can restore it from My Work, Withdrawn.'}
        </p>
      ) : asking ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <label htmlFor={field}>Why are you withdrawing this request?</label>
          <textarea
            id={field}
            value={reason}
            rows={3}
            maxLength={maxReason * 2}
            onChange={(event) => setReason(event.target.value)}
          />
          <p>The Corridra team stops work on it. You can restore it later.</p>
          <button type="submit" className="button button-primary" disabled={working}>
            Withdraw Request
          </button>{' '}
          <button type="button" className="text-link" onClick={() => setAsking(false)}>
            Keep the Request
          </button>
          {note ? <p role={note.alert ? 'alert' : 'status'}>{note.text}</p> : null}
        </form>
      ) : (
        <button
          type="button"
          className={outlined ? 'button button-secondary' : 'text-link'}
          onClick={() => setAsking(true)}
        >
          Withdraw Request
        </button>
      )}
    </div>
  );
}
