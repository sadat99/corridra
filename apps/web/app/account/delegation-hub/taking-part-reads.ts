'use client';
// The two reads a registration's step comes from (its place, then the recorded fee where the terms say fees apply), as
// the Taking part list and card already made them. One function for both, so the list groups on exactly what the card said.
import { useEffect, useState } from 'react';
import type { OwnFeeStatus, OwnPlace } from '@corridra/auth/customer-programme-terms';
import {
  parseOwnFeeStatus,
  parseOwnPlace,
  termsApi,
  TermsError,
} from '../delegations/terms-client';
import type { Reads } from './taking-part-model';

/** The registration's id, from its row key (`registration:<id>`). */
export const registrationIdOf = (key: string) => key.slice('registration:'.length);

export async function readRegistration(
  api: ReturnType<typeof termsApi>,
  id: string,
  signal: AbortSignal,
): Promise<Reads> {
  const place: OwnPlace = parseOwnPlace(
    await api.get({ view: 'place', registrationId: id }, signal),
    id,
  );
  let fees: OwnFeeStatus | null = null;
  if (place.terms?.feesApply) {
    try {
      fees = parseOwnFeeStatus(await api.get({ view: 'fees', registrationId: id }, signal), id);
    } catch (error) {
      if (error instanceof TermsError && error.kind === 'denied') throw error;
    }
  }
  return { place, fees };
}

/** The reads of each registration, by row key: absent until they arrive, and absent again if they fail or are off. */
export function useRegistrationReads(
  keys: readonly string[],
  enabled: boolean,
  subject: string,
  issuer: string,
): Record<string, Reads | undefined> {
  const [reads, setReads] = useState<Record<string, Reads | undefined>>({});
  const signature = keys.join('|');
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const api = termsApi(subject, issuer);
    for (const key of signature ? signature.split('|') : []) {
      readRegistration(api, registrationIdOf(key), controller.signal)
        .then((read) => {
          if (!controller.signal.aborted) setReads((all) => ({ ...all, [key]: read }));
        })
        .catch(() => {
          if (!controller.signal.aborted) setReads((all) => ({ ...all, [key]: undefined }));
        });
    }
    return () => controller.abort();
  }, [signature, enabled, subject, issuer]);
  return reads;
}
