'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Dialog } from '../../../../components/ux/dialog';
import { formatDate } from '../../../../lib/ux/format';
import { v18RoomWords } from '../../../../lib/ux/account-v18-words';

// Counted in characters, the way the database counts them, not in UTF-16 units.
const reasonLength = (value: string) => [...value.trim()].length;
const minReason = 10;
const maxReason = 500;
const endpoint = '/api/customer-request-withdrawals';

export type Withdrawal = {
  /** The withdrawal command says it is open: only then is Withdraw or Undo offered. */
  open: boolean;
  withdrawn: boolean;
  /** When the withdrawal was recorded, from the person's own list. */
  at: string | null;
};
export type WithdrawalResult = { ok: true } | { ok: false; message: string };

const words = v18RoomWords.sheet;

/**
 * The withdrawal state of one request and the two commands the requests list already uses (`/api/customer-request-
 * withdrawals`): withdraw with a reason of 10 to 500 characters, and take it back. Nothing is offered unless that
 * command says it is open. One command id per decision, kept until the answer is confirmed, so a retry cannot repeat it.
 */
export function useRoomWithdrawal(requestId: string, subject: string, issuer: string) {
  const [state, setState] = useState<Withdrawal>({ open: false, withdrawn: false, at: null });
  const commands = useRef<{ withdraw: string | null; restore: string | null }>({
    withdraw: null,
    restore: null,
  });
  const working = useRef(false);

  useEffect(() => {
    const pending = new AbortController();
    void (async () => {
      try {
        const response = await fetch(endpoint, {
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
          items?: { requestId?: unknown; at?: unknown }[];
        };
        const mine = (Array.isArray(value.items) ? value.items : []).find(
          (item) => item.requestId === requestId,
        );
        setState({
          open: value.open === true,
          withdrawn: !!mine,
          at: typeof mine?.at === 'string' ? mine.at : null,
        });
      } catch {
        // Anything that goes wrong leaves the page as it was, with no withdraw action.
      }
    })();
    return () => pending.abort();
  }, [requestId, subject, issuer]);

  const send = useCallback(
    async (action: 'withdraw' | 'restore', reason?: string): Promise<WithdrawalResult> => {
      if (working.current) return { ok: false, message: words.failed };
      if (typeof crypto.randomUUID !== 'function')
        return { ok: false, message: 'Use a current browser to change this securely.' };
      commands.current[action] ??= crypto.randomUUID();
      working.current = true;
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            'x-corridra-customer-subject': subject,
            'x-corridra-customer-issuer': issuer,
          },
          body: JSON.stringify({
            action,
            requestId,
            commandId: commands.current[action],
            ...(action === 'withdraw' ? { reason: reason?.trim() } : {}),
          }),
        });
        const data: { withdrawn?: unknown; reason?: unknown } | null = await response
          .json()
          .catch(() => null);
        if (!response.ok || typeof data?.withdrawn !== 'boolean')
          return {
            ok: false,
            message:
              response.status === 403
                ? words.denied
                : response.status === 400
                  ? words.checkReason
                  : words.failed,
          };
        if (data.reason === 'closed' || data.reason === 'not-withdrawable')
          return {
            ok: false,
            message: data.reason === 'closed' ? words.closed : words.notWithdrawable,
          };
        commands.current[action] = null;
        setState((now) => ({
          ...now,
          withdrawn: data.withdrawn as boolean,
          at: data.withdrawn ? new Date().toISOString() : null,
        }));
        return { ok: true };
      } catch {
        return { ok: false, message: words.unreachable };
      } finally {
        working.current = false;
      }
    },
    [requestId, subject, issuer],
  );

  return {
    state,
    withdraw: (reason: string) => send('withdraw', reason),
    undo: () => send('restore'),
  };
}

/**
 * The Withdraw sheet (canvas): a bottom sheet on a phone and a centred sheet from 640 px, on the shared dialog (Escape and
 * the dimmed area close it, focus starts in the reason and returns to the button that opened it). It asks for a reason of
 * 10 to 500 characters, says why Withdraw Request is greyed, and says the team will read the reason only while the
 * message module says it does (`reasonShared`, ADR-098).
 */
function WithdrawSheet({
  open,
  onClose,
  reasonShared,
  onWithdraw,
}: {
  open: boolean;
  onClose: () => void;
  reasonShared: boolean;
  onWithdraw: (reason: string) => Promise<WithdrawalResult>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = useId();
  const hint = useId();
  const length = reasonLength(reason);
  const problem = length < minReason ? words.short : length > maxReason ? words.long : '';

  async function submit() {
    if (busy || problem) return;
    setBusy(true);
    setError('');
    const result = await onWithdraw(reason);
    setBusy(false);
    if (result.ok) {
      setReason('');
      onClose();
    } else setError(result.message);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={words.title}
      closeLabel="Close"
      locked={busy}
      returnFocusTo={() => document.getElementById('room18-undo')}
    >
      <form
        className="room18-sheet"
        lang="en"
        dir="ltr"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <p>{words.body}</p>
        {reasonShared ? <p className="room18-sheet-note">{words.reasonShared}</p> : null}
        <label htmlFor={field}>{words.label}</label>
        <textarea
          id={field}
          data-autofocus
          rows={4}
          value={reason}
          aria-describedby={hint}
          onChange={(event) => setReason(event.target.value)}
        />
        <p className="room18-sheet-count" id={hint}>
          <span>{words.count(length)}</span>
          {problem ? <span> · {problem}</span> : null}
        </p>
        {error ? <p role="alert">{error}</p> : null}
        <div className="room18-sheet-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            {words.keep}
          </button>
          <button
            type="submit"
            className="button room18-danger"
            aria-disabled={busy || problem !== ''}
          >
            {busy ? words.busy : words.withdraw}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/**
 * Details, "Withdraw this request" (canvas): the Withdraw button opens the sheet, and once withdrawn the card says when and
 * offers Undo Withdrawal. Nothing is drawn unless the command is open or the request is already withdrawn.
 */
export function RoomWithdrawCard({
  withdrawal,
  reasonShared,
  onWithdraw,
  onUndo,
  undoing,
}: {
  withdrawal: Withdrawal;
  reasonShared: boolean;
  onWithdraw: (reason: string) => Promise<WithdrawalResult>;
  onUndo: () => void;
  undoing: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const copy = v18RoomWords.details;
  if (!withdrawal.open && !withdrawal.withdrawn) return null;
  return (
    <section className="room18-card" aria-labelledby="room18-withdraw" lang="en">
      <h3 id="room18-withdraw">{copy.withdrawHeading}</h3>
      {withdrawal.withdrawn ? (
        <>
          <p className="room-note">
            {copy.withdrawnOn(withdrawal.at ? formatDate(withdrawal.at) : '')}
          </p>
          {withdrawal.open ? (
            <button
              type="button"
              id="room18-undo"
              className="button button-secondary"
              aria-disabled={undoing}
              onClick={onUndo}
            >
              {copy.undo}
            </button>
          ) : null}
        </>
      ) : (
        <>
          <p className="room-note">{copy.withdrawBody}</p>
          <button
            type="button"
            className="button button-secondary room18-danger-outline"
            onClick={() => setAsking(true)}
          >
            {copy.withdrawAction}
          </button>
          <WithdrawSheet
            open={asking}
            onClose={() => setAsking(false)}
            reasonShared={reasonShared}
            onWithdraw={onWithdraw}
          />
        </>
      )}
    </section>
  );
}
