'use client';

import Link from 'next/link';
import { useEffect, useId, useMemo, useSyncExternalStore } from 'react';
import {
  Explain,
  MoveCard,
  StageBar,
  mrLabelsFor,
  movePhrase,
  type MoveVerb,
} from '../../../components/mr';
import { RowLink, RowList } from '../../../components/ux/row-list';
import { TodayCard } from '../../../components/today-card';
import { CorridraIcon } from '../../../components/corridra-icon';
import { BusinessNote, ShowAllBusinesses } from '../../../components/ux/acting-for-menu';
import { useLanguage } from '../../../components/language-provider';
import { fill } from '../../../lib/i18n/fill';
import { localeMeta } from '../../../lib/i18n/locales';
import { translate, type MessageKey } from '../../../lib/i18n/messages';
import { moveWorkspaceCap } from '../../../lib/move-constants';
import { formatDate, formatLongUtcDay } from '../../../lib/ux/format';
import {
  pickTodayMove,
  unreadReplies,
  type MoveCardData,
  type MoveModel,
  type WaitingRow,
} from '../../../lib/move-cards';
import {
  isJourney,
  leadFirst,
  journeys as journeyOrder,
  journeyWords,
  type HomeV18,
  type Journey,
  type JourneyCard,
  type LatestItem,
} from './journeys';
import { JourneyCardView, ParticipantCard } from './journey-card';
import {
  AttentionCards,
  MoveV18Columns,
  NextMeeting,
  NoRequestsYet,
  ProgressList,
  RecentUpdates,
  progressShown,
  type AttentionItem,
} from './move-v18';
import { v18JourneyWords, v18ListWords } from '../../../lib/ux/account-v18-words';
import type { JourneyFacts } from '../../../lib/home-journeys/load';
import {
  markSeen,
  parseSeen,
  storageWords,
  useSeen,
  useStorageBlocked,
} from '../../../lib/ux/move-seen';
import { rememberJourneyMode, useJourneyMode } from '../../../components/ux/journey-mode-context';
import './move-view.css';
import '../../../components/ux/sub-tabs.css';

const firstShown = 3;

// The journey the person last chose on Home ("all" for All), in this browser only and per signed-in person, so Home
// opens where they left it (owner, 5 Nov 2026: one Home with the switch, auto-hidden for single-journey users and
// remembering the last choice). A ?journey= in the address always wins and is remembered; a remembered journey is
// written back into the address, so the address always says which journey is shown.
const journeyKey = 'corridra.home.journey';
const journeyMemory = new Map<string, string>();
const journeyListeners = new Set<() => void>();
function journeySnapshot(key: string): string {
  const kept = journeyMemory.get(key);
  if (kept !== undefined) return kept;
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function subscribeJourney(listener: () => void) {
  journeyListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null) journeyMemory.clear();
    else journeyMemory.delete(event.key);
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    journeyListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}
function rememberJourney(key: string, value: Journey | 'all') {
  journeyMemory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* The choice still applies to this visit. */
  }
  journeyListeners.forEach((listener) => listener());
}

const verbOf: Record<Exclude<MoveCardData['kind'], 'move'>, MoveVerb> = {
  draft: 'Send',
  quote: 'Answer',
  company: 'Add',
  report: 'Read',
};
const objectKey: Record<Exclude<MoveCardData['kind'], 'move'>, MessageKey> = {
  draft: 'move.card.draft.object',
  quote: 'move.card.quote.object',
  company: 'move.card.company.object',
  report: 'wsb.move.report.object',
};
const actionKey: Record<MoveCardData['kind'], MessageKey> = {
  // Older label kept for the catalogue; an unsent draft now reads 'Finish and send' (D6, CQ-21).
  draft: 'move.card.draft.action',
  quote: 'move.card.quote.action',
  company: 'move.card.company.action',
  move: 'move.card.reply.action',
  report: 'wsb.move.report.action',
};
/** A real due date (year-month-day) in the person's language. */
function day(value: string, locale: string) {
  // D11: one date style ("24 Oct 2026"), never a US numeric date or a raw ISO string.
  return formatDate(`${value}T00:00:00Z`, { timeZone: 'UTC', locale }) || value;
}

/** The Today card's due day in words ("20 November 2026"), from the stored date, with no weekday. */
function longDay(value: string, locale: string) {
  return formatLongUtcDay(`${value}T00:00:00Z`, locale) || value;
}

