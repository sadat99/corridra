'use client';
// The withdrawal form of a registration and its rules, shared by the registrations list and the programme page. The command
// itself (`withdraw`, with the reason and the acknowledgement) is sent by the caller through the participant view.
import type { RefObject } from 'react';
import { realCustomerInput } from '@corridra/domain/customer-input-mode';

export const withdrawalNeeds =
  'Give a reason and confirm withdrawal before ending programme access.';

/** The reason is 10 to 500 characters and the person has confirmed. */
export const withdrawalReady = (reason: string, acknowledged: boolean) =>
  reason.trim().length >= 10 && reason.trim().length <= 500 && acknowledged;

export const withdrawalCommand = (registrationId: string, reason: string) => ({
  action: 'withdraw',
  commandId: crypto.randomUUID(),
  registrationId,
  reason: reason.trim(),
  acknowledged: true,
});

export function WithdrawalForm({
  error,
  reason,
  acknowledged,
  busy,
  pending,
  reasonField,
  onReason,
  onAcknowledged,
  onConfirm,
  onCancel,
}: {
  error: string;
  reason: string;
  acknowledged: boolean;
  busy: boolean;
  pending: boolean;
  reasonField?: RefObject<HTMLTextAreaElement | null>;
  onReason: (value: string) => void;
  onAcknowledged: (value: boolean) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="operator-form">
      <h4>Withdraw programme access</h4>
      {error && <p role="alert">{error}</p>}
      <label className="field">
        Reason for withdrawal
        <textarea
          ref={reasonField}
          value={reason}
          minLength={10}
          maxLength={500}
          disabled={busy}
          onChange={(e) => onReason(e.target.value)}
        />
      </label>
      <label className="check-field">
        <input
          type="checkbox"
          checked={acknowledged}
          disabled={busy}
          onChange={(e) => onAcknowledged(e.target.checked)}
        />
        {realCustomerInput()
          ? 'I confirm withdrawal. My registration history is retained, and this action does not change separate commercial permissions. Rejoining this programme after withdrawal is not available.'
          : 'I confirm withdrawal. My registration history is retained, and this action does not change separate commercial permissions. Rejoining this sample programme after withdrawal is not available.'}{' '}
      </label>
      <button
        type="button"
        className="primary-link"
        disabled={busy || pending || !acknowledged || reason.trim().length < 10}
        onClick={onConfirm}
      >
        Confirm Withdrawal
      </button>
      <button type="button" className="text-link" onClick={onCancel}>
        Cancel Withdrawal
      </button>
    </div>
  );
}
