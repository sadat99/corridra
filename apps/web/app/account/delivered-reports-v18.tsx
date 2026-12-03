// Delivered reports on My Work's Results tab in customer account v18 (canvas artboard 23). The same reports, read the
// same way and behind the same session proof as before (delivered-reports.tsx), drawn as rows: the report, a second
// line with its journey, reference, request and business, its date and its state. Nothing here is invented: the
// journey, reference, request title and business come from the work list, and a report whose request the list does not
// hold simply has a shorter second line.
import type {
  CustomerDeliveredReportService,
  DeliveredReport,
} from '@corridra/auth/customer-delivered-reports';
import { EmptyState } from '../../components/ux/empty-state';
import { ShowAllBusinesses } from '../../components/ux/acting-for-menu';
import { foundations } from '../../lib/foundations';
import { formatDate } from '../../lib/ux/format';
import { v18Count } from '../../lib/ux/account-v18-words';
import { reportsInJourney, type JourneyReportScope } from '../../lib/work-items/journey-scope';
import type { WorkList } from '../../lib/work-items/types';
import { ReportsNotSorted } from '../../components/ux/journey-not-sorted';
import { StatusPill } from './move/status-pill';
import { journeyOfFamily, type Journey } from './move/journeys';
import { MyWorkRow, RowLine } from './my-work-row-v18';
import './library-ac1.css';
import './my-work-v18.css';

/** The delivered-reports service returns at most this many (packages/auth customer-delivered-reports.ts), so a full page may be longer. */
export const deliveredReadCap = 50;

/** The empty Reports tab (canvas, 3 Dec 2026): where reports come from, and that nothing has to be saved for them to show. */
export const emptyReports =
  'Reports appear here when the Corridra team delivers them. You do not need to save anything.';

export type DeliveredRead =
  | { state: 'unavailable' }
  | { state: 'failed' }
  | { state: 'ok'; reports: DeliveredReport[] };

/** Reads the person's delivered reports once, so the page can count them and draw them from the one read. Never throws. */
export async function readDelivered(subject: string, issuer: string): Promise<DeliveredRead> {
  const s = foundations();
  const service = (s as unknown as { customerDeliveredReports?: CustomerDeliveredReportService })
    ?.customerDeliveredReports;
  if (!s || !service) return { state: 'unavailable' };
  try {
    await s.ready;
    return { state: 'ok', reports: await service.list(subject, issuer) };
  } catch {
    return { state: 'failed' };
  }
}

export type RequestContext = {
  journey: Journey | null;
  reference?: string;
  title: string | null;
  workspaceId: string;
};

/** What the work list says about each request, by request id. */
export function requestContexts(list: Pick<WorkList, 'items'>): Map<string, RequestContext> {
  return new Map(
    list.items
      .filter((item) => item.kind === 'request')
      .map((item) => [
        item.id,
        {
          journey: journeyOfFamily(item.family),
          ...(item.reference ? { reference: item.reference } : {}),
          title: item.title,
          workspaceId: item.workspaceId,
        },
      ]),
  );
}

/** The reports this page shows: a journey's scope, then the business Acting for. `unplaced` are reports of a request the list does not hold. */
export function shownDelivered(
  reports: DeliveredReport[],
  contexts: Map<string, RequestContext>,
  scope: JourneyReportScope | undefined,
  business: { id: string } | null,
) {
  const { shown, unsorted } = reportsInJourney(reports, scope);
  if (!business) return { shown, unsorted, unplaced: 0 };
  const inBusiness = shown.filter(
    (report) => contexts.get(report.requestId)?.workspaceId === business.id,
  );
  const unplaced = shown.filter((report) => !contexts.has(report.requestId)).length;
  return { shown: inBusiness, unsorted, unplaced };
}

/** The count on the Delivered segment: the number shown, "N+" when the service may hold more than it returned. */
export function deliveredCount(read: DeliveredRead, shown: number): string | undefined {
  return read.state === 'ok' ? v18Count(shown, read.reports.length >= deliveredReadCap) : undefined;
}

export function DeliveredReportsV18({
  read,
  contexts,
  names,
  scope,
  journey,
  business,
  showEmpty,
}: {
  read: DeliveredRead;
  contexts: Map<string, RequestContext>;
  /** Business names by workspace id. */
  names: Map<string, string>;
  scope?: JourneyReportScope;
  journey?: string;
  business: { id: string; name: string } | null;
  /** The Delivered tab holds nothing else, so an empty list says so instead of leaving the tab blank. */
  showEmpty: boolean;
}) {
  const none = (words: string) =>
    showEmpty ? <EmptyState icon="inbox">{words}</EmptyState> : null;
  if (read.state === 'unavailable') return none(emptyReports);
  if (read.state === 'failed')
    return (
      <section
        className="detail-card library-card"
        aria-labelledby="delivered-reports-heading"
        lang="en"
      >
        <h2 id="delivered-reports-heading">Reports for your requests</h2>
        <p role="status">
          Your reports could not be loaded just now. Nothing was lost. Refresh this page to try
          again.
        </p>
      </section>
    );
  if (read.reports.length === 0) return none(emptyReports);
  const { shown, unsorted, unplaced } = shownDelivered(read.reports, contexts, scope, business);
  const showBusiness = !business && names.size > 1;
  return (
    <section className="work18" aria-labelledby="delivered-reports-heading">
      <h2 id="delivered-reports-heading" className="sr-only">
        Reports for your requests
      </h2>
      {unsorted ? <ReportsNotSorted /> : null}
      {shown.length === 0 ? (
        <p className="work18-empty" lang="en">
          {business ? (
            <>
              No reports have been delivered for <span dir="auto">{business.name}</span> yet.
            </>
          ) : (
            `No reports have been delivered in ${journey} yet.`
          )}
        </p>
      ) : (
        <div className="work18-rows">
          <ul aria-label="Delivered reports">
            {shown.map((report) => {
              const context = contexts.get(report.requestId);
              const date = report.publishedAt ? formatDate(report.publishedAt) : '';
              const parts = [
                context?.reference ? { text: context.reference, lang: 'en' } : null,
                context?.title ? { text: context.title } : null,
              ].filter((part): part is { text: string; lang?: string } => !!part);
              return (
                <MyWorkRow
                  key={report.id}
                  kind="report"
                  title={report.title}
                  href={report.href}
                  line={
                    <RowLine
                      journey={context?.journey ?? null}
                      parts={parts}
                      business={
                        showBusiness && context ? names.get(context.workspaceId) : undefined
                      }
                    />
                  }
                  middle={
                    date ? (
                      <time dateTime={report.publishedAt} lang="en">
                        <span className="sr-only">Published </span>
                        {date}
                      </time>
                    ) : null
                  }
                  pill={<StatusPill words="Published" tone="positive" />}
                />
              );
            })}
          </ul>
        </div>
      )}
      {business && unplaced > 0 ? (
        <p className="work18-quiet" role="note" lang="en">
          {unplaced === 1
            ? '1 report is not shown because we could not tell which business it belongs to. '
            : `${unplaced} reports are not shown because we could not tell which business they belong to. `}
          <ShowAllBusinesses />
        </p>
      ) : null}
    </section>
  );
}
