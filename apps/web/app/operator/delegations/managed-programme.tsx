'use client';
// One Corridra-managed programme (S07): what the delivery read already holds, cut down on the server to programme
// metadata, each participant's reference, mission and stored mission status, and the metadata of published reports and
// report links. No request, answer, owner, company name or amount reaches this screen. Actions stay where they are:
// the Reports delivery panel and each mission.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessState } from '../../../components/access-state';
import { wsLane3En as words } from '../../../lib/i18n/ws/ws-lane3';
import { formatDate } from '../../../lib/ux/format';
import { missionStatusWords } from '../../../lib/ux/mission-status-words';
import { readFailure, readManagedProgramme, type ManagedProgrammeAnswer } from './delegations-read';
import { Fact, ProgrammeTabs } from './programme-tabs';
import './delegations.css';

const missionHref = (tenant: string, id: string) =>
  `/operator/missions/${encodeURIComponent(id)}?workspace=${encodeURIComponent(tenant)}`;

export function ManagedProgramme({
  tenant,
  programmeId,
  offset,
  missionRoom,
}: {
  tenant: string;
  programmeId: string;
  /** The page of programmes the overview found it on (the delivery read returns 100 at a time). */
  offset: number;
  /** The mission page exists (CORRIDRA_UX_MISSIONS_V2), so a participant links to its mission. */
  missionRoom: boolean;
}) {
  const [data, setData] = useState<ManagedProgrammeAnswer | null>(null);
  const [failure, setFailure] = useState<{ status: number; text: string } | null>(null);
  // When the programme was read: a report link counts as expired against this moment.
  const [readAt, setReadAt] = useState(0);
  const run = useRef(0);
  const load = useCallback(async () => {
    const token = ++run.current;
    setFailure(null);
    try {
      const fresh = await readManagedProgramme(tenant, programmeId, offset);
      if (token !== run.current) return;
      setReadAt(Date.now());
      setData(fresh);
    } catch (error) {
      if (token === run.current) setFailure(readFailure(error, words['l3.del.detail.failed']));
    }
  }, [tenant, programmeId, offset]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
  if (failure?.status === 404 || failure?.status === 403)
    return (
      <AccessState kind={failure.status === 404 ? 'empty' : 'denied'}>
        <p>{failure.status === 404 ? words['l3.del.notFound'] : failure.text}</p>
      </AccessState>
    );
  if (failure)
    return (
      <div className="del-failure">
        <p role="alert">{failure.text}</p>
        <button type="button" className="button button-secondary" onClick={() => void load()}>
          {words['l3.del.tryAgain']}
        </button>
      </div>
    );
  if (!data) return <p role="status">{words['l3.del.loading']}</p>;
  const references = new Map(data.participants.map((row) => [row.missionId, row.reference]));
  const live = data.publications.filter((row) => !row.revoked).length;
  const history = [
    { at: data.programme.createdAt, label: words['l3.del.history.created'] },
    ...data.publications.map((row) => ({
      at: row.createdAt,
      label: `${words['l3.del.history.report']}: ${references.get(row.missionId) ?? row.missionId}`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <div className="del-programme">
      {data.capped ? <p role="status">{words['l3.del.capped']}</p> : null}
      <ProgrammeTabs
        name={data.programme.name}
        panels={{
          overview: (
            <section className="del-section" aria-label={words['l3.del.tab.overview']}>
              <dl className="del-facts">
                <Fact label={words['l3.del.purposeLabel']}>{data.programme.reportingPurpose}</Fact>
                <Fact label={words['l3.del.created']}>
                  <time dateTime={data.programme.createdAt}>
                    {formatDate(data.programme.createdAt)}
                  </time>
                </Fact>
                <Fact label={words['l3.del.participants']}>{data.participants.length}</Fact>
                <Fact label={words['l3.del.reports']}>
                  {`${live} of ${data.participants.length}`}
                </Fact>
              </dl>
              <h2 className="del-subhead">{words['l3.del.fees.heading']}</h2>
              <p>{words['l3.del.fees.managed']}</p>
            </section>
          ),
          people: (
            <section className="del-section" aria-label={words['l3.del.tab.people']}>
              {data.participants.length === 0 ? (
                <p className="ux-empty">{words['l3.del.participants.empty']}</p>
              ) : (
                <table className="del-table">
                  <thead>
                    <tr>
                      <th scope="col">{words['l3.del.reference']}</th>
                      <th scope="col">{words['l3.del.missionStatus']}</th>
                      {missionRoom ? (
                        <th scope="col">
                          <span className="sr-only">{words['l3.del.openMission']}</span>
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {data.participants.map((row) => (
                      <tr key={row.missionId}>
                        <td>{row.reference}</td>
                        <td>
                          <span className="ux-badge">{missionStatusWords(row.missionStatus)}</span>
                        </td>
                        {missionRoom ? (
                          <td>
                            <a
                              className="text-link"
                              href={missionHref(tenant, row.missionId)}
                              aria-label={`${words['l3.del.openMission']} ${row.reference}`}
                            >
                              {words['l3.del.openMission']}
                            </a>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          ),
          schedule: (
            <section className="del-section" aria-label={words['l3.del.tab.schedule']}>
              <p>{words['l3.del.schedule.managed']}</p>
            </section>
          ),
          delivery: (
            <section className="del-section" aria-label={words['l3.del.tab.delivery']}>
              <h2 className="del-subhead">{words['l3.del.reports']}</h2>
              {data.publications.length === 0 ? (
                <p className="ux-empty">{words['l3.del.reports.empty']}</p>
              ) : (
                <ul className="del-rows">
                  {data.publications.map((row) => (
                    <li key={row.id} className="del-row">
                      <p className="del-row-facts">
                        <strong>{references.get(row.missionId) ?? row.missionId}</strong>
                        <span className="ux-badge">
                          {row.revoked ? words['l3.del.withdrawn'] : words['l3.del.published']}
                        </span>
                        <time dateTime={row.createdAt}>{formatDate(row.createdAt)}</time>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <h2 className="del-subhead">{words['l3.del.links']}</h2>
              {data.links.length === 0 ? (
                <p className="ux-empty">{words['l3.del.links.empty']}</p>
              ) : (
                <ul className="del-rows">
                  {data.links.map((row) => (
                    <li key={row.id} className="del-row">
                      <p className="del-row-facts">
                        <strong>
                          {words[`l3.del.audience.${row.audience}` as keyof typeof words] ??
                            row.audience}
                        </strong>
                        <span className="ux-badge">
                          {row.revoked
                            ? words['l3.del.withdrawn']
                            : new Date(row.expiresAt).getTime() <= readAt
                              ? words['l3.del.expired']
                              : words['l3.del.active']}
                        </span>
                        <span>
                          {words['l3.del.expires']}{' '}
                          <time dateTime={row.expiresAt}>{formatDate(row.expiresAt)}</time>
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ),
          history: (
            <section className="del-section" aria-label={words['l3.del.tab.history']}>
              <ol className="del-history">
                {history.map((item, index) => (
                  <li key={`${item.at}-${index}`}>
                    <time dateTime={item.at}>{formatDate(item.at)}</time> {item.label}
                  </li>
                ))}
              </ol>
            </section>
          ),
        }}
      />
    </div>
  );
}
