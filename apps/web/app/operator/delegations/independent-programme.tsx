'use client';
// One independent organiser programme (S07), read only: the latest public page's facts, counts and page history from
// the staff desk (owner and admin, fresh authenticator check). Nothing about a person is shown or read: no name,
// statement, contact, note, price or fee. The organiser decides everything; nothing here acts on the programme.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessState } from '../../../components/access-state';
import { wsLane3En as words } from '../../../lib/i18n/ws/ws-lane3';
import { applicationStatusLabels } from '../../../lib/programme-application-queue';
import { formatDate } from '../../../lib/ux/format';
import {
  applicationTotal,
  dayOf,
  pageStateWords,
  readFailure,
  readIndependentProgramme,
  type IndependentProgrammeAnswer,
} from './delegations-read';
import { Fact, ProgrammeTabs } from './programme-tabs';
import './delegations.css';

const day = (value: string) => formatDate(dayOf(value), { timeZone: 'UTC' });

export function IndependentProgramme({
  tenant,
  programmeId,
}: {
  tenant: string;
  programmeId: string;
}) {
  const [data, setData] = useState<IndependentProgrammeAnswer | null>(null);
  const [failure, setFailure] = useState<{ status: number; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useRef(0);
  const load = useCallback(async () => {
    const token = ++run.current;
    setBusy(true);
    setFailure(null);
    try {
      const fresh = await readIndependentProgramme(tenant, programmeId);
      if (token === run.current) setData(fresh);
    } catch (error) {
      if (token === run.current) setFailure(readFailure(error, words['l3.del.detail.failed']));
    } finally {
      if (token === run.current) setBusy(false);
    }
  }, [tenant, programmeId]);
  useEffect(() => {
    // The read asks for the authenticator code in place when the check has lapsed; it changes nothing.
    void Promise.resolve().then(load);
  }, [load]);
  if (failure?.status === 403)
    return (
      <AccessState kind="denied">
        <p>{failure.text}</p>
      </AccessState>
    );
  if (failure?.status === 503)
    return (
      <AccessState kind="unavailable">
        <p>{words['l3.del.independent.unavailable']}</p>
      </AccessState>
    );
  if (failure)
    return (
      <div className="del-failure">
        <p role="alert">{failure.text}</p>
        <button
          type="button"
          className="button button-secondary"
          disabled={busy}
          onClick={() => void load()}
        >
          {words['l3.del.tryAgain']}
        </button>
      </div>
    );
  if (!data) return <p role="status">{words['l3.del.loading']}</p>;
  const statuses = Object.entries(data.counts.applications);
  return (
    <div className="del-programme">
      <ProgrammeTabs
        name={data.title}
        panels={{
          overview: (
            <section className="del-section" aria-label={words['l3.del.tab.overview']}>
              <dl className="del-facts">
                <Fact label={words['l3.del.organiser']}>
                  <span dir="auto">{data.organiser}</span>
                </Fact>
                <Fact label={words['l3.del.pageState']}>
                  <span className="ux-badge">{pageStateWords(data.pageState)}</span>
                </Fact>
                <Fact label={words['l3.del.pageVersion']}>{data.pageVersion}</Fact>
                <Fact label={words['l3.del.published']}>
                  <time dateTime={data.publishedAt}>{formatDate(data.publishedAt)}</time>
                </Fact>
                <Fact label={words['l3.del.closesAt']}>
                  <time dateTime={data.closesAt}>{formatDate(data.closesAt)}</time>
                </Fact>
                <Fact label={words['l3.del.archived']}>
                  {data.archived === undefined
                    ? words['l3.del.unknown']
                    : data.archived
                      ? words['l3.del.archived.yes']
                      : words['l3.del.archived.no']}
                </Fact>
              </dl>
              <h2 className="del-subhead">{words['l3.del.fees.heading']}</h2>
              <p>{words['l3.del.fees.independent']}</p>
            </section>
          ),
          people: (
            <section className="del-section" aria-label={words['l3.del.tab.people']}>
              <dl className="del-facts">
                <Fact label={words['l3.del.applications']}>{applicationTotal(data)}</Fact>
                <Fact label={words['l3.del.registrations']}>{data.counts.registrations}</Fact>
                <Fact label={words['l3.del.places']}>
                  {data.counts.places === undefined
                    ? words['l3.del.unknown']
                    : data.counts.capacity === undefined
                      ? data.counts.places
                      : `${data.counts.places} ${words['l3.del.placesOf']} ${data.counts.capacity}`}
                </Fact>
              </dl>
              {statuses.length === 0 ? (
                <p className="ux-empty">{words['l3.del.applicationsNone']}</p>
              ) : (
                <ul className="del-counts">
                  {statuses.map(([status, n]) => (
                    <li key={status}>
                      <span className="ux-badge">{applicationStatusLabels[status] ?? status}</span>{' '}
                      {n}
                    </li>
                  ))}
                </ul>
              )}
              <p className="del-note">{words['l3.del.applicationsNote']}</p>
            </section>
          ),
          schedule: (
            <section className="del-section" aria-label={words['l3.del.tab.schedule']}>
              {data.startsOn && data.endsOn ? (
                <dl className="del-facts">
                  <Fact label={words['l3.del.datesStated']}>
                    {`${day(data.startsOn)} to ${day(data.endsOn)}`}
                  </Fact>
                </dl>
              ) : (
                <p>{words['l3.del.schedule.none']}</p>
              )}
            </section>
          ),
          delivery: (
            <section className="del-section" aria-label={words['l3.del.tab.delivery']}>
              <dl className="del-facts">
                <Fact label={words['l3.del.pageState']}>
                  <span className="ux-badge">{pageStateWords(data.pageState)}</span>
                </Fact>
              </dl>
              <p>{words['l3.del.results']}</p>
            </section>
          ),
          history: (
            <section className="del-section" aria-label={words['l3.del.tab.history']}>
              {data.history.length === 0 ? (
                <p className="ux-empty">{words['l3.del.history.empty']}</p>
              ) : (
                <ol className="del-history">
                  {data.history.map((item) => (
                    <li key={item.version}>
                      <strong>{`${words['l3.del.history.version']} ${item.version}`}</strong>{' '}
                      <time dateTime={item.publishedAt}>{formatDate(item.publishedAt)}</time>
                      {`, ${words['l3.del.history.closes']} `}
                      <time dateTime={item.closesAt}>{formatDate(item.closesAt)}</time>
                      {item.withdrawnAt ? (
                        <>
                          {`, ${words['l3.del.history.withdrawn']} `}
                          <time dateTime={item.withdrawnAt}>{formatDate(item.withdrawnAt)}</time>
                        </>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ),
        }}
      />
    </div>
  );
}
