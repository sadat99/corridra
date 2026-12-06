// The work-item adapter's shapes (docs/revamp/specs/work-items.md). A work item is a read-only view of
// one existing record. It carries no amount, price, quote figure, markup or contact detail.
export type WorkFamily = 'SELL' | 'SOURCE' | 'ORGANISE' | 'UNCLASSIFIED';
export type WorkKind = 'draft' | 'request' | 'programme' | 'service_request';

/** A record source that is switched on but could not be read for this list. */
export type WorkSource =
  'account' | 'workspaces' | 'drafts' | 'requests' | 'programmes' | 'services';

export type WorkItem = {
  /** `${kind}:${id}`, unique in the list. */
  key: string;
  kind: WorkKind;
  /** The source record id, unchanged. */
  id: string;
  workspaceId: string;
  family: WorkFamily;
  /** Stored text as written; null when the source has none. */
  title: string | null;
  /** The source's own status value, never renamed. Empty when the source has no status. */
  status: string;
  /** ISO time from the source. */
  at: string;
  /** Which time `at` is. A creation time is never shown as an update. */
  atKind: 'updated' | 'created';
  /** An existing route for this record. */
  href: string;
  /** A programme only: the programme's own archived flag, read-only. Absent where the lifecycle module is not installed. */
  archived?: boolean;
  /** A request's short reference (RQ-000001), carried only while journey modes or customer account v18 are on and the list gave one. */
  reference?: string;
  /**
   * Customer account v18 only: a request's route from its original brief (where the company is, and the market it
   * chose), as stored codes or names. Absent when either side is missing or v18 is off.
   */
  route?: { from: string; to: string };
};

export type WorkList = {
  items: WorkItem[];
  /** Sources that are on and failed, as in Your Move. */
  unreadable: WorkSource[];
  /** A list was longer than the pages read. */
  partial: boolean;
  /** Present only when the requests list was read but not to its end, so a request may be missing from `items`. */
  requestsIncomplete?: true;
  /** Workspaces beyond the cap, not read. */
  skippedWorkspaces: number;
  /**
   * The person's workspaces by id, for display only. A name never classifies or joins anything. `archived` only
   * decides whether a workspace is offered for new work; names of archived workspaces still label their history.
   */
  workspaces: { id: string; name: string; archived?: boolean }[];
};