// Launch language is English only (owner, 4 Nov 2026), so these lines are not in the catalogues and
// carry lang="en" in every locale: no screen claims a translation nobody reviewed.
const unreadWords = {
  title: 'We could not check everything just now.',
  text: 'Something may be waiting for you that this page could not read. Your work is safe.',
  some: 'Some of your work could not be read just now, so this list may not show everything.',
  retry: 'Try Again',
} as const;

/**
 * A filter chip's count of things that need the person, said as words: "Selling, 0 things need you". A zero is said
 * here because the chip is a count of this page's own work (the sidebar's rule L16 is about its journey links).
 */
function NeedCount({ n }: { n: number }) {
  return (
    <>
      <span className="sr-only">,</span> <em>{n}</em>
      <span className="sr-only">{n === 1 ? ' thing needs you' : ' things need you'}</span>
    </>
  );
}

/**
 * Your Move, drawn. The server decides what exists (see `buildMoveModel`); this only chooses words
 * and shows them in the person's language. The region says which language it is written in, so a
 * page whose main text is still English never mislabels it.
 */
/** The order the lanes are drawn in under "Waiting on others": the team, then a workspace owner, then a third party. */
const laneHolders = ['team', 'owner', 'third'] as const;

export function MoveView({
  model,
  startHref,
  skippedWorkspaces = 0,
  partial = false,
  unreadable = false,
  latestItem = null,
  journeys = [],
  facts = null,
  journey: asked = null,
  taskJourneys = {},
  sortIncomplete = false,
  viewer,
  accountV18 = true,
  home = null,
}: {
  model: MoveModel;
  startHref: string;
  skippedWorkspaces?: number;
  /** True when a list was longer than the pages read. */
  partial?: boolean;
  /** True when a source that is on could not be read, so an empty list is not proof of nothing. */
  unreadable?: boolean;
  /** The latest request's stored title, journey and status, from the work list (null when it is not there). */
  latestItem?: LatestItem | null;
  /** The newest piece of work in each journey the person has (Sourcing, Selling, Organising). */
  journeys?: JourneyCard[];
  /** The numbers on each journey card and the Taking part card; null parts keep the plain count. */
  facts?: JourneyFacts | null;
  /** The journey Home is showing (`?journey=`), or null for all of them. */
  journey?: Journey | null;
  /** Each task's and waiting row's journey, by id. A task with none shows under All only. */
  taskJourneys?: Record<string, Journey>;
  /** The work list that sorts tasks into journeys was not read in full, so a journey view may miss some. */
  sortIncomplete?: boolean;
  /** The signed-in person, so a journey remembered on a shared browser is theirs alone. */
  viewer?: string;
  /** `CORRIDRA_UX_ACCOUNT_V18` (read on the server): "needs your attention"; false keeps the earlier "needs you". */
  accountV18?: boolean;
  /**
   * Customer account v18's Home: the two columns (Needs your attention, In progress) in place of the Today card, the
   * lanes and the Latest card, with the business Acting for applied to the lists already read. Null (the switch is
   * "false") draws Home exactly as it was.
   */
  home?: HomeV18 | null;
}) {
  const { locale } = useLanguage();
  const say = (key: MessageKey) => translate(locale, key);
  const labels = useMemo(() => mrLabelsFor(locale), [locale]);
  const { html, dir } = localeMeta[locale];
  // Null on the server and on the first paint, so a reply is never shown as new before the device has been asked.
  const raw = useSeen();
  const noStorage = useStorageBlocked();
  const seen = useMemo(() => (raw === null ? null : parseSeen(raw)), [raw]);

  // Customer account v18 says Buying, Selling and Delegations (owner, 29 Nov 2026); off, the earlier words.
  const words = home ? v18JourneyWords : journeyWords;
  const business = home?.business ?? null;
  const unread = seen ? unreadReplies(model.replyCandidates, seen) : [];
  const mark = (requestId: string, latestReplyAt: string) =>
    markSeen(seen, requestId, latestReplyAt);

  // The switch counts what needs the person in each journey; it appears once the person has two journeys (a
  // single-journey Home has nothing to switch between), or while a journey is being shown, so All is one tap away.
  const itemIds = [
    ...unread.map((reply) => `reply:${reply.requestId}`),
    ...model.cards.map((card) => card.id),
  ];
  // A chosen business keeps its own tasks only; a task whose business the work list could not name is counted apart.
  const inBusiness = (id: string) => !business || home?.taskWork[id]?.workspaceId === business.id;
  const perJourney = Object.fromEntries(
    journeyOrder.map((j) => [
      j,
      itemIds.filter((id) => taskJourneys[id] === j && inBusiness(id)).length,
    ]),
  ) as Record<Journey, number>;
  const present = journeyOrder.filter(
    (j) => perJourney[j] > 0 || journeys.some((card) => card.journey === j),
  );
  // An address without ?journey= opens the journey last chosen in this browser, while it is still one of theirs.
  const memoryKey = viewer ? `${journeyKey}:${viewer}` : journeyKey;
  // Journey modes: the cookie is the one source of truth. The page was given the journey the server read from it, so
  // this browser's older memory is not consulted, and every choice here is written to the cookie as well.
  const modes = useJourneyMode() !== null;
  const stored = useSyncExternalStore(
    subscribeJourney,
    () => journeySnapshot(memoryKey),
    () => null,
  );
  const remembered = modes ? null : stored;
  const journey: Journey | null =
    asked ??
    (present.length > 1 && isJourney(remembered) && present.includes(remembered)
      ? remembered
      : null);
  const remember = (value: Journey | 'all') => {
    rememberJourney(memoryKey, value);
    if (modes) rememberJourneyMode(value);
  };
  useEffect(() => {
    if (!asked) return;
    rememberJourney(memoryKey, asked);
    if (modes) rememberJourneyMode(asked);
  }, [asked, memoryKey, modes]);
  // A remembered journey is written into the address, so the page says which journey it shows and a reload keeps it.
  useEffect(() => {
    if (asked || !journey) return;
    const url = new URL(window.location.href);
    url.searchParams.set('journey', journey);
    window.history.replaceState(window.history.state, '', url);
  }, [asked, journey]);

  // Under All each task says which journey it belongs to; under one journey the tag would only repeat it.
  const tag = (id: string) => {
    const j = taskJourneys[id];
    return j && !journey ? (
      <span className="move-tag move-task-tag" data-journey={j} lang="en">
        {words[j]}
      </span>
    ) : null;
  };
  const shown = (id: string) => (!journey || taskJourneys[id] === journey) && inBusiness(id);

  // What a card says and does, one rule for the earlier list and for v18's Needs your attention cards.
  const cardContext = (card: MoveCardData) =>
    card.kind === 'report'
      ? `${say('wsb.move.report.title')}: ${card.context ?? ''}`
      : card.kind === 'draft'
        ? [card.context, labels.road.draftSubline].filter(Boolean).join(' · ')
        : card.context;
  const cardAction = (card: MoveCardData) =>
    card.kind === 'draft' ? say('wsb.move.draft.action') : say(actionKey[card.kind]);

  const allItems = [
    ...unread.map((reply) => (
      <li key={`reply:${reply.requestId}`} className="move-reply" data-kind="reply">
        <MoveCard
          tag={tag(`reply:${reply.requestId}`)}
          verb="Read"
          object={say('move.card.reply.object')}
          holder="you"
          context={fill(say('move.received'), { date: day(reply.received, locale) })}
          href={reply.href}
          action={say('move.card.reply.action')}
          labels={labels}
        />
        <button
          type="button"
          className="button button-secondary"
          onClick={() => mark(reply.requestId, reply.latestReplyAt)}
        >
          {say('move.card.reply.read')}
        </button>
      </li>
    )),
    ...model.cards.map((card) => (
      <li key={card.id} data-kind={card.kind}>
        {card.kind === 'move' ? (
          <MoveCard
            tag={tag(card.id)}
            verb={card.verb}
            object={card.object ?? ''}
            title={`${card.verb} ${card.object ?? ''}`}
            titleLang="en"
            holder={card.holder}
            context={card.context}
            due={card.dueOn ? day(card.dueOn, locale) : null}
            href={card.href}
            action={say(actionKey.move)}
            labels={labels}
          />
        ) : (
          <MoveCard
            tag={tag(card.id)}
            verb={verbOf[card.kind]}
            object={say(objectKey[card.kind])}
            holder={card.holder}
            context={cardContext(card)}
            href={card.href}
            action={cardAction(card)}
            labels={labels}
          />
        )}
      </li>
    )),
  ];
  const items = allItems.filter((item) => shown(String(item.key)));
  const nothing = items.length === 0;
  // The Today card takes the one most important Move out of the list below it, so the same link is never shown
  // twice and the page is no longer. It is picked from the cards this view shows (a journey view picks within it).
  const today = pickTodayMove(
    { ...model, cards: model.cards.filter((card) => shown(card.id)) },
    { unread: unread.filter((reply) => shown(`reply:${reply.requestId}`)) },
  );
  const rest = today ? items.filter((item) => String(item.key) !== today.id) : items;
  const todayCard = today?.card ?? null;
  // The Today card is the first thing shown, so one row fewer opens before "Show more": the page is no longer.
  const rowsShown = today ? firstShown - 2 : firstShown;
  const cards = leadFirst(journey ? journeys.filter((card) => card.journey === journey) : journeys);
  const waiting = model.waiting.filter((row) => shown(row.id));
  const lanesId = useId();
  const participant = !journey ? (facts?.participant ?? null) : null;
  // The latest request has its own card only when no journey card already shows it. v18's Home has no such card: its
  // In progress rows hold every request.
  const latestShown =
    !home &&
    model.latest &&
    !cards.some((card) => card.kind === 'request' && card.id === model.latest?.id) &&
    (!journey || latestItem?.journey === journey)
      ? model.latest
      : null;
  // One link per destination: a journey card whose page a task above already opens (Today, the list or the latest
  // request) keeps its facts and drops its own link.
  const progress = (home?.progress ?? []).filter(
    (row) =>
      (!journey || row.journey === journey) && (!business || row.workspaceId === business.id),
  );
  const linkedAbove = new Set([
    ...unread.filter((reply) => shown(`reply:${reply.requestId}`)).map((reply) => reply.href),
    ...model.cards.filter((card) => shown(card.id)).map((card) => card.href),
    ...(latestShown ? [latestShown.href] : []),
    ...progress.slice(0, progressShown).map((row) => row.href),
  ]);

  const waitingLine = (row: WaitingRow) =>
    row.kind === 'move'
      ? (row.title ?? '')
      : row.kind === 'quote'
        ? say('move.wait.quote')
        : row.kind === 'company'
          ? say('move.wait.company')
          : (labels.road.sublines[row.status as keyof typeof labels.road.sublines] ??
            labels.road.sublines.ACTIVE);

  const count = items.length;
  // The summary never claims more than the page could read: an unreadable source, a list cut short or
  // workspaces left unread make "all caught up" and "everything else is moving" unprovable.
  const incomplete = unreadable || partial || skippedWorkspaces > 0;
  const where = journey ? ` in ${words[journey].toLowerCase()}` : '';
  // Customer account v18 (canvas, 3 Dec 2026) went back to "needs you"; "your attention" was the 29 Nov wording.
  const you = 'you';
  const needs =
    count === 1 ? `One thing needs ${you}${where}` : `${count} things need ${you}${where}`;
  // A journey view shows only tasks the work list could sort. Tasks it could not sort, or a work list that was
  // not read in full, mean the view may miss some: it says so and points to All, never "nothing needs you".
  const unsorted = allItems.filter((item) => !taskJourneys[String(item.key)]).length;
  const unsortedWords =
    unsorted === 1
      ? `One more thing needs ${you} under All.`
      : `${unsorted} more things need ${you} under All.`;
  // A waiting row with no journey is hidden by a journey filter too, so a lane must not say nothing waits.
  const unsortedWaiting = model.waiting.filter((row) => !taskJourneys[row.id]).length;
  const journeyGap = !!journey && (unsorted > 0 || unsortedWaiting > 0 || sortIncomplete);
  // v18: a chosen business shows the tasks the work list placed in it. A task it could not place (a company link, a
  // service quote) is not hidden silently: the view says so and points to All Businesses.
  const unplaced = business
    ? allItems.filter((item) => !home?.taskWork[String(item.key)]).length
    : 0;
  const unplacedWords =
    unplaced === 1
      ? `One more thing needs ${you} under All Businesses.`
      : `${unplaced} more things need ${you} under All Businesses.`;
  const filterGap = journeyGap || unplaced > 0;
  // A zero is only said when the view is complete: a cut-short, unread or unsorted view says "not known yet".
  const uncertain = incomplete || filterGap;
  const lede = filterGap
    ? nothing
      ? {
          head: `Nothing sorted into ${journey ? words[journey].toLowerCase() : 'this business'} needs ${you}.`,
          body:
            unsorted > 0 && journeyGap
              ? unsortedWords
              : unplaced > 0
                ? unplacedWords
                : `This view may not show everything${where} yet.`,
        }
      : {
          head: `${needs} so far.`,
          body:
            unsorted > 0 && journeyGap
              ? unsortedWords
              : unplaced > 0
                ? unplacedWords
                : 'This view may not show everything yet.',
        }
    : incomplete
      ? nothing
        ? {
            head: `We cannot say yet what needs ${you}.`,
            body: 'This page may not show everything yet.',
          }
        : { head: `${needs} so far.`, body: 'This page may not show everything yet.' }
      : nothing
        ? journey
          ? { head: `Nothing needs ${you}${where} right now.`, body: 'Here is where it stands.' }
          : accountV18
            ? {
                head: 'Nothing needs you right now.',
                body: 'We will tell you here when something does.',
              }
            : { head: 'You are all caught up.', body: 'Here is where your work stands.' }
        : { head: `${needs}.`, body: 'Everything else is moving.' };

  // v18's Needs your attention cards: the Today pick first (the one most important task keeps leading, now as the
  // first card), then the rest in the order the list had. Titles and actions are the words the list already used.
  const tagFor = (id: string) => (journey ? null : (taskJourneys[id] ?? null));
  const referenceOf = (id: string, context?: string | null) =>
    [home?.taskWork[id]?.reference, context].filter(Boolean).join(' · ');
  const attention: AttentionItem[] = home
    ? [
        ...unread
          .filter((reply) => shown(`reply:${reply.requestId}`))
          .map((reply): AttentionItem => {
            const id = `reply:${reply.requestId}`;
            return {
              id,
              title: movePhrase(
                labels.move.phrase,
                labels.move.verbs.Read,
                say('move.card.reply.object'),
              ),
              journey: tagFor(id),
              context: referenceOf(
                id,
                fill(say('move.received'), { date: day(reply.received, locale) }),
              ),
              href: reply.href,
              action: 'Read Reply',
              mark: {
                label: say('move.card.reply.read'),
                onMark: () => mark(reply.requestId, reply.latestReplyAt),
              },
            };
          }),
        ...model.cards
          .filter((card) => shown(card.id))
          .map((card): AttentionItem => {
            const context = [
              cardContext(card),
              card.dueOn ? `${labels.move.due} ${day(card.dueOn, locale)}` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            return {
              id: card.id,
              title:
                card.kind === 'move'
                  ? `${card.verb} ${card.object ?? ''}`
                  : movePhrase(
                      labels.move.phrase,
                      labels.move.verbs[verbOf[card.kind]],
                      say(objectKey[card.kind]),
                    ),
              titleLang: card.kind === 'move' ? 'en' : undefined,
              journey: tagFor(card.id),
              context: referenceOf(card.id, context),
              href: card.href,
              action: cardAction(card),
            };
          }),
      ].sort((a, b) => Number(b.id === today?.id) - Number(a.id === today?.id))
    : [];
  const progressWorkspaces = home ? Object.keys(home.businessNames).length : 0;

  return (
    <div className="move-view" lang={html} dir={dir} data-account={home ? 'v18' : undefined}>
      <div className="move-hello">
        <div className="move-lede-block" lang="en" dir="ltr">
          <h1 className="move-lede">{lede.head}</h1>
          <p className="move-lede-body" role={incomplete || filterGap ? 'status' : undefined}>
            {lede.body}
            {journeyGap ? (
              <>
                {' '}
                <Link
                  prefetch={false}
                  className="text-link"
                  href="/account/move"
                  onClick={() => remember('all')}
                >
                  Show All
                </Link>
              </>
            ) : null}
            {incomplete ? (
              <>
                {' '}
                <a className="text-link" href="/account/move">
                  {unreadWords.retry}
                </a>
              </>
            ) : null}
          </p>
        </div>
        {present.length > 1 && !home ? (
          <nav className="move-seg" aria-label="Show work for" lang="en">
            <Link
              prefetch={false}
              href="/account/move"
              aria-current={journey ? undefined : 'page'}
              onClick={() => remember('all')}
            >
              All
              <NeedCount n={allItems.filter((item) => inBusiness(String(item.key))).length} />
            </Link>
            {present.map((j) => (
              <Link
                key={j}
                prefetch={false}
                href={`/account/move?journey=${j}`}
                aria-current={journey === j ? 'page' : undefined}
                onClick={() => remember(j)}
              >
                {words[j]}
                <NeedCount n={perJourney[j]} />
              </Link>
            ))}
          </nav>
        ) : null}
      </div>

      {home ? (
        <MoveV18Columns
          needHeading="Needs you"
          needCount={attention.length}
          need={
            <>
              {nothing && unreadable ? (
                <div className="move-empty" role="status" lang="en">
                  <p role="alert">
                    <strong>{v18ListWords.loadError}</strong>
                  </p>
                  <div className="move-empty-actions">
                    <a className="text-link ux-action" href="/account/move">
                      {unreadWords.retry}
                    </a>
                    <Link prefetch={false} className="text-link ux-action" href={startHref}>
                      {say('move.start')}
                    </Link>
                  </div>
                </div>
              ) : nothing && (journey || business) ? (
                <div className="move-empty" role="status" lang="en">
                  <p>
                    <strong>
                      Nothing here{where}
                      {business ? (
                        <>
                          {' for '}
                          <span dir="auto">{business.name}</span>
                        </>
                      ) : null}
                      .
                    </strong>{' '}
                    {unsorted > 0 && journeyGap
                      ? unsortedWords
                      : unplaced > 0
                        ? unplacedWords
                        : filterGap
                          ? 'Some work may not be sorted yet.'
                          : `Nothing ${journey ? 'in this journey' : 'in this business'} needs you right now.`}
                  </p>
                  <div className="move-empty-actions">
                    {journey ? (
                      <Link
                        prefetch={false}
                        className="text-link ux-action"
                        href="/account/move"
                        onClick={() => remember('all')}
                      >
                        Show All
                      </Link>
                    ) : null}
                    {business ? <ShowAllBusinesses /> : null}
                  </div>
                </div>
              ) : nothing ? (
                // Nothing needs the person. The heading above says so once; the way to start is in In progress when there is no work.
                <p className="move18-quiet" lang="en">
                  Nothing needs you right now.
                </p>
              ) : (
                <>
                  <AttentionCards items={attention} />
                  {noStorage && unread.length > 0 ? (
                    <p className="today-note" role="status" lang="en" dir="ltr">
                      {storageWords}
                    </p>
                  ) : null}
                </>
              )}
            </>
          }
          progressHeading="In progress"
          seeAll={
            progress.length > 0 ? (
              <Link
                prefetch={false}
                className="text-link move18-see-all"
                href="/account?view=work"
                lang="en"
              >
                See All
              </Link>
            ) : null
          }
          progress={
            progress.length > 0 ? (
              <ProgressList
                rows={progress}
                businessNames={!business && progressWorkspaces > 1 ? home.businessNames : {}}
                showTag={!journey}
                labels={labels.road}
                locale={locale}
              />
            ) : nothing && !uncertain && !unreadable && !journey && !business ? (
              <NoRequestsYet startHref={startHref} />
            ) : (
              <p className="move18-quiet" role={uncertain ? 'status' : undefined} lang="en">
                {uncertain
                  ? 'We cannot say yet what else is in progress. This list may not show everything.'
                  : journey || business
                    ? 'Nothing else is in progress here.'
                    : 'Nothing else is in progress right now.'}
              </p>
            )
          }
          aside={
            <>
              {home.nextMeeting ? <NextMeeting meeting={home.nextMeeting} /> : null}
              <RecentUpdates updates={home.updates ?? []} />
            </>
          }
          note={
            business && !(nothing && !unreadable) ? <BusinessNote name={business.name} /> : null
          }
        />
      ) : (
        <div className="move-grid">
          <div className="move-main">
            {today ? (
              <div className="move-today" data-kind={today.reply ? 'reply' : 'today'}>
                <TodayCard
                  heading={say('today.heading')}
                  tag={tag(today.id)}
                  title={
                    today.reply
                      ? movePhrase(
                          labels.move.phrase,
                          labels.move.verbs.Read,
                          say('move.card.reply.object'),
                        )
                      : (today.title ??
                        movePhrase(
                          labels.move.phrase,
                          labels.move.verbs[verbOf[todayCard!.kind as keyof typeof verbOf]],
                          say(objectKey[todayCard!.kind as keyof typeof objectKey]),
                        ))
                  }
                  titleLang={today.title ? 'en' : undefined}
                  context={
                    today.reply
                      ? fill(say('move.received'), { date: day(today.reply.received, locale) })
                      : cardContext(todayCard!)
                  }
                  holder={today.holder}
                  holderLabel={say('today.holds')}
                  holderWords={labels.holder}
                  dueLabel={labels.move.due}
                  due={today.dueOn ? longDay(today.dueOn, locale) : null}
                  href={today.href}
                  action={today.reply ? say('move.card.reply.action') : cardAction(todayCard!)}
                >
                  {today.reply ? (
                    <>
                      <button
                        type="button"
                        className="button button-secondary today-mark"
                        onClick={() => mark(today.reply!.requestId, today.reply!.latestReplyAt)}
                      >
                        {say('move.card.reply.read')}
                      </button>
                      {noStorage ? (
                        <p className="today-note" role="status" lang="en" dir="ltr">
                          {storageWords}
                        </p>
                      ) : null}
                    </>
                  ) : null}
                </TodayCard>
              </div>
            ) : null}

            <section className="move-card" aria-labelledby="move-you">
              <h2 id="move-you">{say('move.you.heading')}</h2>
              <span
                className="move-count"
                data-hot={nothing ? 'false' : 'true'}
                lang={nothing && uncertain ? 'en' : undefined}
                dir={nothing && uncertain ? 'ltr' : undefined}
              >
                <span className="sr-only">: </span>
                {nothing && uncertain ? 'Not known yet' : count}
              </span>
              <Explain
                className="move-head-key"
                name={labels.explain.holder.you.name}
                text={labels.explain.holder.you.text}
              >
                <i className="mr-holder-shape" data-holder="you" aria-hidden="true" />
              </Explain>
              {/* With work on the page the shortcuts give way, so the way to start a request stays here. */}
              {!nothing ? (
                <Link prefetch={false} className="move-card-link" href={startHref}>
                  <span>{say('move.start')}</span>
                  <CorridraIcon name="arrow" />
                </Link>
              ) : null}
              {nothing && unreadable ? (
                <div className="move-empty" role="status" lang="en">
                  <p>
                    <strong>{unreadWords.title}</strong> {unreadWords.text}
                  </p>
                  <div className="move-empty-actions">
                    <a className="text-link ux-action" href="/account/move">
                      {unreadWords.retry}
                    </a>
                    <Link prefetch={false} className="text-link ux-action" href={startHref}>
                      {say('move.start')}
                    </Link>
                  </div>
                </div>
              ) : nothing && journey ? (
                <div className="move-empty" role="status" lang="en">
                  <p>
                    <strong>Nothing here{where}.</strong>{' '}
                    {filterGap
                      ? unsorted > 0
                        ? unsortedWords
                        : 'Some work may not be sorted into a journey yet.'
                      : 'Nothing in this journey needs you right now.'}
                  </p>
                  <Link prefetch={false} className="text-link ux-action" href="/account/move">
                    Show All
                  </Link>
                </div>
              ) : nothing ? (
                <div className="move-empty" role="status">
                  <span className="move-empty-mark" aria-hidden="true">
                    <CorridraIcon name="check" />
                  </span>
                  <p>
                    <strong>{say('move.empty.title')}</strong> {say('move.empty.text')}
                  </p>
                  <div className="move-guide">
                    <span className="move-guide-mark" aria-hidden="true">
                      <CorridraIcon name="draft" />
                    </span>
                    <span className="move-guide-words" lang="en">
                      <b>Suggested next step</b>
                      <small>Tell us your goal. It takes a few minutes.</small>
                    </span>
                    <Link prefetch={false} className="button button-secondary" href={startHref}>
                      {say('move.start')}
                    </Link>
                  </div>
                </div>
              ) : rest.length === 0 ? null : (
                <div className="move-items">
                  <ul className="move-list">{rest.slice(0, rowsShown)}</ul>
                  {rest.length > rowsShown ? (
                    <details className="move-more">
                      <summary>
                        {fill(say('move.more'), { count: rest.length - rowsShown })}
                      </summary>
                      <ul className="move-list">{rest.slice(rowsShown)}</ul>
                    </details>
                  ) : null}
                </div>
              )}
            </section>
          </div>

          <div className="move-side">
            {latestShown ? (
              <section className="move-card" aria-labelledby="move-latest">
                <h2 id="move-latest">{say('move.empty.latest')}</h2>
                <Link prefetch={false} className="move-card-link" href={latestShown.href}>
                  <span>{say('move.wait.open')}</span>
                  <CorridraIcon name="arrow" />
                </Link>
                <div className="move-latest">
                  {latestItem?.title ? (
                    <p className="move-latest-title" dir="auto">
                      {latestItem.title}
                    </p>
                  ) : null}
                  <p className="move-latest-top">
                    <span className="move-latest-sent">
                      {latestItem?.journey ? `${journeyWords[latestItem.journey]} · ` : ''}
                      {fill(say('move.received'), {
                        date: day(latestShown.createdAt.slice(0, 10), locale),
                      })}
                    </span>
                    {latestItem?.statusWords ? (
                      <span className="move-badge" lang="en">
                        {latestItem.statusWords}
                      </span>
                    ) : null}
                  </p>
                  {latestShown.status ? (
                    <StageBar status={latestShown.status} labels={labels.road} named />
                  ) : null}
                </div>
              </section>
            ) : null}
            <section className="move-card" aria-labelledby="move-others">
              <h2 id="move-others">{say('move.others.heading')}</h2>
              <span
                className="move-count"
                lang={uncertain ? 'en' : undefined}
                dir={uncertain ? 'ltr' : undefined}
              >
                {uncertain ? `${waiting.length} so far` : waiting.length}
              </span>
              <div className="move-lanes">
                {laneHolders
                  .map((h) => ({ h, rows: waiting.filter((row) => row.holder === h) }))
                  .map(({ h, rows }) => (
                    <section
                      key={h}
                      className="move-lane"
                      data-holder={h}
                      aria-labelledby={`${lanesId}-${h}`}
                    >
                      <h3 className="move-lane-head" id={`${lanesId}-${h}`}>
                        <Explain
                          name={labels.explain.holder[h].name}
                          text={labels.explain.holder[h].text}
                        >
                          <i className="mr-holder-shape" data-holder={h} aria-hidden="true" />
                        </Explain>
                        <span className="move-lane-count" lang="en" dir="ltr">
                          {rows.length > 0
                            ? uncertain
                              ? `${rows.length} so far`
                              : rows.length
                            : uncertain
                              ? 'Not known yet'
                              : '0, nothing waiting'}
                        </span>
                      </h3>
                      {rows.length > 0 ? (
                        <details className="move-lane-more move-more">
                          <summary lang="en" dir="ltr">
                            {rows.length === 1 ? 'Show 1 Request' : `Show ${rows.length} Requests`}
                          </summary>
                          <RowList
                            label={say('move.others.heading')}
                            title="Request"
                            columns={[{ name: 'Held by' }, { name: 'Where it stands' }]}
                            lang="en"
                          >
                            {rows.map((row) => {
                              const title =
                                row.kind !== 'move' && row.title
                                  ? row.title
                                  : fill(say('move.received'), {
                                      date: row.received ? day(row.received, locale) : '',
                                    });
                              return (
                                <RowLink
                                  key={row.id}
                                  href={row.href}
                                  title={title}
                                  cells={[
                                    {
                                      name: 'Held by',
                                      value: labels.holder[row.holder],
                                    },
                                    {
                                      name: 'Where it stands',
                                      value: waitingLine(row),
                                      lang: row.kind === 'move' ? 'en' : undefined,
                                    },
                                  ]}
                                />
                              );
                            })}
                          </RowList>
                        </details>
                      ) : null}
                    </section>
                  ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {!home && (cards.length > 0 || participant) ? (
        <section className="move-journeys" aria-labelledby="move-journeys" lang="en">
          <h2 id="move-journeys" className="sr-only">
            Your Journeys: {cards.length + (participant ? 1 : 0)}
          </h2>
          {cards.map((card, index) => (
            <JourneyCardView
              key={card.journey}
              card={card}
              lead={index === 0}
              linked={!linkedAbove.has(card.href)}
              words={words}
              facts={facts?.[card.journey] ?? null}
              labels={labels.road}
              locale={locale}
            />
          ))}
          {participant ? <ParticipantCard facts={participant} /> : null}
        </section>
      ) : null}

      {skippedWorkspaces > 0 ? (
        <p className="move-explainer" role="note">
          {fill(say('move.capped'), { count: moveWorkspaceCap })}
        </p>
      ) : null}
      {unreadable && !nothing ? (
        <p className="move-explainer" role="note" lang="en">
          {unreadWords.some}{' '}
          <a className="text-link" href="/account/move">
            {unreadWords.retry}
          </a>
        </p>
      ) : null}
      {partial ? (
        <p className="move-explainer" role="note">
          {say('move.partial')}
        </p>
      ) : null}
    </div>
  );
}
