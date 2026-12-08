// The reads the organising room makes, shared (owner, 8 Dec 2026). Several panels of one programme ask for the same private
// view (terms state, coordination tasks and report, finance summary); asked at once they are one request, and each panel
// gets its own copy of the answer. A read that fails for a moment (a 500, a 502, a 504 or a dropped connection) is asked once
// more after a short pause before any panel says it failed; 4xx answers and 503 ("unavailable") are real answers and are
// never retried. Writes pass straight through. Each caller keeps its own AbortSignal: one panel leaving does not cancel
// the read another panel is waiting on.
const inFlight = new Map<string, Promise<Response>>();

/** How long the one retry waits. */
export const retryPauseMs = 700;
const transient = (status: number) => status === 500 || status === 502 || status === 504;
const key = (url: string, init: RequestInit) =>
  url +
  '\n' +
  JSON.stringify(Object.entries((init.headers as Record<string, string>) ?? {}).sort());

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function attempt(url: string, init: RequestInit): Promise<Response> {
  try {
    const first = await fetch(url, init);
    if (!transient(first.status)) return first;
  } catch {
    // A dropped connection is asked once more below.
  }
  await pause(retryPauseMs);
  return fetch(url, init);
}

/** `fetch` for a read of the room: the same request asked at once is one request, and a momentary failure is retried once. */
export function readFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if ((init.method ?? 'GET').toUpperCase() !== 'GET') return fetch(url, init);
  const { signal, ...rest } = init;
  const id = key(url, rest);
  let shared = inFlight.get(id);
  if (!shared) {
    shared = attempt(url, rest).finally(() => inFlight.delete(id));
    inFlight.set(id, shared);
  }
  const mine = shared.then((response) => response.clone());
  if (!signal) return mine;
  return new Promise<Response>((resolve, reject) => {
    const abort = () => reject(new DOMException('The read was cancelled.', 'AbortError'));
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    mine.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

/** Raised on the window each time a command of a programme was accepted: the room reads the counts and the line again. */
export const programmeChanged = 'corridra:programme-changed';
/** `fetch` for a command of the room: when the server accepts it, the room hears that something changed. */
export async function writeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, init);
  if (response.ok && typeof window !== 'undefined')
    window.dispatchEvent(new Event(programmeChanged));
  return response;
}

/** The words a private view says when it ran out of time. In the room that is not shown: the room reads it again. */
export const viewExpired = 'This private view expired. Reload to check access again.';
/**
 * In the organising room nothing asks for a reload (owner, 8 Dec 2026): a failed read says what failed and offers Try Again,
 * which reads only that panel again. The earlier room keeps its sentences.
 */
export function inRoomWords(text: string): string {
  return text
    .replace(/ Reload to check access and try again\./, ' Try Again.')
    .replace(/ Reload to try again\./, ' Try Again.')
    .replace(/ Reload to check access\./, ' Try Again.')
    .replace(/ Reload to check current access\./, ' Try Again.')
    .replace(
      / Reload before (making another change|sharing|editing|trying again|retrying[^.]*)\./,
      ' Try Again.',
    )
    .replace(/ Reload to see the latest, then try again\./, ' Try Again to see the latest.')
    .replace(/ Reload the page and try again\./, ' Try Again.')
    .replace(/ Refresh this page\./, ' Try Again.')
    .replace(/ Refresh before trying again\./, ' Try Again.')
    .replace(/ Refresh to read it again\./, ' Try Again.');
}
