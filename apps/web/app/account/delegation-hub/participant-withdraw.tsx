'use client';
// "Withdraw From Programme" on the programme page: the same command, form and rules the registrations list has had (the
// participant view's `withdraw`, a reason of 10 to 500 characters and the person's confirmation). Nothing here is new
// authority; once the withdrawal is saved the person goes back to the Taking part list.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParticipantView } from '../delegations/participant-client';
import {
  WithdrawalForm,
  withdrawalCommand,
  withdrawalNeeds,
  withdrawalReady,
} from '../delegations/participant-withdrawal';

export function ParticipantWithdraw({
  subject,
  issuer,
  registrationId,
  onWithdrawn,
}: {
  subject: string;
  issuer: string;
  registrationId: string;
  onWithdrawn: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState('');
  const reasonField = useRef<HTMLTextAreaElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    setReason('');
    setAcknowledged(false);
    setError('');
  }, []);
  const view = useParticipantView({ subject, issuer }, close, (command) => {
    if (command.action === 'withdraw') onWithdrawn();
  });
  useEffect(() => {
    if (open) reasonField.current?.focus();
  }, [open]);
  if (!view.visible) return null;
  return (
    <div className="takepart-withdraw">
      {view.status === 'denied' && (
        <p role="alert">
          Your account or programme access could not be confirmed. Previous details were cleared.
        </p>
      )}
      {view.status === 'failed' && (
        <p role="alert">Your programme details could not be checked. Reload to try again.</p>
      )}
      {view.status === 'ready' && !open && !view.pending && (
        <button
          type="button"
          className="text-link"
          disabled={view.busy}
          onClick={() => {
            setOpen(true);
            setError(withdrawalNeeds);
          }}
        >
          Withdraw From Programme
        </button>
      )}
      {view.status === 'ready' && open && !view.pending && (
        <WithdrawalForm
          error={error}
          reason={reason}
          acknowledged={acknowledged}
          busy={view.busy}
          pending={false}
          reasonField={reasonField}
          onReason={setReason}
          onAcknowledged={setAcknowledged}
          onConfirm={() => {
            if (!withdrawalReady(reason, acknowledged)) {
              setError(withdrawalNeeds);
              return;
            }
            void view.send(withdrawalCommand(registrationId, reason));
            setAcknowledged(false);
          }}
          onCancel={close}
        />
      )}
      {view.pending && view.status === 'ready' && (
        <button
          type="button"
          className="primary-link"
          disabled={view.busy}
          onClick={() => void view.send(view.pending!)}
        >
          Retry Same Programme Request
        </button>
      )}
      {view.notice && <p role="status">{view.notice}</p>}
    </div>
  );
}
