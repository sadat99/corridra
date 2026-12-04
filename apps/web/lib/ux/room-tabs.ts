// The four views of the request Room on v18 (canvas, 3 Dec 2026): Overview, Results, Messages and Details, each one a link
// with `?tab=`. The earlier seven views and the saved request page fold into them: this is the one place that says where an
// old name goes. Pure, so every rule is tested without a browser.
/**
 * Catalogue keys of the earlier seven-view room that customer account v18 no longer reads. They stay in the catalogues,
 * English only, until the language freeze procedure retires them; listing them here keeps them referenced.
 */
export const retiredLensKeys = [
  'room.lens.files',
  'room.lens.messages',
  'room.lens.details',
] as const;

export const roomTabIds = ['overview', 'results', 'messages', 'details'] as const;
export type RoomTabId = (typeof roomTabIds)[number];

// Names an old address, bookmark or e-mail may still carry, and the view that now holds what they showed.
const earlierNames: Record<string, RoomTabId> = {
  suppliers: 'results',
  buyers: 'results',
  compare: 'results',
  evidence: 'results',
  meetings: 'results',
  trip: 'results',
  files: 'messages',
  saved: 'details',
};

/**
 * The view an address asks for. `tab` is read first, then the earlier `view` word (Meetings and the comparison linked
 * there). A current name opens as itself, an earlier name opens the view that now holds it and says to redirect, and
 * anything else, or an array, opens the Overview.
 */
export function roomTabFor(
  tab: string | string[] | undefined,
  view?: string | string[] | undefined,
): { tab: RoomTabId; redirect: boolean } {
  const given = typeof tab === 'string' ? tab : undefined;
  if (given && (roomTabIds as readonly string[]).includes(given))
    return { tab: given as RoomTabId, redirect: false };
  const old = given ?? (typeof view === 'string' ? view : undefined);
  const mapped = old ? earlierNames[old] : undefined;
  return mapped ? { tab: mapped, redirect: true } : { tab: 'overview', redirect: false };
}

/** The address of one view of one request. Overview is the plain address. */
export function roomTabHref(requestId: string, tab: RoomTabId, extra?: Record<string, string>) {
  const query = new URLSearchParams(extra);
  if (tab !== 'overview') query.set('tab', tab);
  const text = query.toString();
  return `/account/rooms/${encodeURIComponent(requestId)}${text ? `?${text}` : ''}`;
}
