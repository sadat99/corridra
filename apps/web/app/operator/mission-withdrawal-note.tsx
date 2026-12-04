'use client';
import { useEffect, useState } from 'react';
import { formatDate } from '../../lib/ux/format';
import { ReverifyLine } from '../../components/ux/reverify-line';
import { refusedForCheck } from '../../components/ux/step-up-reads';
import { w } from '../../lib/i18n/ws/ws-lane2';

// Read only. Says when the customer withdrew the request behind this mission (CRUD G1), and, where the database shares it
// (ADR-098: only for withdrawals made after the request message module's cut-over), the reason the customer gave. A
// withdrawal made before that keeps its reason with the customer and shows today's line. Shown only while it is withdrawn,
// so a mission that was never withdrawn, or was restored, shows nothing.
type Signal = { withdrawn: boolean; at: string | null; reason?: string | null };

export function WithdrawalNote({
  tenant,
  missionId,
  role,
}: {
  tenant: string;
  missionId: string;
  /**
   * The signed-in person's role, where the page knows it. The signal is for the roles that work on the mission
   * (owner, admin, operator); for any other role the read is refused every time, so it is not asked at all.
   */
  role?: string;
}) {
  const asks = role === undefined || ['owner', 'admin', 'operator'].includes(role);
  const [signal, setSignal] = useState<Signal | null>(null);
  const [failed, setFailed] = useState(false);
  const [needsCheck, setNeedsCheck] = useState(false);
  // ADR-094 D4: whether the customer withdrew, as a boolean read with no code check. null: it cannot be said here.
  const [requested, setRequested] = useState<boolean | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!asks) return;
    let active = true;
    fetch(
      `/api/mission-withdrawal?tenant=${encodeURIComponent(tenant)}&mission=${encodeURIComponent(missionId)}&detail=1`,
      { cache: 'no-store' },
    )
      .then(async (response) => {
        // A role that may not read it, or the module not being available: show nothing.
        if (response.status === 403 || response.status === 503) return;
        // A lapsed authenticator check is not a failure to read: one line asks for the code in place.
        if (await refusedForCheck(response)) {
          if (!active) return;
          setNeedsCheck(true);
          // Before asking for a code, ask only whether there is anything to see.
          const flag = await fetch(
            `/api/team-assignment/withdrawal-flag?tenant=${encodeURIComponent(tenant)}&mission=${encodeURIComponent(missionId)}`,
            { cache: 'no-store' },
          )
            .then(async (r) => (r.ok ? ((await r.json()) as { requested?: unknown }) : null))
            .catch(() => null);
          if (active) setRequested(typeof flag?.requested === 'boolean' ? flag.requested : null);
          return;
        }
        if (!response.ok) throw new Error('unreadable');
        const data = (await response.json()) as Signal;
        if (active) {
          setNeedsCheck(false);
          setSignal(data);
        }
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [tenant, missionId, asks, round]);
  // Nothing withdrawn, said without a code: no line and no code asked.
  if (needsCheck && requested === false) return null;
  if (needsCheck)
    return (
      <>
        {requested && (
          <p role="status" data-testid="withdrawal-requested">
            {w('ws2.withdrawal.requested')}
          </p>
        )}
        <ReverifyLine
          what={requested ? w('ws2.withdrawal.when') : 'whether the customer withdrew'}
          onVerified={() => {
            // The check passed: the line goes, and the re-read decides what shows. A re-read that is refused for the
            // role or the module (403, 503) shows nothing, a network failure shows the failure line, and only a
            // check that lapsed again brings the line back.
            setNeedsCheck(false);
            setFailed(false);
            setRound((n) => n + 1);
          }}
        />
      </>
    );
  if (failed) return <p role="status">The withdrawal status could not be read.</p>;
  if (!signal?.withdrawn || !signal.at) return null;
  // Today's line, unchanged, when the reason is not shared.
  if (!signal.reason)
    return (
      <p role="status" data-testid="withdrawn-by-customer">
        Withdrawn by the customer on {formatDate(signal.at)}
      </p>
    );
  return (
    <div role="status" data-testid="withdrawn-by-customer">
      <p>
        <strong>Withdrawn by customer</strong> on {formatDate(signal.at)}
      </p>
      <p data-testid="withdrawal-reason" dir="auto">
        Reason: {signal.reason}
      </p>
    </div>
  );
}
