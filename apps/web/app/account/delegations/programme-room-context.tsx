'use client';
// What the organising room (CORRIDRA_UX_ROOM_V2) tells the panels it holds. A panel drawn outside the room, or with the
// switch off, finds nothing here and behaves as it always did.
import { createContext, useContext, useEffect, useRef } from 'react';

export type RoomV2 = {
  /** Counts up each time the person moves to another view, so a panel that shows records can read them again. */
  reads: number;
  /** Where payments awaiting a check are drawn, at the top of Terms and fees. Null until that view is drawn. */
  checkSlot: HTMLElement | null;
};

const RoomV2Context = createContext<RoomV2 | null>(null);
export const RoomV2Provider = RoomV2Context.Provider;
export const useRoomV2 = () => useContext(RoomV2Context);

/** Reads again each time the room moves to another view. There is no Reload button in the room: data refreshes itself. */
export function useReadWhenRoomMoves(read: () => void) {
  const reads = useRoomV2()?.reads ?? 0;
  const seen = useRef(reads);
  const latest = useRef(read);
  useEffect(() => {
    latest.current = read;
  });
  useEffect(() => {
    if (seen.current === reads) return;
    seen.current = reads;
    latest.current();
  }, [reads]);
}
