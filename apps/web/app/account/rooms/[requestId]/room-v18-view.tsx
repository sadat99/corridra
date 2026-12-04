'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useId, useMemo, useState } from 'react';
import type { DeliveryReport } from '@corridra/delivery/report';
import { realCustomerInput } from '@corridra/domain/customer-input-mode';
import { CorridraIcon } from '../../../../components/corridra-icon';
import { useLanguage } from '../../../../components/language-provider';
import { ModeLabel, StageBar, mrLabelsFor } from '../../../../components/mr';
import { JourneyMismatchNote } from '../../../../components/ux/journey-mismatch-note';
import { fill } from '../../../../lib/i18n/fill';
import { localeMeta } from '../../../../lib/i18n/locales';
import { translate, type MessageKey } from '../../../../lib/i18n/messages';
import { roadRecords } from '../../../../lib/room';
import { v18JourneyWords, v18RoomWords } from '../../../../lib/ux/account-v18-words';
import { customerStatusLabel } from '../../../../lib/ux/customer-road';
import { formatDateTime } from '../../../../lib/ux/format';
import { roomTabHref } from '../../../../lib/ux/room-tabs';
import { classifyObjective } from '../../../../lib/work-items/classify';
import { StoredRoute } from '../../move/move-v18';
import { StatusPill } from '../../move/status-pill';
import { SavedCommercialReport } from '../../missions/saved-commercial-report';
import { requestTitle } from '../../request-words';
import { useRoomDetail } from './room-data';
import { RoomHelpCard } from './room-help';
import { useMessageState, RoomMessages } from './room-messages';
import type { RoomViewProps } from './room-props';
import { RoomSave } from './room-save';
import {
  RoomInReport,
  RoomProposal,
  RoomResultsEmpty,
  RoomResultsList,
  RoomSteps,
  proposedMeetings,
} from './room-sections';
import { RoomAnswers, RoomBand, RoomCrumb, RoomTabLinks } from './room-v18';
import { RoomWithdrawCard, useRoomWithdrawal } from './room-withdraw';
import './room-view.css';
import './room-frame.css';
import './room-budget.css';

const journeyKey = { SOURCE: 'source', SELL: 'sell', ORGANISE: 'organise' } as const;
const words = v18RoomWords;

/**
 * The request Room on customer account v18 (canvas, owner, 3 Dec 2026): who and what the request is, where it stands, the
 * one next step, and four views as links (Overview, Results, Messages, Details). It adds no data of its own: the request,
 * the report, the withdrawal command and the message module are read as before, and a part whose command is not open is
 * not drawn.
 */
