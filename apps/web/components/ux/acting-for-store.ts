// A client-only holder for the Acting for menu (customer account v18). The page (a server component) reads the person's
// businesses and the chosen one, and hands them to the header through here, as the quiet line does
// (customer-bar-store.ts). It holds display names and ids the server already read for this person; it decides nothing.
import type { ActingForChoice } from '../../lib/acting-for-workspaces';

export type ActingForState = {
  workspaces: readonly ActingForChoice[];
  chosenId: string | null;
};

const empty: ActingForState = { workspaces: [], chosenId: null };
let state = empty;
const listeners = new Set<() => void>();

export function setActingFor(next: ActingForState | null) {
  state = next ?? empty;
  for (const listener of listeners) listener();
}
export function readActingFor() {
  return state;
}
/** The server draws no menu, so the first render is the same on the server and in the browser. */
export function readServerActingFor() {
  return empty;
}
export function subscribeActingFor(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
