// Customer account v18 (the request Room, canvas): the business a request belongs to (its name, and its id for the help
// request) and its short reference, for the Room's meta line and Details. Read from the person's own work list
// through the same per-render cache the sidebar counts use, so the page makes no extra read. It never throws and answers
// only from that list: an unread list, a request beyond the pages read or a business without a name give nothing.
import { uxSwitchOn } from '../ux-switches';

const shape = /^RQ-\d{1,12}$/;

export async function requestContext(
  subject: string,
  issuer: string,
  requestId: string,
): Promise<{ reference?: string; business?: string; workspaceId?: string }> {
  try {
    const { loadWorkItems } = await import('./load');
    const list = await loadWorkItems(subject, issuer, { rooms: uxSwitchOn('CORRIDRA_UX_ROAD') });
    const item = list.items.find((entry) => entry.kind === 'request' && entry.id === requestId);
    if (!item) return {};
    const name = list.workspaces.find((workspace) => workspace.id === item.workspaceId)?.name;
    return {
      ...(item.reference && shape.test(item.reference) ? { reference: item.reference } : {}),
      ...(name?.trim() ? { business: name.trim() } : {}),
      ...(item.workspaceId ? { workspaceId: item.workspaceId } : {}),
    };
  } catch {
    return {};
  }
}
