// The team command palette's pure parts: the scopes and the keyboard rules. Nothing here reads data or grants
// access: the actions come from the staff map (menuPaletteLinks in team-map.ts), listed only for a role that may
// open the place; the server still decides every page. Owner: S4.
export const paletteScopeList = [
  { id: 'all', label: 'All' },
  { id: 'missions', label: 'Missions' },
  { id: 'companies', label: 'Companies' },
  { id: 'actions', label: 'Actions' },
] as const;
export type PaletteScopeId = (typeof paletteScopeList)[number]['id'];

/** What a row shows beside its words: a stage badge or source chip, a close-match note, a kind word. All optional. */
export type RowFacts = {
  badge?: { text: string; tone: 'neutral' | 'caution' | 'critical' };
  chip?: { text: string; tone: 'neutral' | 'caution'; icon: 'document' | 'clock' };
  close?: boolean;
  kind?: 'Mission' | 'Company';
};

export type PaletteEntry = {
  key: string;
  group: 'Missions' | 'Companies' | 'Actions' | 'Recent' | 'Search';
  label: string;
  detail: string;
  href: string;
  /** Words after the detail that are not searched or marked, such as the staff stage and "Opens Missions". */
  suffix?: string;
  /** The typed words to mark in the label and detail; `close` when the hit was found through a near miss. */
  match?: { query: string; close: boolean };
  facts?: RowFacts;
  /** A mission or company opened from the palette is remembered on this device; an action never is. */
  remember?: { kind: 'mission' | 'company'; id: string; label: string };
  /** A row that runs something instead of opening an address. */
  command?: 'retry' | 'clear-recents';
};

/** Actions whose words all appear in the query, in order of the map. */
export function filterActions(entries: PaletteEntry[], query: string): PaletteEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    const haystack = (entry.label + ' ' + entry.detail).toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** Up and Down move through the list and stop at the ends (no wrap); an empty list has no selection. */
export function moveSelection(
  current: number,
  key: 'ArrowUp' | 'ArrowDown',
  count: number,
): number {
  if (count === 0) return -1;
  if (key === 'ArrowDown') return Math.min(current + 1, count - 1);
  return Math.max(current - 1, 0);
}

/**
 * The row that is selected: the stored index clamped to the rows that exist, and -1 only when there are none. The
 * stored index may be -1 (Up or Down pressed while no row was listed) or past the end (the list shrank).
 */
export function selectionIndex(selected: number, count: number): number {
  return count === 0 ? -1 : Math.min(Math.max(selected, 0), count - 1);
}

/** Tab moves to the next scope and Shift+Tab to the previous, wrapping. */
export function nextScope(current: PaletteScopeId, backwards: boolean): PaletteScopeId {
  const ids = paletteScopeList.map((scope) => scope.id);
  const at = ids.indexOf(current);
  return ids[(at + (backwards ? ids.length - 1 : 1)) % ids.length]!;
}

/** Ctrl K on most systems, Command K on a Mac. */
export function isPaletteShortcut(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}): boolean {
  return (
    event.key.toLowerCase() === 'k' &&
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey
  );
}
