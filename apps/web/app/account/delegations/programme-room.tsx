'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CorridraIcon } from '../../../components/corridra-icon';
import { mrLabels } from '../../../components/mr/labels';
import {
  boardingCounts,
  boardingLine,
  meetingCoverage,
  programmeChecklist,
  programmeAttention,
  programmeDecisions,
  programmeFacts,
  programmeGlance,
  programmeNextStep,
  programmeRoadSteps,
  programmeStage,
  roomGroups,
  roomViewLabels,
  type ApplicationCounts,
  type BoardingCounts,
  type ChecklistTerms,
  type DecisionTarget,
  type ProgrammeGlanceSource,
  type RoomGroupKey,
  type RoomLensKey,
  type RoomMemberKey,
  type ChecklistFact,
} from '../../../lib/programme-room';
import { useParticipantView, type ParticipantScope } from './participant-client';
import { useChecklistTerms } from './programme-checklist';
import { programmeChanged } from './programme-reads';
import { RoomV2Provider, useTaskSlots } from './programme-room-context';
import { useApplicationCounts } from './programme-page-client';
import { useProgrammeGlance } from './programme-projections';
import { ProgrammeStageRow } from './programme-stage-v18';
import {
  landingStage,
  programmeStageLine,
  roomStages,
  sectionDomId,
  sectionOfAddress,
  stageNext,
  stageOfAddress,
  stageTiles,
  type RoomSectionKey,
  type RoomStageKey,
  type StageReads,
} from '../../../lib/programme-stages';
import { StageCard } from './programme-stage-sections';
import { ProjectionReader, RoomStages, type HeardProjection } from './programme-stages';
import { v18ProgrammeRoomWords } from '../../../lib/ux/account-v18-words';

// The Programme Room (Lane 10; the Organise work room, owner-approved mockups of 5 Nov 2026): one programme in
// one place. Its styles come from programme-room-styles.tsx, which the page mounts with the switch, so this file
// (and the delegation screens that import it) imports no stylesheet of its own. It wraps panels that already
// exist and changes none of them: the same components, the same props, the same data. Each view mounts its
// panel the first time it is opened and keeps it mounted afterwards, so anything typed in a panel is still
// there when the person comes back to it. The room reads nothing the participants panel and the programme
// projection do not already read, and shows only counts and states, never a participant's own answers.
type LensKey =
  | RoomLensKey
  | RoomMemberKey
  | RoomSectionKey
  | 'companies'
  | 'agenda'
  | 'results'
  | 'page'
  | 'eligibility'
  | 'applications'
  | 'reminders'
  | 'report';
export type RoomPanels = Partial<Record<LensKey, ReactNode>>;
/** A view of the room: a group of the earlier room, or a stage of the organising room. */
type ViewKey = RoomGroupKey | RoomStageKey;
/** `until`: when the read the counts came from stops being valid (epoch milliseconds), where it set a deadline. */
type Live = { counts: BoardingCounts | null; notice: string; until?: number | null };

const noop = () => {};
const nothingRead: Live = { counts: null, notice: '' };

