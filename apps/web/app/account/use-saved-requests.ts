'use client';
// The reads and commands behind a person's saved requests (the private-request list, the withdrawal list and the one
// withdraw and restore command), as one hook. Moved unchanged from customer-requests.tsx so the one My Work list and the
// earlier Saved requests section run the same rules: the same reads, headers and payloads, one command id per decision, and
// Withdraw offered only where `canWithdraw` says so. The hook draws nothing.
import { customerProvenanceAllowed } from '@corridra/domain/customer-input-mode';
import { useCallback, useEffect, useRef, useState } from 'react';
import { limitWords, notReachedWords } from '../../lib/account-limit';
import { customerStatusLabel } from '../../lib/ux/customer-road';
import { formatDateTime } from '../../lib/ux/format';

export type RequestRow = {
  id: string;
  workspaceId: string;
  createdAt: string;
  synthetic: boolean;
  available: boolean;
  /** Set when the person withdrew the request; absent where the withdrawal module is not installed. */
  withdrawn?: boolean;
  /** CQ-23: the objective and market the customer chose, for example "Sell in Spain". */
  title?: string;
  progress: null | {
    status: string;
    receivedAt: string;
    replies: { body: string; createdAt: string }[];
  };
};
type Page = { requests: RequestRow[]; nextAfter: string | null; synthetic: boolean };
export type SavedStatus = 'loading' | 'ready' | 'denied' | 'unavailable' | 'failed';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function date(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}
function row(value: unknown, statuses: readonly string[]): value is RequestRow {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<RequestRow>;
  if (
    typeof r.id !== 'string' ||
    !uuid.test(r.id) ||
    typeof r.workspaceId !== 'string' ||
    !uuid.test(r.workspaceId) ||
    !date(r.createdAt) ||
    !customerProvenanceAllowed(r.synthetic)
  )
    return false;
  if (r.available === false) return r.progress === null;
  if (
    r.available !== true ||
    !r.progress ||
    typeof r.progress.status !== 'string' ||
    !statuses.includes(r.progress.status) ||
    !date(r.progress.receivedAt) ||
    !Array.isArray(r.progress.replies)
  )
    return false;
  return r.progress.replies.every(
    (reply) => reply && typeof reply.body === 'string' && date(reply.createdAt),
  );
}
async function fetchPage(
  subject: string,
  issuer: string,
  signal: AbortSignal,
  statuses: readonly string[],
  after?: string,
): Promise<Page> {
  const response = await fetch(
    '/api/customer-requests' + (after ? '?after=' + encodeURIComponent(after) : ''),
    {
      cache: 'no-store',
      signal,
      headers: { 'x-corridra-customer-subject': subject, 'x-corridra-customer-issuer': issuer },
    },
  );
  if (!response.ok)
    throw new Error(
      response.status === 401 || response.status === 403 || response.status === 409
        ? 'denied'
        : response.status === 503
          ? 'unavailable'
          : 'failed',
    );
  const value: unknown = await response.json();
  if (!value || typeof value !== 'object') throw new Error('failed');
  const page = value as Partial<Page>;
  if (
    !customerProvenanceAllowed(page.synthetic) ||
    !Array.isArray(page.requests) ||
    !page.requests.every((value) => row(value, statuses)) ||
    !(page.nextAfter === null || (typeof page.nextAfter === 'string' && uuid.test(page.nextAfter)))
  )
    throw new Error('failed');
  return page as Page;
}
export type Withdrawals = {
  open: boolean;
  reasons: Record<string, { at: string; reason: string }>;
};
const noWithdrawals: Withdrawals = { open: false, reasons: {} };
/** What withdrawing offers. Anything that goes wrong here leaves the list as it was, with no withdraw action. */
async function fetchWithdrawals(
  subject: string,
  issuer: string,
  signal: AbortSignal,
): Promise<Withdrawals> {
  try {
    const response = await fetch('/api/customer-request-withdrawals', {
      cache: 'no-store',
      signal,
      headers: { 'x-corridra-customer-subject': subject, 'x-corridra-customer-issuer': issuer },
    });
    if (!response.ok) return noWithdrawals;
    const value = (await response.json()) as {
      open?: unknown;
      items?: { requestId?: unknown; at?: unknown; reason?: unknown }[];
    };
    const reasons: Withdrawals['reasons'] = {};
    for (const item of Array.isArray(value.items) ? value.items : [])
      if (typeof item.requestId === 'string' && typeof item.reason === 'string' && date(item.at))
        reasons[item.requestId] = { at: item.at, reason: item.reason };
    return { open: value.open === true, reasons };
  } catch {
    return noWithdrawals;
  }
}
// Counted in characters, the way the database counts them, not in UTF-16 units.
export const reasonLength = (value: string) => [...value.trim()].length;
export const savedTime = (value: string) => formatDateTime(value);
export const savedTitle = (request: RequestRow) =>
  request.title ?? 'Request sent ' + savedTime(request.createdAt);
/** The status words a saved request shows: where its progress is still available, else none. */
export const savedStatusWords = (request: RequestRow) =>
  request.available && request.progress
    ? customerStatusLabel(request.progress.status, true).label
    : '';
/**
 * The one rule for offering Withdraw Request: withdrawing is open, the request's progress is still available and it is not
 * finished or cancelled. A withdrawn request is offered Restore Request instead, whenever it is withdrawn.
 */
export const canWithdraw = (wd: Withdrawals, request: RequestRow) =>
  request.withdrawn !== true &&
  wd.open &&
  request.available &&
  request.progress?.status !== 'CLOSED' &&
  request.progress?.status !== 'CANCELLED';

export type SavedNote = { id: string; text: string; alert?: boolean };

