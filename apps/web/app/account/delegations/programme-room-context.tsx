'use client';
// What the organising room (CORRIDRA_UX_ROOM_V2) tells the panels it holds. A panel drawn outside the room, or with the
// switch off, finds nothing here and behaves as it always did.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export type RoomV2 = {
  /** Counts up each time the person moves to another view, so a panel that shows records can read them again. */
  reads: number;
  /** Where payments awaiting a check are drawn, at the top of Terms and fees. Null until that view is drawn. */
  checkSlot: HTMLElement | null;
  /** The task table of Programme and meetings: the places its panels draw into, one row per task. */
  tasks: TaskSlots;
  /** Where Charge Participants is drawn, inside the money card. Null until that card is drawn. */
  chargeSlot: HTMLElement | null;
  setChargeSlot: (node: HTMLElement | null) => void;
  /** Counts the room already reads for the Overview; one that is not known is null, never zero. */
  known: {
    /** Applications waiting for an answer. */
    awaiting: number | null;
    /** The maximum places, or the words "No limit" when the terms are read and set none. */
    places: string | null;
  };
};

/** The places in a task row that other panels draw into: the owner cell, the when cell and the row's edit panel. */
export type TaskSlotKind = 'owner' | 'when' | 'panel';
export type TaskSlots = {
  /** The task whose edit panel is open, or null. */
  openId: string | null;
  open: (taskId: string | null) => void;
  /** The element a row offers for a kind, or null while the row is not drawn. */
  slot: (kind: TaskSlotKind, taskId: string) => HTMLElement | null;
  /** A stable ref callback for a row's element; the table gives each cell this. */
  slotRef: (kind: TaskSlotKind, taskId: string) => (element: HTMLElement | null) => void;
};

/** The state behind TaskSlots, kept by the room so the three panels of Programme and meetings share one table. */
export function useTaskSlots(): TaskSlots {
  const [openId, open] = useState<string | null>(null);
  const [elements, setElements] = useState<Record<string, HTMLElement>>({});
  const refs = useRef(new Map<string, (element: HTMLElement | null) => void>());
  const slotRef = useCallback((kind: TaskSlotKind, taskId: string) => {
    const key = kind + ':' + taskId;
    let ref = refs.current.get(key);
    if (!ref) {
      ref = (element) =>
        setElements((all) => {
          if ((all[key] ?? null) === element) return all;
          const next = { ...all };
          if (element) next[key] = element;
          else delete next[key];
          return next;
        });
      refs.current.set(key, ref);
    }
    return ref;
  }, []);
  const slot = useCallback(
    (kind: TaskSlotKind, taskId: string) => elements[kind + ':' + taskId] ?? null,
    [elements],
  );
  return { openId, open, slot, slotRef };
}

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
