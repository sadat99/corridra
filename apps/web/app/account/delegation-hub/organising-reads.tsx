'use client';
// The reads an Organising card is grouped from (owner, 6 Dec 2026): that programme's own people read, projection and
// application counts, the same three the Programme Room makes (`useParticipantView`, `useProgrammeGlance`,
// `useApplicationRead`). They are made for the cards the list shows (each group's top two, and the ones See All opened),
// at most three programmes at a time, so a long list never reads everything at once. Only counts and the projection
// are kept, never the people lists. What is kept is dropped when it expires, as the room drops it, and everything is
// dropped while the page is hidden. A programme whose reads failed claims nothing and offers Try Again.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { boardingCounts, type ProgrammeGlanceSource } from '../../../lib/programme-room';
import { useParticipantView } from '../delegations/participant-client';
import { useApplicationRead } from '../delegations/programme-page-client';
import { useProgrammeGlance } from '../delegations/programme-projections';
import type { OrganisingReads } from './organising-model';

/** How many programmes are read at the same time. */
export const readSlots = 3;
/** A read is renewed this long before it expires, while its card is still shown, so the card does not flicker. */
const renewBefore = 5000;
/** How long counts stay valid when the read gave no deadline of its own. */
const fallbackLife = 60000;

export type ReadItem = { key: string; workspaceId: string; programmeId: string };
export type ReadFlags = { projectionsOn: boolean; pagesOn: boolean };
type Kept = { reads: OrganisingReads; until: number };
type Outcome = { reads: OrganisingReads; until: number } | 'failed';

const noop = () => {};
const msUntil = (moment: number) => moment - Date.now();

/** Reads one programme, reports once, and draws nothing. It is mounted only while it holds one of the slots. */
function CardReader({
  item,
  subject,
  issuer,
  flags,
  onSettled,
}: {
  item: ReadItem;
  subject: string;
  issuer: string;
  flags: ReadFlags;
  onSettled: (key: string, outcome: Outcome) => void;
}) {
  const scope = { subject, issuer, workspaceId: item.workspaceId, programmeId: item.programmeId };
  const people = useParticipantView(scope, noop);
  const {
    host,
    data: glanceData,
    notice: glanceNotice,
  } = useProgrammeGlance({ subject, issuer }, item.workspaceId, item.programmeId);
  const applications = useApplicationRead(scope, flags.pagesOn && people.status === 'ready', 0);
  const { key } = item;
  const { status, data, validUntil } = people;
  const done = useRef(false);
  useEffect(() => {
    // One report per reader. A new read of the same programme is a new reader (the list keys it by attempt).
    if (done.current) return;
    const report = (outcome: Outcome) => {
      done.current = true;
      onSettled(key, outcome);
    };
    if (status === 'loading') return;
    if (status !== 'ready' || !data) return report('failed');
    if (flags.projectionsOn && !glanceData) {
      // Not answered yet: wait. A notice with no data is an answer that failed.
      if (glanceNotice) report('failed');
      return;
    }
    if (flags.pagesOn && !applications.settled) return;
    if (flags.pagesOn && !applications.counts) return report('failed');
    const counts = boardingCounts({
      invitations: data.invitations,
      registrations: data.registrations,
      moreInvitations: !!data.nextInvitationAfter,
      moreRegistrations: !!data.nextRegistrationAfter,
    });
    const projection = flags.projectionsOn
      ? (glanceData as unknown as ProgrammeGlanceSource)
      : null;
    const ends = [
      validUntil ?? Date.now() + fallbackLife,
      ...(glanceData ? [Date.parse(glanceData.expiresAt)] : []),
    ].filter((value) => Number.isFinite(value));
    report({
      reads: { counts, projection, applications: flags.pagesOn ? applications.counts : null },
      until: Math.min(...ends),
    });
  }, [key, status, data, validUntil, glanceData, glanceNotice, applications, flags, onSettled]);
  // The projection read starts when this anchor is in view. A hidden box that covers the viewport always is, so the
  // read does not wait for a scroll; the page being hidden still stops it.
  return flags.projectionsOn ? (
    <span ref={host} className="deleg18-reader" aria-hidden="true" />
  ) : null;
}