export function useSavedRequests({
  subject,
  issuer,
  statuses,
}: {
  subject: string;
  issuer: string;
  statuses: readonly string[];
}) {
  const [status, setStatus] = useState<SavedStatus>('loading');
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [nextAfter, setNextAfter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const [wd, setWd] = useState<Withdrawals>(noWithdrawals);
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState<SavedNote | null>(null);
  const [undo, setUndo] = useState<{ id: string; title: string } | null>(null);
  // One command id per decision, so a lost answer is retried as the same request.
  const commands = useRef(new Map<string, string>());
  const failed = useCallback((error: unknown) => {
    setRequests([]);
    setNextAfter(null);
    setStatus(
      error instanceof Error && ['denied', 'unavailable'].includes(error.message)
        ? (error.message as SavedStatus)
        : 'failed',
    );
  }, []);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    function read() {
      controller.current?.abort();
      const pending = new AbortController();
      controller.current = pending;
      void fetchPage(subject, issuer, pending.signal, statuses)
        .then((page) => {
          if (pending.signal.aborted) return;
          setRequests(page.requests);
          setNextAfter(page.nextAfter);
          setStatus('ready');
        })
        .catch((error) => {
          if (!pending.signal.aborted) failed(error);
        });
    }
    function clear() {
      controller.current?.abort();
      setRequests([]);
      setNextAfter(null);
      setBusy(false);
      setStatus('loading');
    }
    function show(event: PageTransitionEvent) {
      if (event.persisted) {
        clear();
        read();
      }
    }
    function visibility() {
      if (document.visibilityState === 'hidden') clear();
      else read();
    }
    read();
    window.addEventListener('pagehide', clear);
    window.addEventListener('pageshow', show);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      controller.current?.abort();
      window.removeEventListener('pagehide', clear);
      window.removeEventListener('pageshow', show);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [subject, issuer, statuses, failed, turn]);
  useEffect(() => {
    if (status !== 'ready') return;
    const pending = new AbortController();
    void fetchWithdrawals(subject, issuer, pending.signal).then((value) => {
      if (!pending.signal.aborted) setWd(value);
    });
    return () => pending.abort();
  }, [status, subject, issuer]);
  // The undo offer lasts ten seconds; restoring stays possible from Withdrawn after that.
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 10_000);
    return () => clearTimeout(timer);
  }, [undo]);
  async function decide(request: RequestRow, withdraw: boolean, why = '') {
    if (working) return false;
    if (typeof crypto.randomUUID !== 'function') {
      setNote({
        id: request.id,
        text: 'Use a current browser to change this securely.',
        alert: true,
      });
      return false;
    }
    const key = `${request.id}:${withdraw}`;
    const commandId = commands.current.get(key) ?? crypto.randomUUID();
    commands.current.set(key, commandId);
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
        body: JSON.stringify(
          withdraw
            ? { action: 'withdraw', requestId: request.id, commandId, reason: why.trim() }
            : { action: 'restore', requestId: request.id, commandId },
        ),
      });
      const data: { withdrawn?: unknown; reason?: unknown } | null = await response
        .json()
        .catch(() => null);
      if (!response.ok || typeof data?.withdrawn !== 'boolean') {
        setNote({
          id: request.id,
          alert: true,
          text:
            response.status === 429
              ? limitWords
              : response.status === 403
                ? 'This request is not available to change.'
                : response.status === 400
                  ? 'Check the reason: it needs 10 to 500 characters.'
                  : response.status === 503
                    ? 'Withdrawing a request is unavailable right now.'
                    : 'The change was not confirmed. Try the same request again.',
        });
        return false;
      }
      if (data.reason === 'closed' || data.reason === 'not-withdrawable') {
        setNote({
          id: request.id,
          alert: true,
          text:
            data.reason === 'closed'
              ? 'Withdrawing requests is not open yet.'
              : 'This request is closed, so there is nothing left to withdraw.',
        });
        return false;
      }
      commands.current.delete(key);
      const now = new Date().toISOString();
      setRequests((all) =>
        all.map((one) =>
          one.id === request.id ? { ...one, withdrawn: data.withdrawn as boolean } : one,
        ),
      );
      setWd((value) => {
        const reasons = { ...value.reasons };
        if (withdraw) reasons[request.id] = { at: now, reason: why.trim() };
        else delete reasons[request.id];
        return { ...value, reasons };
      });
      if (withdraw) setUndo({ id: request.id, title: savedTitle(request) });
      else {
        setUndo(null);
        setNote({ id: request.id, text: 'Request restored.' });
      }
      return true;
    } catch {
      setNote({ id: request.id, alert: true, text: notReachedWords });
      return false;
    } finally {
      setWorking(false);
    }
  }
  async function load(after?: string) {
    if (busy) return;
    controller.current?.abort();
    const pending = new AbortController();
    controller.current = pending;
    setBusy(true);
    try {
      const page = await fetchPage(subject, issuer, pending.signal, statuses, after);
      if (pending.signal.aborted) return;
      setRequests((previous) =>
        after
          ? [
              ...previous,
              ...page.requests.filter((item) => !previous.some((old) => old.id === item.id)),
            ]
          : page.requests,
      );
      setNextAfter(page.nextAfter);
      setStatus('ready');
    } catch (error) {
      if (!pending.signal.aborted) failed(error);
    } finally {
      if (!pending.signal.aborted) setBusy(false);
    }
  }
  /** Reads the first page again (Try Again): the list shows it is loading, then what the read says. */
  const retry = useCallback(() => {
    setStatus('loading');
    setTurn((count) => count + 1);
  }, []);
  return {
    status,
    requests,
    nextAfter,
    busy,
    wd,
    working,
    note,
    setNote,
    undo,
    setUndo,
    decide,
    load,
    retry,
  };
}
