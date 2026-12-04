import 'server-only';
// The address New Request opens for this person, read on the server (customer account v18): the business Acting for
// shows (the one chosen, else the only one) opens its request page, otherwise `newRequestFor` decides. A goal adds
// `goal=` (lib/ux/new-request-goal.ts). It never throws: a read that fails gives the address for a person with no business.
import { actingForView } from './acting-for-server';
import { newRequestFor } from './customer-navigation';
import { withGoal, type NewRequestGoal } from './new-request-goal';

export async function startRequestHref(goal?: NewRequestGoal): Promise<string> {
  let href: string;
  try {
    const { workspaces, chosen } = await actingForView();
    const shown = chosen ?? (workspaces.length === 1 ? workspaces[0] : null);
    href = shown ? `/account/request/${shown.id}` : newRequestFor(workspaces);
  } catch {
    href = newRequestFor([]);
  }
  return goal ? withGoal(href, goal) : href;
}
