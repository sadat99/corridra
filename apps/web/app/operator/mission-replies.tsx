'use client';
import { EmptyState } from '../../components/ux/empty-state';
import { ReverifyLine } from '../../components/ux/reverify-line';
import { refusedForCheck } from '../../components/ux/step-up-reads';
import { useEffect, useState, type ReactNode } from 'react';
import { formatDateTime } from '../../lib/ux/format';
import { ReplyForm } from './missions';
import './reply-review.css';

// Team desk v4.1, unit D9 (CORRIDRA_UX_TEAM_DESK_V41): the Replies tab of one mission. One timeline of
// what the customer can read on the private receipt, oldest first, and one message box under it. The box
// is the existing receipt reply form and posts through the mission page's own save, so the payload, the
// permission and the in-place authenticator check are the same. The delegation block (context, agenda,
// sharing and billing) is for programme missions only (unit D9) and no read names a mission's programme,
// so the page cannot tell a programme mission from any other: it draws nothing about delegations and
// guesses nothing. That work stays, unchanged, under Reports in the menu. Supplier replies are reviewed
// on the Quotes tab. The Send Reply button is the quiet one: the page's one primary action is the next step.
type Reply = { id: string; mission_id: string; body: string; created_at?: string };
// What the customer wrote on the request (ADR-098), from the team read. Files are never scanned (ADR-056), and the screen
// says so beside each one.
type CustomerFile = { id: string; name: string; bytes: number };
type CustomerMessage = {
  id: string;
  kind: 'message' | 'question';
  author: 'Customer';
  body: string;
  at: string;
  files: CustomerFile[];
};
type TeamEntry = { key: string; at: string; who: 'Corridra team'; body: string; files: [] };
type CustomerEntry = {
  key: string;
  at: string;
  who: 'Customer' | 'Customer question';
  body: string;
  files: CustomerFile[];
};
type Entry = TeamEntry | CustomerEntry;

/** The customer's messages and questions on this mission's request. Nothing when the module is not installed or the role may not read. */
function useCustomerMessages(tenant: string | undefined, missionId: string) {
  const [items, setItems] = useState<CustomerMessage[]>([]);
  const [needsCheck, setNeedsCheck] = useState(false);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!tenant) return;
    let active = true;
    fetch(
      `/api/mission-customer-messages?tenant=${encodeURIComponent(tenant)}&mission=${encodeURIComponent(missionId)}`,
      { cache: 'no-store' },
    )
      .then(async (response) => {
        // A role that may not read it, or the module not being available: nothing to show.
        if (response.status === 403 || response.status === 503) return;
        if (await refusedForCheck(response)) {
          if (active) setNeedsCheck(true);
          return;
        }
        if (!response.ok) throw new Error('unreadable');
        const data = (await response.json()) as { items?: CustomerMessage[] };
        if (!active) return;
        setNeedsCheck(false);
        setFailed(false);
        setItems(Array.isArray(data.items) ? data.items : []);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [tenant, missionId, round]);
  return { items, needsCheck, failed, again: () => setRound((n) => n + 1) };
}

export function MissionReplies({
  tenant,
  missionId,
  replies,
  canReply,
  moves = null,
  busy,
  onSend,
}: {
  /** The workspace of the mission, for the read of what the customer wrote. Without it the timeline is the team's replies only. */
  tenant?: string;
  missionId: string;
  /** The receipt replies of the workspace's mission read; only this mission's are shown. */
  replies: Reply[];
  /** Owner, admin or operator. The server checks again. */
  canReply: boolean;
  /** Where Move records are on: the Moves form, drawn under the reply box (operator v3, OV3-22). */
  moves?: ReactNode;
  busy: boolean;
  /** The mission page's save for a receipt reply: same body and reply id as the side panel form sends. */
  onSend: (body: string, replyId: string) => Promise<boolean>;
}) {
  const customer = useCustomerMessages(tenant, missionId);
  const teamEntries: Entry[] = [];
  for (const r of replies) {
    if (r.mission_id !== missionId) continue;
    teamEntries.push({
      key: r.id,
      at: r.created_at ?? '',
      who: 'Corridra team',
      body: r.body,
      files: [],
    });
  }
  const customerEntries: Entry[] = [];
  for (const m of customer.items) {
    customerEntries.push({
      key: m.id,
      at: m.at,
      who: m.kind === 'question' ? 'Customer question' : 'Customer',
      body: m.body,
      files: m.files,
    });
  }
  const ordered: Entry[] = [...teamEntries, ...customerEntries];
  ordered.sort((a, b) => a.at.localeCompare(b.at));
  return (
    <div className="mission-replies">
      <h3>Replies</h3>
      <section aria-labelledby="mission-replies-timeline">
        <h4 id="mission-replies-timeline">What the customer can read</h4>
        <p className="reply-review-note">
          Every reply the team sent to this customer, and what the customer wrote, oldest first. A
          sent reply stays as it was written.
        </p>
        {customer.needsCheck ? (
          <ReverifyLine what="what the customer wrote" onVerified={customer.again} />
        ) : null}
        {customer.failed ? (
          <p role="status">What the customer wrote could not be read. Try again later.</p>
        ) : null}
        {ordered.length ? (
          <ol className="mission-timeline">
            {ordered.map((r) => (
              <li key={r.key} data-from={r.who}>
                <p className="mission-timeline-meta">
                  {r.who}
                  {r.at ? (
                    <>
                      {' · '}
                      <time dateTime={r.at}>{formatDateTime(r.at)}</time>
                    </>
                  ) : null}
                </p>
                <p>{r.body}</p>
                {r.files.length > 0 ? (
                  <ul className="mission-timeline-files" aria-label="Files from the customer">
                    {r.files.map((file) => (
                      <li key={file.id}>
                        <a
                          className="text-link"
                          href={`/api/mission-message-files/${encodeURIComponent(file.id)}?tenant=${encodeURIComponent(tenant ?? '')}`}
                          download
                        >
                          {file.name}
                        </a>{' '}
                        <span>not scanned</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState icon="inbox">
            No reply has been sent yet. The first reply you send shows here and on the
            customer&apos;s own request page.
          </EmptyState>
        )}
      </section>
      {canReply ? (
        <section aria-labelledby="mission-replies-write">
          <h4 id="mission-replies-write">Write to the customer</h4>
          <ReplyForm desk quiet busy={busy} onSend={onSend} />
        </section>
      ) : (
        <p>Only an owner, admin or operator can send a reply to the customer.</p>
      )}
      {moves}
    </div>
  );
}