export function RoomV18View({
  requestId,
  subject,
  issuer,
  link,
  serviceRequestsEnabled = false,
  decisionsEnabled = false,
  specificationConfirmationsEnabled = false,
  memberAccess = false,
  tab = 'overview',
  landed = false,
  task,
  hintClosed = false,
  unreadable = false,
  reference,
  business,
}: RoomViewProps) {
  const router = useRouter();
  const { locale } = useLanguage();
  const say = (key: MessageKey) => translate(locale, key);
  const labels = useMemo(() => mrLabelsFor(locale), [locale]);
  const { html, dir } = localeMeta[locale];
  const { detail, state, retry } = useRoomDetail(requestId, subject, issuer);
  const messages = useMessageState({ subject, issuer });
  const withdrawal = useRoomWithdrawal(requestId, subject, issuer);
  const [report, setReport] = useState<{ data: DeliveryReport | null; status: string }>({
    data: null,
    status: 'loading',
  });
  // The report saved in this visit, from its confirmed receipt, before the server's next answer names it too.
  const [saved, setSaved] = useState<{ assignmentId: string; resourceId: string } | null>(null);
  // Reports the server refused in this visit are gone from the offer.
  const [refused, setRefused] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ text: string; alert: boolean } | null>(null);
  const [undoing, setUndoing] = useState(false);
  const bandId = useId();

  const onReport = useCallback((data: DeliveryReport | null, status: string) => {
    setReport({ data, status });
  }, []);

  const original = detail?.original ?? null;
  const title = requestTitle(original) ?? (original?.objective?.trim() || '…');
  const family = classifyObjective(original?.objective);
  const journey = family === 'UNCLASSIFIED' ? null : family;
  const sell = family === 'SELL';
  const from = (original?.experience?.companyCountry ?? original?.companyCountry)?.trim();
  const to = (original?.market ?? original?.marketCode ?? original?.experience?.marketCode)?.trim();
  const budget = original?.experience?.requirements;

  const savedResourceId = saved?.resourceId ?? link.savedResourceId;
  const hasReport = link.reportAvailable || !!saved;
  const saveTask = saved || unreadable ? null : task;
  const toSave = (
    saveTask?.kind === 'save'
      ? [saveTask.report]
      : saveTask?.kind === 'choose'
        ? saveTask.reports
        : []
  ).filter((one) => !refused.includes(one.assignmentId));
  const mission = report.data?.missions[0] ?? null;
  const companies = mission?.experience?.shortlist ?? [];
  const noun = sell ? 'buyer' : 'supplier';
  const status = detail?.progress?.status ?? null;
  const unread = unreadable && !saved;
  const bandKind = withdrawal.state.withdrawn
    ? 'withdrawn'
    : unread
      ? 'unreadable'
      : hasReport
        ? 'report'
        : status === 'DRAFT' || status === 'QUALIFICATION' || !status
          ? 'received'
          : 'progress';
  const subline = status
    ? (labels.road.sublines[status as keyof typeof labels.road.sublines] ?? null)
    : null;
  const day = (value: string) => formatDateTime(value, { locale });
  const askHref = `${roomTabHref(requestId, 'messages')}#compose`;
  const statusPill = withdrawal.state.withdrawn
    ? { words: words.band.withdrawn.eyebrow, tone: 'unknown' as const }
    : hasReport && !unread
      ? {
          words: companies.length
            ? `Report ready: ${companies.length} ${noun}${companies.length === 1 ? '' : 's'}`
            : 'Report ready',
          tone: 'positive' as const,
        }
      : { words: status ? customerStatusLabel(status, true).label : '', tone: undefined };

  async function undo() {
    if (undoing) return;
    setUndoing(true);
    setNotice(null);
    const result = await withdrawal.undo();
    setUndoing(false);
    setNotice(
      result.ok
        ? { text: words.details.undone, alert: false }
        : { text: result.message, alert: true },
    );
  }

  const band =
    bandKind === 'withdrawn' ? (
      <RoomBand
        id={bandId}
        tone="grey"
        eyebrow={words.band.withdrawn.eyebrow}
        title={words.band.withdrawn.title}
        body={words.band.withdrawn.body}
      >
        {withdrawal.state.open ? (
          <button
            type="button"
            className="button button-secondary"
            aria-disabled={undoing}
            onClick={() => void undo()}
          >
            {words.band.withdrawn.action}
          </button>
        ) : null}
      </RoomBand>
    ) : bandKind === 'unreadable' ? (
      <RoomBand
        id={bandId}
        tone="dark"
        eyebrow={words.band.eyebrow}
        title={words.band.unreadable.title}
        body={words.band.unreadable.body}
      >
        <button type="button" className="button" onClick={() => router.refresh()}>
          {words.band.unreadable.action}
        </button>
      </RoomBand>
    ) : bandKind === 'report' ? (
      <RoomBand
        id={bandId}
        tone="light"
        eyebrow={words.band.eyebrow}
        title={
          companies.length
            ? words.band.report.found(companies.length, noun)
            : words.band.report.ready
        }
        body={words.band.report.body}
      >
        <Link prefetch={false} className="button" href={roomTabHref(requestId, 'results')}>
          {words.band.report.action}
        </Link>
      </RoomBand>
    ) : (
      <RoomBand
        id={bandId}
        tone="dark"
        eyebrow={words.band.eyebrow}
        title={bandKind === 'received' ? words.band.received.title : (subline ?? '')}
        body={bandKind === 'received' ? words.band.received.body : words.band.inProgress.body}
      >
        {messages.open ? (
          <Link prefetch={false} className="button" href={askHref}>
            {words.band.received.action}
          </Link>
        ) : null}
      </RoomBand>
    );

  const proposal = mission ? proposedMeetings(mission.itinerary)[0] : undefined;
  const ready = hasReport && !unread;

  return (
    <div
      className="room"
      data-room="request"
      data-account="v18"
      lang={html}
      dir={dir}
      data-journey={journey ? journeyKey[journey] : undefined}
    >
      {!(state === 'ready' && detail?.available && detail.progress) ? (
        <h1 className="room18-title" lang="en">
          Your request
        </h1>
      ) : null}
      {state === 'loading' && (
        <p role="status" aria-busy="true">
          {say('room.loading')}
        </p>
      )}
      {state === 'denied' && (
        <div role="alert">
          <p>{say('room.denied')}</p>
          <a className="text-link" href="/signin">
            Sign in
          </a>
        </div>
      )}
      {state === 'unavailable' && <p role="status">{say('room.failed')}</p>}
      {state === 'failed' && (
        <p role="alert">
          {say('room.failed')}{' '}
          <button type="button" className="text-link" onClick={retry}>
            Retry
          </button>
        </p>
      )}
      {state === 'ready' && detail && !detail.available && <p role="status">{say('room.gone')}</p>}
      {state === 'ready' && detail?.available && detail.progress && (
        <>
          <JourneyMismatchNote family={family} />
          {landed ? (
            <p className="room18-landed" role="status" lang="en">
              <CorridraIcon name="check" />
              {words.sent(reference)}
            </p>
          ) : null}
          <header className="room18-head">
            <div className="room18-id">
              <RoomCrumb />
              <h1 dir="auto">{title}</h1>
              <div className="room18-chips" lang="en">
                {journey ? (
                  <span className="room-tag" data-journey={journeyKey[journey]}>
                    {v18JourneyWords[journeyKey[journey]]}
                  </span>
                ) : null}
                {from && to ? (
                  <span className="room-route">
                    <StoredRoute route={{ from, to }} />
                  </span>
                ) : null}
                {statusPill.words ? (
                  <StatusPill words={statusPill.words} tone={statusPill.tone} />
                ) : null}
                <ModeLabel real={realCustomerInput()} labels={labels.mode} />
              </div>
              <p className="room-meta">
                {reference ? (
                  <>
                    <span data-request-reference>{reference}</span>
                    {' · '}
                  </>
                ) : null}
                {fill(say('room.received'), { date: day(detail.progress.receivedAt) })}
              </p>
            </div>
            <div className="room18-stage">
              <StageBar
                status={detail.progress.status}
                records={roadRecords(link)}
                labels={labels.road}
                name={title}
                variant="row"
              />
            </div>
          </header>

          {band}
          {notice ? (
            <p role={notice.alert ? 'alert' : 'status'} className="room-note" lang="en">
              {notice.text}
            </p>
          ) : null}
          {hintClosed && !saved ? (
            <p role="status" className="room-note" lang="en">
              This report is no longer open to you.{' '}
              <Link prefetch={false} className="text-link" href="/account?view=results">
                See Reports
              </Link>
            </p>
          ) : null}

          <RoomTabLinks requestId={requestId} current={tab} />

          <div className="room18-panel">
            {tab === 'overview' ? (
              <div className="room18-two">
                {ready ? (
                  <>
                    {proposal ? <RoomProposal meeting={proposal} requestId={requestId} /> : null}
                    {companies.length > 0 ? (
                      <RoomInReport
                        companies={companies}
                        noun={sell ? 'Buyers' : 'Suppliers'}
                        delivered={mission?.reviewedAt ?? null}
                      />
                    ) : null}
                  </>
                ) : (
                  <RoomSteps received={bandKind === 'received'} />
                )}
                {serviceRequestsEnabled ? <RoomHelpCard requestId={requestId} /> : null}
              </div>
            ) : null}

            {tab === 'results' ? (
              !hasReport ? (
                <RoomResultsEmpty />
              ) : savedResourceId ? (
                report.status === 'loading' ? (
                  <p role="status" aria-busy="true" className="room-note" lang="en">
                    {words.results.loading}
                  </p>
                ) : report.status === 'ready' ? (
                  <RoomResultsList
                    companies={companies}
                    noun={sell ? 'Buyers' : 'Suppliers'}
                    itinerary={mission?.itinerary ?? []}
                    locale={locale}
                    meetingNoun={sell ? 'Meeting' : 'Visit'}
                  />
                ) : (
                  <div role="alert" className="room-note" lang="en">
                    <p>{words.results.unreadable}</p>
                    <button type="button" className="button" onClick={() => router.refresh()}>
                      {words.results.retry}
                    </button>
                  </div>
                )
              ) : toSave.length > 0 ? (
                <section className="room18-card" aria-labelledby="room18-ready" lang="en">
                  <h3 id="room18-ready">{words.results.readyTitle}</h3>
                  <p className="room-note">{words.results.readyBody}</p>
                  <RoomSave
                    reports={toSave}
                    subject={subject}
                    issuer={issuer}
                    onSaved={(assignmentId, resourceId) => {
                      setSaved({ assignmentId, resourceId });
                      setReport({ data: null, status: 'loading' });
                      router.replace(roomTabHref(requestId, 'results'), { scroll: false });
                    }}
                    onRefused={(id) => setRefused((ids) => [...ids, id])}
                  />
                </section>
              ) : (
                <section className="room18-card" aria-labelledby="room18-library" lang="en">
                  <h3 id="room18-library">{words.results.readyTitle}</h3>
                  <p className="room-note">{words.results.inLibrary}</p>
                  <Link prefetch={false} className="button" href="/account?view=results">
                    {words.results.library}
                  </Link>
                </section>
              )
            ) : null}

            {tab === 'messages' ? (
              <RoomMessages
                requestId={requestId}
                scope={{ subject, issuer }}
                state={messages}
                earlierReplies={detail.progress.replies}
              />
            ) : null}

            {tab === 'details' ? (
              <div className="room18-stack">
                <RoomAnswers
                  original={original}
                  route={from && to ? { from, to } : null}
                  business={business}
                  budget={
                    budget?.budgetMinor && budget.currency
                      ? {
                          minor: budget.budgetMinor,
                          currency: budget.currency,
                          basis: budget.budgetBasis,
                        }
                      : null
                  }
                />
                <RoomWithdrawCard
                  withdrawal={withdrawal.state}
                  reasonShared={messages.reasonShared}
                  onWithdraw={withdrawal.withdraw}
                  onUndo={() => void undo()}
                  undoing={undoing}
                />
                <p className="room-note" lang="en">
                  {words.details.notice}
                </p>
              </div>
            ) : null}
          </div>

          {savedResourceId ? (
            <div lang="en" dir="ltr" className="room-report">
              <SavedCommercialReport
                resourceId={savedResourceId}
                subject={subject}
                issuer={issuer}
                decisionsEnabled={decisionsEnabled}
                specificationConfirmationsEnabled={specificationConfirmationsEnabled}
                lenses
                section="none"
                onReport={onReport}
                memberAccess={memberAccess}
              />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
