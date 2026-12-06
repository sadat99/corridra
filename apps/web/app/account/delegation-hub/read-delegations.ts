// Server side of the Delegations hub list (customer account v18): the two reads the account already makes, never a new
// one. The work list gives the programmes the person organises; the participant read gives their registrations (the same
// call Home's Delegations card makes). Each part is behind its own switch; a part that is off is empty, and one that
// fails is reported instead of counted as nothing.
import { customerParticipantsEnabled } from '@corridra/auth/customer-participants';
import { customerProgrammesEnabled } from '@corridra/auth/customer-programmes';
import { foundations } from '../../../lib/foundations';
import { uxSwitchOn } from '../../../lib/ux-switches';
import { movePageCap } from '../../../lib/move-constants';
import { followPages } from '../../../lib/move-pages';
import { loadWorkItems } from '../../../lib/work-items/load';
import type { WorkSource } from '../../../lib/work-items/types';
import { incomplete } from '../../../lib/work-items/view';
import { organiseRows, participateRows, type DelegationRow } from './delegation-rows';

/** The work list's sources that decide whether the programmes were read. */
const programmeSources: readonly WorkSource[] = ['account', 'workspaces', 'programmes'];

export type DelegationsRead = {
  rows: DelegationRow[];
  /** The person's workspaces, for the Organising list's workspace filter. Names label only; they never join or classify. */
  workspaces: { id: string; name: string; archived?: boolean }[];
  /** The organise list may be longer than what was read, so its count says "N+". */
  organisePartial: boolean;
  /** The registrations list may be longer than what was read. */
  participatePartial: boolean;
  /** A part that is on could not be read, so the list may miss something. */
  unread: boolean;
};

export async function readDelegations(subject: string, issuer: string): Promise<DelegationsRead> {
  const list = await loadWorkItems(subject, issuer);
  const programmes = customerProgrammesEnabled();
  let unread = programmes && list.unreadable.some((source) => programmeSources.includes(source));
  let participatePartial = false;
  let registrations: DelegationRow[] = [];
  if (customerParticipantsEnabled()) {
    const services = foundations();
    const own = services
      ? await services.ready
          .then(() =>
            followPages(async (after) => {
              const page = (await services.customerParticipants.own(
                { pageSize: 25, ...(after ? { after } : {}) },
                subject,
                issuer,
              )) as { registrations?: unknown[]; nextAfter?: string | null };
              return { items: page.registrations ?? [], nextAfter: page.nextAfter };
            }, movePageCap),
          )
          .catch(() => null)
      : null;
    // A failed read leaves no registrations, so the counts are "N+" (at least), never exact.
    if (!own || own.failed) {
      unread = true;
      participatePartial = true;
    } else {
      participatePartial = !own.complete;
      registrations = participateRows(own.items, uxSwitchOn('CORRIDRA_UX_TAKING_PART_V2'));
    }
  }
  return {
    rows: [...(programmes ? organiseRows(list) : []), ...registrations],
    workspaces: list.workspaces.map(({ id, name, archived }) => ({
      id,
      name,
      ...(archived === undefined ? {} : { archived }),
    })),
    organisePartial: programmes && incomplete(list),
    participatePartial,
    unread,
  };
}
