import type { RoomLink, RoomTask } from '../../../../lib/room';
import type { RoomTabId } from '../../../../lib/ux/room-tabs';

/** What the Room page gives either drawing of the request Room, read on the server. */
export type RoomViewProps = {
  requestId: string;
  /** The request's short reference (RQ-000001), when the person's own list gave one. */
  reference?: string;
  /** Customer account v18: the name of the business the request belongs to, from the person's own list, when it gave one. */
  business?: string;
  subject: string;
  issuer: string;
  link: RoomLink;
  serviceRequestsEnabled?: boolean;
  decisionsEnabled?: boolean;
  specificationConfirmationsEnabled?: boolean;
  lenses?: boolean;
  /** Batch E (`CORRIDRA_UX_TRIP`, read on the server): a fourth lens with the reviewed meetings and visits. */
  trip?: boolean;
  /**
   * `CORRIDRA_UX_ACCOUNT_V18` (live by default, read on the server): the four views of the Room. Exactly false is the
   * request page as it was before account v18.
   */
  accountV18?: boolean;
  /** ADR-087 U5 (read on the server): CORRIDRA_MEMBER_ACCESS on and the member access module installed. */
  memberAccess?: boolean;
  /**
   * Where the earlier Room opens when the address asks for Meetings (`?view=meetings`) or the comparison
   * (`?view=compare`). The Overview when absent. The comparison opens only once the saved report shows something
   * to compare; until then, and when it has nothing, the Overview stays.
   */
  initialLens?: 'overview' | 'compare' | 'evidence' | 'trip';
  /** The view of the v18 Room the address names (`?tab=`). */
  tab?: RoomTabId;
  /** The v18 Room was opened straight after a request was sent (`?sent=1`): one line says so. */
  landed?: boolean;
  /** What the delivered reports ask of the person, resolved on the server from their own list. */
  task?: RoomTask;
  /** The address named a report that is not open to this person for this request. */
  hintClosed?: boolean;
  /** The list of delivered reports could not be read: nothing is claimed, offered or saved. */
  unreadable?: boolean;
  /** How many reports are open for this request. */
  reportCount?: number;
};
