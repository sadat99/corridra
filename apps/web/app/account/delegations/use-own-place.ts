'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { OwnFeeStatus, OwnPlace } from '@corridra/auth/customer-programme-terms';
import {
  failureText,
  parseOwnFeeStatus,
  parseOwnPlace,
  termsApi,
  TermsError,
} from './terms-client';

export type PlaceProps = {
  subject: string;
  issuer: string;
  registrationId: string;
  /** The two reads this section already makes, handed up for the participant home. No further request is made. */
  onRead?: (registrationId: string, place: OwnPlace | null, fees: OwnFeeStatus | null) => void;
};
export type PlacePhase = 'loading' | 'ready' | 'denied' | 'unavailable' | 'failed';

/**
 * The place and recorded fee of one registration, and the commands on them (apply, accept new terms, give up). The page
 * sections that draw them (`participant-place.tsx`, the programme page) share this one reader and one writer.
 */
export function useOwnPlace({ subject, issuer, registrationId, onRead }: PlaceProps) {
  const [phase, setPhase] = useState<PlacePhase>('loading');
  const [data, setData] = useState<OwnPlace | null>(null);
  const [feeStatus, setFeeStatus] = useState<OwnFeeStatus | null>(null);
  const [profile, setProfile] = useState('');
  const [agree, setAgree] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef(true);
  const task = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intent = useRef<{ signature: string; commandId: string } | null>(null);
  const writing = useRef(false);
  const api = useRef(termsApi(subject, issuer));

  const lose = useCallback(
    (to: PlacePhase) => {
      if (timer.current) clearTimeout(timer.current);
      setData(null);
      setFeeStatus(null);
      setProfile('');
      setAgree(false);
      setConfirmCancel(false);
      intent.current = null;
      setPhase(to);
      onRead?.(registrationId, null, null);
    },
    [onRead, registrationId],
  );
  const load = useCallback(async () => {
    task.current?.abort();
    const controller = new AbortController();
    task.current = controller;
    try {
      const body = parseOwnPlace(
        await api.current.get({ view: 'place', registrationId }, controller.signal),
        registrationId,
      );
      if (controller.signal.aborted || !active.current) return;
      // The recorded-payment view is secondary: if it cannot be read the place still shows, without it.
      let status: OwnFeeStatus | null = null;
      if (body.terms?.feesApply) {
        try {
          status = parseOwnFeeStatus(
            await api.current.get({ view: 'fees', registrationId }, controller.signal),
            registrationId,
          );
        } catch (e) {
          if (controller.signal.aborted || !active.current) return;
          if (e instanceof TermsError && e.kind === 'denied') throw e;
        }
        if (controller.signal.aborted || !active.current) return;
      }
      setData(body);
      setFeeStatus(status);
      setPhase('ready');
      onRead?.(registrationId, body, status);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(
        () => lose('failed'),
        Math.max(Date.parse(body.expiresAt) - Date.now(), 1000),
      );
    } catch (e) {
      if (controller.signal.aborted || !active.current) return;
      if (e instanceof TermsError && e.kind === 'denied') lose('denied');
      else if (e instanceof TermsError && e.kind === 'unavailable') lose('unavailable');
      else lose('failed');
    }
  }, [lose, onRead, registrationId]);
  useEffect(() => {
    active.current = true;
    void Promise.resolve().then(() => {
      if (active.current) void load();
    });
    return () => {
      active.current = false;
      task.current?.abort();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load]);

  async function send(input: Record<string, unknown>, message: string) {
    if (writing.current) return;
    const signature = JSON.stringify(input);
    if (intent.current?.signature !== signature)
      intent.current = { signature, commandId: crypto.randomUUID() };
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await api.current.post('enrol', {
        commandId: intent.current.commandId,
        registrationId,
        acknowledged: true,
        ...input,
      });
      intent.current = null;
      setNotice(message);
      setAgree(false);
      setConfirmCancel(false);
      await load();
    } catch (e) {
      if (e instanceof TermsError && e.kind === 'denied') lose('denied');
      else setError(failureText(e));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  const status = data?.enrolment.status ?? 'NOT_APPLIED';
  const canApply = status === 'NOT_APPLIED' || status === 'NOT_ELIGIBLE' || status === 'CANCELLED';
  const full = !!data && !data.placesAvailable && !data.waitlist;
  const needsTerms = !!data?.terms;
  // Matches the database: criteria with every list empty and no minimum accept anyone, so no profile is needed.
  const needsProfile =
    !!data?.criteria &&
    (data.criteria.roles.length > 0 ||
      data.criteria.sectors.length > 0 ||
      data.criteria.countries.length > 0 ||
      data.criteria.sizeBands.length > 0 ||
      data.criteria.minProfileFields > 0);
  const applyReady =
    !!data && !busy && !full && (!needsTerms || agree) && (!needsProfile || profile !== '');
  const c = data?.criteria;
  return {
    phase,
    data,
    feeStatus,
    profile,
    setProfile,
    agree,
    setAgree,
    confirmCancel,
    setConfirmCancel,
    error,
    notice,
    busy,
    load,
    send,
    status,
    canApply,
    full,
    needsTerms,
    needsProfile,
    applyReady,
    c,
  };
}
export type OwnPlaceState = ReturnType<typeof useOwnPlace>;