/**
 * The reads of the programmes the list shows, by row key: absent until they arrive, and absent again if they fail, if
 * the page is hidden or when they expire. `pick` names the programmes the list draws, in the order it draws them, once
 * it knows which are checked (the groups decide which cards are drawn); the first three that still need a read are read.
 */
export function useOrganisingReads(
  pick: (
    reads: Record<string, OrganisingReads | undefined>,
    failed: ReadonlySet<string>,
  ) => readonly ReadItem[],
  enabled: boolean,
  subject: string,
  issuer: string,
  flags: ReadFlags,
): {
  reads: Record<string, OrganisingReads | undefined>;
  failed: ReadonlySet<string>;
  retry: (key: string) => void;
  readers: ReactNode;
} {
  const [kept, setKept] = useState<Record<string, Kept | undefined>>({});
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const [renewing, setRenewing] = useState<ReadonlySet<string>>(new Set());
  const [attempt, setAttempt] = useState<Record<string, number>>({});
  const [hidden, setHidden] = useState(false);

  // A hidden page keeps nothing: what was read is dropped and the cards are checked again when it is shown.
  useEffect(() => {
    const sync = () => {
      setHidden(document.hidden);
      if (!document.hidden) return;
      setKept({});
      setFailed(new Set());
      setRenewing(new Set());
    };
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  const reads: Record<string, OrganisingReads | undefined> = {};
  for (const [key, entry] of Object.entries(kept)) if (entry) reads[key] = entry.reads;
  const shown = pick(reads, failed);
  // Drop each read when it expires; while its card is shown, read it again a little earlier so the card stays put.
  const shownSignature = shown.map((item) => item.key).join('|');
  useEffect(() => {
    const shownKeys = new Set(shownSignature ? shownSignature.split('|') : []);
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const [key, entry] of Object.entries(kept)) {
      if (!entry) continue;
      const left = msUntil(entry.until);
      timers.push(
        setTimeout(
          () =>
            setKept((all) => {
              if (all[key]?.until !== entry.until) return all;
              const rest = { ...all };
              delete rest[key];
              return rest;
            }),
          Math.max(0, left),
        ),
      );
      if (shownKeys.has(key))
        timers.push(
          setTimeout(
            () => setRenewing((all) => new Set(all).add(key)),
            Math.max(0, left - renewBefore),
          ),
        );
    }
    return () => timers.forEach(clearTimeout);
  }, [kept, shownSignature]);

  const onSettled = useCallback((key: string, outcome: Outcome) => {
    setRenewing((all) => {
      if (!all.has(key)) return all;
      const next = new Set(all);
      next.delete(key);
      return next;
    });
    if (outcome === 'failed') {
      setFailed((all) => new Set(all).add(key));
      // A failed renewal leaves the old read to expire on its own.
      return;
    }
    setKept((all) => ({ ...all, [key]: outcome }));
  }, []);
  const retry = useCallback((key: string) => {
    setFailed((all) => {
      const next = new Set(all);
      next.delete(key);
      return next;
    });
    setAttempt((all) => ({ ...all, [key]: (all[key] ?? 0) + 1 }));
  }, []);

  const wanted = enabled && !hidden;
  const queue = wanted
    ? [
        ...shown.filter((item) => !kept[item.key] && !failed.has(item.key)),
        ...shown.filter((item) => kept[item.key] && renewing.has(item.key)),
      ].slice(0, readSlots)
    : [];
  const readers = queue.map((item) => (
    <CardReader
      key={`${item.key}:${attempt[item.key] ?? 0}`}
      item={item}
      subject={subject}
      issuer={issuer}
      flags={flags}
      onSettled={onSettled}
    />
  ));
  return { reads, failed, retry, readers };
}
