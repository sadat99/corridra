// Acting for (customer account v18): which of the person's businesses Home and My Work show by default. Pure, so the
// rules are tested without a browser. It is a display preference only: one cookie holding a business id, read only
// against the list of businesses the server already read for this person, so a value that is not one of theirs is
// simply no choice. Choosing grants nothing and hides nothing without saying so (each filtered list says which
// business it shows, with Show All Businesses beside it).

/** One cookie for the account pages; there is no second store. */
export const actingForCookie = 'corridra_business';

/** The address word that wins over the cookie on Home and My Work, as `?journey=` does for journey modes. */
export const actingForParam = 'business';

/** `?business=all` shows every business on this page, whatever the cookie holds. */
export const allBusinesses = 'all';

/** What the browser writes: a year, this site only, the account pages only. An empty id clears it. */
export function actingForCookieString(id: string | null, secure: boolean): string {
  const tail = `Path=/account; SameSite=Lax${secure ? '; Secure' : ''}`;
  return id
    ? `${actingForCookie}=${encodeURIComponent(id)}; Max-Age=31536000; ${tail}`
    : `${actingForCookie}=; Max-Age=0; ${tail}`;
}

/**
 * The business a page shows: the address first (`all` means every business), then the cookie. Only an id in the
 * person's own list counts; anything else is no choice, so a stale or planted value never empties a page.
 */
export function resolveActingFor({
  param,
  cookie,
  ids,
}: {
  param?: string | string[] | null;
  cookie?: string | null;
  ids: readonly string[];
}): string | null {
  const asked = typeof param === 'string' ? param : null;
  if (asked === allBusinesses) return null;
  if (asked && ids.includes(asked)) return asked;
  return cookie && ids.includes(cookie) ? cookie : null;
}

/** Keeps the items of one business, or all of them when none is chosen. */
export function forBusiness<T extends { workspaceId: string }>(
  items: readonly T[],
  chosen: string | null,
): T[] {
  return chosen ? items.filter((item) => item.workspaceId === chosen) : [...items];
}

/** The request page of one business: `/account/request/<id>`. It takes its business from the address, not the cookie. */
const requestPage = /^\/account\/request\/[^/]+\/?$/;

/**
 * Where a pick in the Acting for menu goes, or null to stay on the page and read it again. On a request page the
 * business is the address, so a pick opens the request page of the chosen business (the card, the header and the form
 * then agree); All Businesses has no request page of its own, so it opens `leave`, the place where the business is
 * chosen for a new request. Anywhere else a `?business=` word would still win over the new choice, so it is dropped
 * and every other word of the address stays.
 */
export function pickDestination({
  pathname,
  search,
  hash = '',
  id,
  leave,
}: {
  pathname: string;
  search: string;
  hash?: string;
  id: string | null;
  leave: string;
}): string | null {
  if (requestPage.test(pathname)) return id ? `/account/request/${id}` : leave;
  const words = new URLSearchParams(search);
  if (!words.has(actingForParam)) return null;
  words.delete(actingForParam);
  const rest = words.toString();
  return pathname + (rest ? `?${rest}` : '') + hash;
}
