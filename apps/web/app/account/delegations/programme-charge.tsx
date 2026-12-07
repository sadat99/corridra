'use client';
import { lazy, Suspense, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRoomV2 } from './programme-room-context';

const ProgrammePricing = lazy(() =>
  import('./programme-pricing').then((module) => ({ default: module.ProgrammePricing })),
);

// "Charge Participants" in one programme's Terms and fees (CORRIDRA_UX_ROOM_V2). It opens the charge steps of the shared
// fee schedules for this programme only: pick a schedule, preview, then record the fees for several people, all or none.
export function ProgrammeCharge({
  subject,
  issuer,
  workspaceId,
  programme,
  onChanged,
}: {
  subject: string;
  issuer: string;
  workspaceId: string;
  programme: { id: string; name: string };
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  // Inside the organising room the button sits in the money card once that card is drawn.
  const slot = useRoomV2()?.chargeSlot ?? null;
  const charge = (
    <div className="programme-charge">
      <button
        type="button"
        className="button button-secondary"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Hide Charge Participants' : 'Charge Participants'}
      </button>
      {open && (
        <Suspense fallback={<p role="status">Loading fee schedules…</p>}>
          <ProgrammePricing
            subject={subject}
            issuer={issuer}
            workspaceId={workspaceId}
            programmes={[programme]}
            chargeFor={programme}
            onChanged={onChanged}
          />
        </Suspense>
      )}
    </div>
  );
  return slot ? createPortal(charge, slot) : charge;
}