// Where the programme stands, drawn as every room draws it (CX-06): a stage with a record is done or current,
// and any other stage is a plain grey segment with no words. CQ-85: the Invite stage still opens the People
// view, where invitations are created.
function Stage({
  counts,
  projection,
  onInvite,
  checking = false,
  v18 = false,
}: {
  counts: BoardingCounts | null;
  projection?: ProgrammeGlanceSource | null;
  onInvite?: () => void;
  /** Customer account v18: the horizontal six-segment bar the request Room draws (programme-stage-v18.tsx). */
  v18?: boolean;
  /** Before the first read answers: the six stages stand grey, unnamed for assistive technology, and the line says
   *  the room is checking. The layout is the stage's own, so nothing moves when the answer draws the real stage. */
  checking?: boolean;
}) {
  if (v18)
    return (
      <ProgrammeStageRow
        counts={counts}
        projection={projection}
        onInvite={onInvite}
        checking={checking}
      />
    );
  if (checking)
    return (
      <div className="mr-stage-wrap programme-stage" data-named="true">
        <ol className="mr-stage" aria-hidden="true">
          {programmeRoadSteps.map((step) => (
            <li key={step.key} data-state="grey">
              <span className="mr-stage-name">{step.label}</span>
            </li>
          ))}
        </ol>
        <p className="mr-stage-line">
          <span role="status">Checking where this programme stands…</span>
        </p>
      </div>
    );
  const { states, current } = programmeStage(counts, projection);
  const labels = mrLabels.road;
  const at = current ? programmeRoadSteps.findIndex((step) => step.key === current) : -1;
  return (
    <div className="mr-stage-wrap programme-stage" data-named="true">
      <ol className="mr-stage" aria-label="Where this programme stands">
        {programmeRoadSteps.map((step) => {
          const state = states[step.key];
          const said = state === 'grey' ? '' : `, ${labels.states[state]}`;
          return (
            <li
              key={step.key}
              data-state={state}
              aria-current={state === 'now' ? 'step' : undefined}
            >
              {step.key === 'invite' && onInvite ? (
                <>
                  {/* The name and state are said on every width; the button is the wide-screen shortcut (CQ-85).
                      On a phone the stage names give way to the stage line and the next step opens Participants. */}
                  <span className="sr-only">
                    {step.label}
                    {said}
                  </span>
                  <button
                    type="button"
                    className="mr-stage-name text-link"
                    onClick={onInvite}
                    aria-label={`${step.label}: Open Participants`}
                  >
                    {step.label}
                  </button>
                </>
              ) : (
                <>
                  <span className="mr-stage-name" aria-hidden="true">
                    {step.label}
                  </span>
                  <span className="sr-only">
                    {step.label}
                    {said}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {current ? (
        <p className="mr-stage-line">
          Stage {at + 1} of {programmeRoadSteps.length}: <b>{programmeRoadSteps[at]!.label}</b>
        </p>
      ) : null}
    </div>
  );
}

// A value still on its way: a quiet bar holds its place, so the room does not read "Checking…" in six places
// (UI/UX.v4.1). The words stay for assistive technology; the stage line above is the one visible loading line.
function Waiting() {
  return (
    <span className="programme-wait">
      <span className="sr-only">Checking…</span>
    </span>
  );
}

// What a participants read that gave no counts said, with Try Again in the organising room.
function FailedRead({ live, onRetry }: { live: Live; onRetry?: () => void }) {
  if (live.counts || !live.notice) return null;
  return (
    <span className="programme-note">
      {live.notice}
      {onRetry && (
        <>
          {' '}
          <button type="button" className="text-link programme-refresh" onClick={onRetry}>
            Try Again
          </button>
        </>
      )}
    </span>
  );
}

// The one next step, from the boarding counts. Its line is the boarding line, always out of a total, and
// "Refresh Counts" reads again.
function NextStep({
  live,
  checking = false,
  onOpen,
  onRefresh,
  onRetry,
}: {
  live: Live;
  /** True until the first participants read answers: the line then says it is checking, not "Not measured yet". */
  checking?: boolean;
  onOpen: (target: 'people' | 'plan') => (() => void) | undefined;
  onRefresh?: () => void;
  /** The organising room has no refresh button: a read that failed offers Try Again, and nothing else does. */
  onRetry?: () => void;
}) {
  const next = programmeNextStep(live.counts);
  // Until the first read answers, no step is chosen: the card says it is checking and offers no button. The button's
  // place is held, unseen, so the card keeps its height when the answer arrives.
  const choice = onOpen(next.target);
  const open = checking ? undefined : choice;
  const label = next.target === 'plan' ? 'Open Programme and Meetings' : 'Open Participants';
  return (
    <section className="room-next" aria-label="Your next step">
      <span className="room-next-mark" aria-hidden="true">
        <CorridraIcon name={next.target === 'plan' ? 'calendar' : 'people'} />
      </span>
      <span className="room-next-words">
        <small>Your next step</small>
        <b>{checking ? <Waiting /> : next.title}</b>
        <span className="programme-boarding">
          <strong>Boarding</strong> {checking ? <Waiting /> : boardingLine(live.counts)}
          {onRefresh && (
            <button type="button" className="text-link programme-refresh" onClick={onRefresh}>
              Refresh Counts
            </button>
          )}
        </span>
        <FailedRead live={live} onRetry={onRetry} />
      </span>
      <span className="room-next-actions">
        {open ? (
          <button type="button" className="button" onClick={open}>
            {label}
          </button>
        ) : choice ? (
          <span className="button room-next-held" aria-hidden="true">
            {label}
          </span>
        ) : null}
      </span>
    </section>
  );
}

// The "At a glance" tiles that come from the participants read; the others come from the programme projection.
const boardingTiles = new Set(['registered', 'open']);

// "At a glance" and "Needs your attention" (Overview). The boarding tiles come from the participants read; the
// readiness, meeting and attention lines come from the programme projection where the projections are on.
// The programme checklist: a closed disclosure of the facts already read.
function Checklist({ rows }: { rows: ChecklistFact[] }) {
  return (
    <details className="programme-card programme-checklist-card" aria-label="Programme checklist">
      <summary>
        <h5 className="programme-card-title">Programme checklist ({rows.length})</h5>
      </summary>
      <dl className="programme-tiles programme-checklist">
        {rows.map((row) => (
          <div key={row.key} data-known={row.known ? undefined : 'false'}>
            <dt>{row.fact}</dt>
            <dd>
              {row.value}
              {row.note ? <small> {row.note}</small> : null}
            </dd>
          </div>
        ))}
      </dl>
      <p className="programme-card-note">
        Facts from this programme&apos;s records. Corridra does not judge whether it is ready.
      </p>
    </details>
  );
}

function Glance({
  counts,
  projection,
  projectionsOn,
  terms,
  termsOn,
  onOpen,
  host,
  checking = false,
  countsChecking = false,
}: {
  counts: BoardingCounts | null;
  projection: Parameters<typeof programmeGlance>[1];
  projectionsOn: boolean;
  /** Terms, places and minimum from the terms read; null while unread or where it cannot be read. */
  terms: ChecklistTerms | null;
  termsOn: boolean;
  onOpen: (target: 'people' | 'plan') => (() => void) | undefined;
  /** Where the projection read watches whether the Overview is on screen. */
  host?: (node: HTMLElement | null) => void;
  /** True while the first projection read is on its way and nothing is known yet. */
  checking?: boolean;
  /** True until the first participants read answers; the boarding tiles then say they are checking. */
  countsChecking?: boolean;
}) {
  // A tile not known yet waits while its read is still on its way, and says "Not measured yet" only after it.
  const tiles = programmeGlance(counts, projection, projectionsOn).map((tile) => ({
    ...tile,
    waiting: !tile.known && (boardingTiles.has(tile.key) ? countsChecking : checking),
  }));
  const coverage = meetingCoverage(projection);
  const attention = programmeAttention(projection);
  const checklist = projectionsOn || termsOn ? programmeChecklist(counts, projection, terms) : [];
  return (
    <>
      <section ref={host} className="programme-card programme-glance-card" aria-label="At a glance">
        <h5 className="programme-card-title">At a glance</h5>
        <dl className="programme-tiles">
          {tiles.map((tile) => (
            <div key={tile.key} data-known={tile.known ? undefined : 'false'}>
              <dt>{tile.label}</dt>
              <dd>
                {tile.waiting ? <Waiting /> : tile.value}
                {tile.of ? <small> {tile.of}</small> : null}
              </dd>
            </div>
          ))}
        </dl>
        {coverage ? <p className="programme-card-note">{coverage}</p> : null}
        <p className="programme-card-foot">
          <CorridraIcon name="lock" />
          Counts only. Participants&apos; quotes, contacts and costs stay private to them.
        </p>
      </section>
      {checklist.length > 0 ? <Checklist rows={checklist} /> : null}
      {projectionsOn ? (
        <section
          className="programme-card programme-attention-card"
          aria-label="Needs your attention"
        >
          <h5 className="programme-card-title">
            Needs your attention
            {attention.length > 0 ? (
              <span className="programme-badge">{attention.length}</span>
            ) : null}
          </h5>
          {attention.length === 0 ? (
            <p className="programme-quiet">
              {projection ? (
                'Nothing needs you right now.'
              ) : checking ? (
                <Waiting />
              ) : (
                'Not measured yet.'
              )}
            </p>
          ) : (
            <ul className="programme-attention">
              {attention.map((item) => {
                const open = onOpen(item.target);
                return (
                  <li key={item.key} data-tone={item.tone}>
                    <span className="programme-attention-mark" aria-hidden="true">
                      <CorridraIcon name={item.target === 'plan' ? 'calendar' : 'people'} />
                    </span>
                    <span className="programme-attention-words">
                      <b>{item.title}</b>
                      <span>{item.detail}</span>
                    </span>
                    {open ? (
                      <button type="button" className="button button-secondary" onClick={open}>
                        {item.action}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </>
  );
}

// The decisions-first Overview (ADR-084 S0, behind CORRIDRA_DELEGATION_FIRST_RUN). The next real decision takes the
// next-step card's place, with any other decision listed under it; the facts follow as counts out of a total. It
// reads what the room already reads plus the two application counts of the organiser's own page read.
const decisionIcon = { page: 'inbox', people: 'people', plan: 'calendar' } as const;
function Decisions({
  live,
  projection,
  applications,
  onOpen,
  onRefresh,
  onRetry,
}: {
  live: Live;
  projection: ProgrammeGlanceSource | null;
  applications: ApplicationCounts | null;
  onOpen: (target: DecisionTarget) => (() => void) | undefined;
  onRefresh?: () => void;
  onRetry?: () => void;
}) {
  const [first, ...rest] = programmeDecisions(live.counts, projection, applications);
  const open = onOpen(first!.target);
  return (
    <section className="room-next room-decisions" aria-label="Your next decision">
      <span className="room-next-mark" aria-hidden="true">
        <CorridraIcon name={decisionIcon[first!.target]} />
      </span>
      <span className="room-next-words">
        <small>Your next decision</small>
        <b>{first!.title}</b>
        <FailedRead live={live} onRetry={onRetry} />
      </span>
      <span className="room-next-actions">
        {open ? (
          <button type="button" className="button" onClick={open}>
            {first!.action}
          </button>
        ) : null}
        {onRefresh && (
          <button type="button" className="text-link programme-refresh" onClick={onRefresh}>
            Refresh Counts
          </button>
        )}
      </span>
      {rest.length > 0 ? (
        <ul className="room-decisions-then" aria-label="Then">
          {rest.map((item) => {
            const go = onOpen(item.target);
            return (
              <li key={item.key}>
                <span>{item.title}</span>
                {go ? (
                  <button type="button" className="text-link" onClick={go}>
                    {item.action}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

// The facts under the decisions: counts out of a total, and the checklist of facts already read, folded.
function Facts({
  counts,
  projection,
  terms,
  applications,
  checklistOn,
  host,
}: {
  counts: BoardingCounts | null;
  projection: ProgrammeGlanceSource | null;
  terms: ChecklistTerms | null;
  applications: ApplicationCounts | null;
  checklistOn: boolean;
  host?: (node: HTMLElement | null) => void;
}) {
  const tiles = programmeFacts(counts, projection, terms, applications);
  const coverage = meetingCoverage(projection);
  // Only facts that were read: a row whose record is not loaded is left out, not called unknown.
  const checklist = checklistOn
    ? programmeChecklist(counts, projection, terms).filter((row) => row.known)
    : [];
  return (
    <>
      <section ref={host} className="programme-card programme-glance-card" aria-label="At a glance">
        <h5 className="programme-card-title">At a glance</h5>
        {tiles.length > 0 ? (
          <dl className="programme-tiles">
            {tiles.map((tile) => (
              <div key={tile.key} data-known={tile.known ? undefined : 'false'}>
                <dt>{tile.label}</dt>
                <dd>
                  {tile.value}
                  {tile.of ? <small> {tile.of}</small> : null}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="programme-quiet">No counts yet. They appear here as people are invited.</p>
        )}
        {coverage ? <p className="programme-card-note">{coverage}</p> : null}
        <p className="programme-card-foot">
          <CorridraIcon name="lock" />
          Counts only. Participants&apos; quotes, contacts and costs stay private to them.
        </p>
      </section>
      {checklist.length > 0 ? <Checklist rows={checklist} /> : null}
    </>
  );
}

function LiveGlance(props: {
  scope: ParticipantScope;
  counts: BoardingCounts | null;
  terms: ChecklistTerms | null;
  termsOn: boolean;
  /** The last projection the room heard, shown while this read is on its way, so a refresh never blanks it. The room
   *  drops it when it stops reading, when the page is hidden and when it expires. */
  last: HeardProjection | null;
  onProjection: (projection: HeardProjection | null) => void;
  /** True until the first participants read answers. */
  countsChecking: boolean;
  onOpen: (target: 'people' | 'plan') => (() => void) | undefined;
  /** Decisions-first: the facts replace the glance and attention cards. */
  facts?: { applications: ApplicationCounts | null };
}) {
  const { subject, issuer, workspaceId, programmeId } = props.scope;
  const { host, ...view } = useProgrammeGlance(
    { subject, issuer },
    workspaceId ?? '',
    programmeId ?? '',
  );
  const { onProjection } = props;
  // A read has answered once it has data or a notice. Until then the room keeps the last projection it heard. Once
  // this read has had data, losing it (expiry, a hidden page) is passed on, so an old projection is never kept.
  // There is deliberately no unmount cleanup: every Refresh draws a new glance (key={reads}), and clearing on unmount
  // would wipe the projection the new glance shows while it reads. The room itself drops what it heard when it stops
  // reading, when the page is hidden and when the projection expires, which covers every other unmount.
  const answered = view.data !== null || view.notice !== '';
  const had = useRef(false);
  useEffect(() => {
    if (view.data) had.current = true;
    if (answered || had.current) onProjection(view.data);
  }, [answered, view.data, onProjection]);
  const projection = answered ? view.data : props.last;
  const checking = !answered && !props.last;
  return (
    <>
      {props.facts ? (
        <Facts
          counts={props.counts}
          projection={projection}
          terms={props.terms}
          applications={props.facts.applications}
          checklistOn
          host={host}
        />
      ) : (
        <Glance
          counts={props.counts}
          projection={projection}
          projectionsOn
          terms={props.terms}
          termsOn={props.termsOn}
          onOpen={props.onOpen}
          host={host}
          checking={checking}
          countsChecking={props.countsChecking}
        />
      )}
      {!view.data && view.notice ? <p className="programme-note">{view.notice}</p> : null}
    </>
  );
}

// True while the room is on screen (with a little room around it). A long list of programmes then reads
// only the ones the person can see, instead of every programme at once, and a room scrolled far away
// stops refreshing. Where the browser cannot tell, the room counts as on screen.
function useOnScreen() {
  const [onScreen, setOnScreen] = useState(false);
  const watch = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setOnScreen(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const last = entries[entries.length - 1];
        if (last) setOnScreen(last.isIntersecting);
      },
      { rootMargin: '200px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [onScreen, watch] as const;
}

// Reads the invitations and consented registrations the participants panel reads, with the same
// access rules and the same hiding when the page is hidden. Counts only. The participants panel keeps its
// own copy of the same read, so the room reads again whenever the person changes view or asks for it. It draws
// nothing itself: it hands the counts to the room, which shows them in the stage, the next step and the glance.
function LiveStatus({ scope, onRead }: { scope: ParticipantScope; onRead: (live: Live) => void }) {
  const view = useParticipantView(scope, noop);
  const { status, data, notice, validUntil } = view;
  const counts = useMemo(
    () =>
      status === 'ready' && data
        ? boardingCounts({
            invitations: data.invitations,
            registrations: data.registrations,
            moreInvitations: !!data.nextInvitationAfter,
            moreRegistrations: !!data.nextRegistrationAfter,
          })
        : null,
    [status, data],
  );
  // Only an answered read is passed on, so the room keeps its last counts while a new read is on its way. A failed
  // or denied read answers with no counts, and the room then says the counts are not measured. The read's deadline
  // goes with the counts: a Refresh draws a new LiveStatus, which ends this read's own expiry timer, so the room keeps
  // the deadline itself.
  useEffect(() => {
    if (status !== 'loading')
      onRead({ counts, notice, until: status === 'ready' ? validUntil : null });
  }, [status, counts, notice, validUntil, onRead]);
  return null;
}

export function ProgrammeRoom({
  programmeId,
  name,
  purpose,
  notes,
  scope,
  participantsEnabled,
  panels: parts,
  sharedMoneyNote = false,
  library,
  projectionsEnabled = false,
  termsEnabled = false,
  decisionsFirst = false,
  boardFirst = false,
  v18 = false,
  roomV2 = false,
  openLens = null,
  archived = false,
}: {
  programmeId: string;
  /** The programme is archived: the room opens at Report and its stage line stands there. */
  archived?: boolean;
  name: string;
  purpose: string;
  /** The lines the programme list shows under the name, kept word for word. */
  notes: ReactNode;
  scope: ParticipantScope;
  participantsEnabled: boolean;
  panels: RoomPanels;
  /** True where fee schedules, pricing templates or series are on: they sit in the page's own tabs. */
  sharedMoneyNote?: boolean;
  /** The Library page's addresses for this workspace (CORRIDRA_UX_LIBRARY): the shared notes then link there instead of to tabs. */
  library?: { feeSchedules: string; exports: string };
  /** True where the programme projections are on: the Overview then reads readiness, meetings and flags. */
  projectionsEnabled?: boolean;
  /** True where the terms panel is on: the checklist then reads terms, places and minimum from it. */
  termsEnabled?: boolean;
  /** ADR-084 S0: the next real decision first and counts out of a total. Off leaves the room as it was. */
  decisionsFirst?: boolean;
  /** ADR-084 S3: applications are answered on the people board, so that decision opens the People group at the board. */
  boardFirst?: boolean;
  /** Customer account v18: the horizontal stage bar and the underlined views. Off, the room is as it was. */
  v18?: boolean;
  /** CORRIDRA_UX_ROOM_V2: each thing lives in one place, there are no Reload buttons and Try Again shows only after a failed read. */
  roomV2?: boolean;
  /** v18: the live page asked for this view (its turn counts up, so the same view can be asked again). */
  openLens?: { key: RoomGroupKey; turn: number } | null;
}) {
  // The organising room shows six stages (lib/programme-stages.ts); the earlier room shows five groups. An old link to one
  // of this programme's sections (#<programme id>-<view>) opens the view that holds it (layout budget L-03), and the
  // section is then scrolled to.
  const groups: readonly { key: ViewKey; label: string; members: readonly RoomMemberKey[] }[] =
    roomV2 ? roomStages : roomGroups;
  const viewLabels: Partial<Record<RoomMemberKey, string>> = roomViewLabels;
  const viewOf = (view: string): ViewKey | null =>
    roomV2
      ? stageOfAddress(view)
      : (groups.find((group) => (group.members as readonly string[]).includes(view))?.key ?? null);
  const [linked] = useState<ViewKey | null>(() => {
    if (typeof window === 'undefined') return null;
    const prefix = `#${programmeId}-`;
    const hash = window.location.hash;
    return hash.startsWith(prefix) ? viewOf(hash.slice(prefix.length)) : null;
  });
  const asked = openLens ? viewOf(openLens.key) : null;
  // The earlier room opens on Overview; the organising room opens where the address says, else where the programme asks
  // for the owner once its first read has answered (see the landing below).
  const [lens, setLens] = useState<ViewKey | null>(linked ?? asked ?? (roomV2 ? null : 'overview'));
  const [opened, setOpened] = useState<ReadonlySet<ViewKey>>(
    () =>
      new Set<ViewKey>([
        ...(roomV2 ? [] : ['overview' as const]),
        ...((linked ?? asked) ? [(linked ?? asked)!] : []),
      ]),
  );
  // v18: a view asked for after the room was drawn (the live page's Create Invitation Code) opens at once.
  const [askedTurn, setAskedTurn] = useState(openLens?.turn ?? 0);
  // The organising room scrolls to the section an address names; an old member key goes to the section that now holds it.
  const reach = useCallback(
    (hash: string) => {
      const section = roomV2 ? sectionOfAddress(hash.slice(`#${programmeId}-`.length)) : null;
      document
        .getElementById(section ? sectionDomId(programmeId, section) : hash.slice(1))
        ?.scrollIntoView();
    },
    [roomV2, programmeId],
  );
  useEffect(() => {
    if (linked) reach(window.location.hash);
  }, [linked, reach]);
  const [reads, setReads] = useState(0);
  // Choosing a view moves focus to it (Wave 6, Q-01), so the person lands on what they chose. In the organising room that
  // is the title of the Next Step card, which sits first under the stages.
  const [arrived, setArrived] = useState<ViewKey | null>(null);
  useEffect(() => {
    if (arrived)
      document
        .getElementById(`${programmeId}-${roomV2 ? 'next-title' : `${arrived}-title`}`)
        ?.focus();
  }, [arrived, programmeId, roomV2]);
  // In the organising room the address follows the visible stage (#<programme id>-<stage>), so a reload opens it again.
  const addressed = useRef(lens);
  useEffect(() => {
    if (!roomV2 || !lens || addressed.current === lens) return;
    addressed.current = lens;
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${window.location.search}#${programmeId}-${lens}`,
    );
  }, [lens, roomV2, programmeId]);
  const [onScreen, watch] = useOnScreen();
  const tasks = useTaskSlots();
  // The earlier room shows five groups. Each group holds the views it always held, mounted under their own section ids
  // (`${programmeId}-<view>`); a view that has no panel is not there, and a group with no view is not offered.
  // The organising room shows six stages (lib/programme-stages.ts roomStages): each holds its sections in the order the work
  // is done, one card each, and a stage with no section is not offered.
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
  const panels: Partial<Record<ViewKey, ReactNode>> = {};
  if (roomV2) {
    for (const stage of roomStages) {
      const sections = stage.sections.flatMap((section) => {
        if (section.key === 'actions')
          return [
            <div
              key="actions"
              ref={setActionsSlot}
              id={sectionDomId(programmeId, 'actions')}
              className="programme-report-actions-slot"
            />,
          ];
        const panel = parts[section.key];
        if (!panel) return [];
        if (section.bare)
          return [
            <div
              key={section.key}
              id={sectionDomId(programmeId, section.key)}
              data-section={section.key}
              className="programme-stage-bare"
            >
              {panel}
            </div>,
          ];
        return [
          <StageCard key={section.key} programmeId={programmeId} section={section.key}>
            {panel}
            {section.key === 'terms' && sharedMoneyNote && library ? (
              <p className="programme-note">
                {v18ProgrammeRoomWords.feeSchedulesLine}{' '}
                <a className="text-link" href={library.feeSchedules}>
                  {v18ProgrammeRoomWords.feeSchedulesLink}
                </a>
              </p>
            ) : null}
          </StageCard>,
        ];
      });
      if (sections.length > 0) panels[stage.key] = <>{sections}</>;
    }
  } else {
    for (const group of roomGroups) {
      const present = group.members.filter((member) => parts[member]);
      if (present.length === 0) continue;
      panels[group.key] = (
        <>
          {present.map((member) => {
            const view = (
              <>
                {parts[member]}
                {member === 'money' && sharedMoneyNote && library && (
                  <p className="programme-note">
                    Fee schedules, templates and series are shared across your programmes. Open the{' '}
                    <a className="text-link" href={library.feeSchedules}>
                      Library
                    </a>
                    .
                  </p>
                )}
                {member === 'money' && sharedMoneyNote && !library && (
                  <p className="programme-note">
                    Fee schedules, pricing templates and series are shared across your programmes
                    and are in the Templates and Pricing, Series and Exports tabs of this page.
                  </p>
                )}
                {member === 'results' && sharedMoneyNote && library && (
                  <p className="programme-note">
                    Programme exports are shared across your programmes.{' '}
                    <a className="text-link" href={library.exports}>
                      Exports
                    </a>
                  </p>
                )}
                {member === 'results' && sharedMoneyNote && !library && (
                  <p className="programme-note">
                    Programme exports are shared across your programmes and are in the Pricing,
                    Series and Exports tab of this page.
                  </p>
                )}
              </>
            );
            return member === group.key ? (
              <div key={member}>{view}</div>
            ) : (
              <section key={member} id={`${programmeId}-${member}`} aria-label={viewLabels[member]}>
                {view}
              </section>
            );
          })}
        </>
      );
    }
  }
  const available = groups.filter((item) => item.key === 'overview' || panels[item.key]);
  const [read, setRead] = useState<Live>(nothingRead);
  // Which read last answered (the `reads` count), or null before the first answer. While the newest read is on its
  // way the stage keeps the last step and says it is busy; before any answer it says it is checking.
  const [heard, setHeard] = useState<number | null>(null);
  const onRead = useCallback(
    (live: Live) => {
      setRead(live);
      setHeard(reads);
    },
    [reads],
  );
  const reading = participantsEnabled && onScreen;
  const live = reading ? read : nothingRead;
  // A read that never answers must not keep the room closed: after five seconds it opens on its current stage and the
  // counts it could not read say "Not measured yet".
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!roomV2 || lens !== null || waited) return;
    const timer = setTimeout(() => setWaited(true), 5000);
    return () => clearTimeout(timer);
  }, [roomV2, lens, waited]);
  const checking = reading && heard === null && !waited;
  const refresh = useCallback(() => setReads((count) => count + 1), []);
  // One refresh signal (owner, 8 Dec 2026): any command of this room that the server accepted (an invitation, an answer, a
  // revoke, a plan or task change, terms, attendance, a charge, archive or restore), and the tab coming back into focus, read
  // the counts, the projection and the Next Step again, so the stage line never waits for a reload.
  const refreshNow = useRef(refresh);
  useEffect(() => {
    refreshNow.current = refresh;
  });
  useEffect(() => {
    if (!roomV2) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!document.hidden) refreshNow.current();
      }, 300);
    };
    const visible = () => {
      if (!document.hidden) soon();
    };
    window.addEventListener(programmeChanged, soon);
    window.addEventListener('focus', soon);
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(programmeChanged, soon);
      window.removeEventListener('focus', soon);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [roomV2]);
  // The programme projection is read inside the glance; its agenda also marks the "Plan the days" stage. The
  // terms read runs here, beside it, so neither waits for the other (nor does the Overview wait for either).
  const [readProjection, setReadProjection] = useState<HeardProjection | null>(null);
  const onProjection = useCallback((value: HeardProjection | null) => setReadProjection(value), []);
  // The last step is kept only across a refresh, never beyond what the reads themselves keep: everything heard is
  // dropped when the room stops reading (scrolled away, panel off) or the page is hidden, so it is never redrawn
  // when reading starts again, and the projection is dropped when it expires.
  const forget = useCallback(() => {
    setRead(nothingRead);
    setHeard(null);
    setReadProjection(null);
  }, []);
  const [wasReading, setWasReading] = useState(reading);
  if (wasReading !== reading) {
    setWasReading(reading);
    if (!reading) forget();
  }
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) forget();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => document.removeEventListener('visibilitychange', hidden);
  }, [forget]);
  useEffect(() => {
    if (!readProjection) return;
    const expiry = setTimeout(
      () => setReadProjection(null),
      Math.max(0, Date.parse(readProjection.expiresAt) - Date.now()),
    );
    return () => clearTimeout(expiry);
  }, [readProjection]);
  // The counts kept across a refresh expire with the read they came from: if the new read stalls past that
  // deadline, they are dropped and the stage says it is checking again, never showing old counts with no deadline.
  const until = read.until;
  useEffect(() => {
    if (!until) return;
    const expiry = setTimeout(
      () => {
        setRead(nothingRead);
        setHeard(null);
      },
      Math.max(0, until - Date.now()),
    );
    return () => clearTimeout(expiry);
  }, [until]);
  const termsOn = participantsEnabled && termsEnabled;
  const terms = useChecklistTerms(scope, termsOn && reading, reads);
  const projection = reading && projectionsEnabled ? readProjection : null;
  const onInvite = panels.people ? () => choose('people') : undefined;
  const onOpen = (target: 'people' | 'plan') => (panels[target] ? () => choose(target) : undefined);
  const glanceOn = participantsEnabled || projectionsEnabled;
  const registered = live.counts?.complete ? live.counts.registered : null;
  // Decisions-first reads the page's two application counts where this programme has a public page panel.
  const decisions = decisionsFirst && participantsEnabled;
  const applications = useApplicationCounts(
    scope,
    (decisions || (roomV2 && participantsEnabled)) && reading && !!parts.page,
    reads,
  );
  // A decision about applications opens the group that holds the public page and goes to that section.
  const [goTo, setGoTo] = useState<{ view: string; turn: number } | null>(null);
  useEffect(() => {
    if (!goTo) return;
    const id = `${programmeId}-${goTo.view}`;
    // The board is scrolled to once it has its applications (it says so with data-settled), so the page is tall enough
    // for it to land at the top; after three seconds it is reached anyway.
    const reach = (patient: boolean) => {
      const target = document.getElementById(id);
      if (!target || (goTo.view === 'board' && patient && target.dataset.settled !== 'true'))
        return false;
      target.scrollIntoView();
      // The people board is a region that takes focus, so the decision lands on the applications it holds.
      if (goTo.view === 'board') target.focus({ preventScroll: true });
      return true;
    };
    if (reach(true) || goTo.view !== 'board') return;
    // The participants panel loads the first time People opens, so the board can arrive a moment after the click.
    const watching = new MutationObserver(() => {
      if (reach(true)) watching.disconnect();
    });
    watching.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-settled'],
    });
    const stop = setTimeout(() => {
      watching.disconnect();
      reach(false);
    }, 3000);
    return () => {
      watching.disconnect();
      clearTimeout(stop);
    };
  }, [goTo, programmeId]);
  const onDecision = (target: DecisionTarget) => {
    if (boardFirst && target === 'page')
      return panels.people
        ? () => {
            choose('people');
            setGoTo((last) => ({ view: 'board', turn: (last?.turn ?? 0) + 1 }));
          }
        : undefined;
    if (target !== 'page') return onOpen(target);
    // The applications are answered under Participants and eligibility; the earlier room holds them with the public page.
    const applicationsView = roomV2 ? 'applications' : 'page';
    return panels.people && parts[applicationsView]
      ? () => {
          choose('people');
          setGoTo((last) => ({ view: applicationsView, turn: (last?.turn ?? 0) + 1 }));
        }
      : undefined;
  };
  function choose(key: ViewKey) {
    if (key !== lens) refresh();
    if (key !== lens) setArrived(key);
    // A stage that is already open still takes the person to its Next Step title.
    else if (roomV2) document.getElementById(`${programmeId}-next-title`)?.focus();
    setLens(key);
    setOpened((current) => (current.has(key) ? current : new Set(current).add(key)));
  }
  if (openLens && openLens.turn !== askedTurn) {
    setAskedTurn(openLens.turn);
    if (asked && panels[asked]) choose(asked);
  }
  // The Overview's counts and facts: the glance, or the facts of the decisions-first Overview.
  const glance = roomV2 ? null : glanceOn ? (
    projectionsEnabled && reading && scope.workspaceId && scope.programmeId ? (
      <LiveGlance
        key={reads}
        scope={scope}
        counts={live.counts}
        terms={terms}
        termsOn={termsOn}
        last={readProjection}
        onProjection={onProjection}
        countsChecking={checking}
        onOpen={onOpen}
        facts={decisions ? { applications } : undefined}
      />
    ) : decisions ? (
      <Facts
        counts={live.counts}
        projection={null}
        terms={terms}
        applications={applications}
        checklistOn={termsOn}
      />
    ) : (
      <Glance
        counts={live.counts}
        projection={null}
        projectionsOn={projectionsEnabled}
        terms={terms}
        termsOn={termsOn}
        onOpen={onOpen}
        countsChecking={checking}
      />
    )
  ) : null;
  // The organising room's stages. The first read that answers decides where the room opens when the address names no stage:
  // the stage of the first thing that asks the owner, else the stage the programme is at. Until then the room draws the
  // header and says it is checking, so nothing jumps. Without the participants read it opens on Set up at once.
  const stageReads: StageReads = { counts: live.counts, projection, applications, terms };
  const [projectionAnswered, setProjectionAnswered] = useState(false);
  const onAnswered = useCallback(() => setProjectionAnswered(true), []);
  const landReady =
    waited ||
    !participantsEnabled ||
    (heard !== null && (!projectionsEnabled || projectionAnswered));
  const stageAvailable = roomStages.filter((stage) => panels[stage.key]);
  const availableNow = useRef(stageAvailable);
  useEffect(() => {
    availableNow.current = stageAvailable;
  });
  // An address that names a stage this programme does not have (a panel that is off) lands like no address at all.
  const unavailable = lens !== null && !stageAvailable.some((stage) => stage.key === lens);
  if (roomV2 && (lens === null || unavailable) && landReady) {
    const wanted = landingStage(stageReads, new Date(), archived);
    const land = stageAvailable.find((stage) => stage.key === wanted) ?? stageAvailable[0];
    if (land) {
      setLens(land.key);
      setOpened((current) => new Set(current).add(land.key));
    }
  }
  // An address that changes while the room is open (Back, or a link to one of its sections) moves to the stage that holds it.
  const [hashTurn, setHashTurn] = useState(0);
  useEffect(() => {
    if (!roomV2) return;
    const onHash = () => {
      const prefix = `#${programmeId}-`;
      const hash = window.location.hash;
      const stage = hash.startsWith(prefix) ? stageOfAddress(hash.slice(prefix.length)) : null;
      if (!stage || !availableNow.current.some((available) => available.key === stage)) return;
      setLens(stage);
      setOpened((current) => (current.has(stage) ? current : new Set(current).add(stage)));
      setHashTurn((turn) => turn + 1);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [roomV2, programmeId]);
  useEffect(() => {
    if (hashTurn > 0) reach(window.location.hash);
  }, [hashTurn, reach]);
  const viewed = roomV2 && lens ? stageOfAddress(lens) : null;
  const stageLine = checking
    ? null
    : programmeStageLine(live.counts, projection, new Date(), archived);
  const next = stageNext(viewed ?? 'setup', stageReads);
  const onNext = () => {
    const action = next.action;
    if (!action) return;
    if (action.kind === 'stage') return choose(action.to);
    choose('register');
    // With the people board on, the applications are the board, a region that takes focus once it has them; otherwise the section.
    setGoTo((last) => ({
      view: boardFirst ? 'board' : 'applications',
      turn: (last?.turn ?? 0) + 1,
    }));
  };
  const room = (
    <article
      ref={watch}
      className="room programme-room"
      data-account={v18 ? 'v18' : undefined}
      data-room={roomV2 ? 'v2' : undefined}
      data-surface={roomV2 ? 'organising' : undefined}
      aria-label={name}
    >
      <header className="room-head">
        <div className="room-tags">
          <span className="room-tag" data-journey="organise">
            Organising
          </span>
        </div>
        <h3>{name}</h3>
        <p className="room-meta">{purpose}</p>
        <div className="programme-notes">{notes}</div>
        {roomV2 ? null : (
          <div
            className="room-stage room-stage--timeline"
            aria-busy={reading && heard !== null && heard !== reads ? true : undefined}
          >
            <Stage
              counts={live.counts}
              projection={projection}
              onInvite={onInvite}
              checking={checking}
              v18={v18}
            />
          </div>
        )}
      </header>
      {reading ? <LiveStatus key={reads} scope={scope} onRead={onRead} /> : null}
      {roomV2 ? (
        <>
          {projectionsEnabled && reading && scope.workspaceId && scope.programmeId ? (
            <ProjectionReader
              key={reads}
              scope={scope}
              onProjection={onProjection}
              onAnswered={onAnswered}
            />
          ) : null}
          <RoomStages
            programmeId={programmeId}
            name={name}
            line={stageLine}
            checking={checking}
            busy={reading && heard !== null && heard !== reads}
            viewed={viewed}
            opened={
              new Set(roomStages.filter((stage) => opened.has(stage.key)).map((stage) => stage.key))
            }
            stages={panels}
            next={next}
            failed={reading ? <FailedRead live={live} onRetry={refresh} /> : null}
            tiles={stageTiles(viewed ?? 'setup', stageReads)}
            onChoose={choose}
            onNext={onNext}
          />
        </>
      ) : (
        <>
          {decisions ? (
            <Decisions
              live={live}
              projection={projection}
              applications={applications}
              onOpen={onDecision}
              onRefresh={reading ? refresh : undefined}
            />
          ) : participantsEnabled ? (
            <NextStep
              live={live}
              checking={checking}
              onOpen={onOpen}
              onRefresh={reading ? refresh : undefined}
            />
          ) : (
            // Without the participants panel there is nothing to read or do next, so the room says only that.
            <p className="programme-boarding">
              <strong>Boarding</strong> {boardingLine(null)}
            </p>
          )}
          <div className="room-lenses" role="group" aria-label="Programme views">
            {available.map((item) => (
              <button
                key={item.key}
                type="button"
                className="room-lens"
                aria-pressed={lens === item.key}
                data-count={item.key === 'people' && registered ? registered : undefined}
                // The count is decorative: the button is named by its label alone.
                aria-label={item.key === 'people' && registered ? item.label : undefined}
                aria-controls={
                  opened.has(item.key)
                    ? [
                        `${programmeId}-${item.key}`,
                        ...item.members
                          .filter((member) => member !== item.key && parts[member])
                          .map((member) => `${programmeId}-${member}`),
                      ].join(' ')
                    : undefined
                }
                onClick={() => choose(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          {available.map(
            (item) =>
              opened.has(item.key) && (
                <section
                  key={item.key}
                  id={`${programmeId}-${item.key}`}
                  aria-label={item.label}
                  hidden={lens !== item.key}
                  className={item.key === 'overview' && glanceOn ? 'programme-overview' : undefined}
                >
                  <h4
                    id={`${programmeId}-${item.key}-title`}
                    className="room-group-title"
                    tabIndex={-1}
                  >
                    {item.label}
                  </h4>
                  {item.key === 'overview' && glanceOn ? glance : null}
                  {item.key === 'overview' && !panels.overview
                    ? !glanceOn &&
                      available.length > 1 && (
                        <p className="programme-note">
                          Choose a view above to work on this programme.
                        </p>
                      )
                    : panels[item.key]}
                </section>
              ),
          )}
        </>
      )}
    </article>
  );
  return roomV2 ? (
    <RoomV2Provider
      value={{
        reads,
        changed: refresh,
        tasks,
        actionsSlot,
      }}
    >
      {room}
    </RoomV2Provider>
  ) : (
    room
  );
}
