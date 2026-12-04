// The calls the New Request dialog makes. All of them are existing commands: the mission draft save, view, list and close
// (/api/customer-mission-drafts) and the request (/api/customer-requests). Nothing here decides access; the server checks
// the person and the business on every call. A save or a send keeps its command id until its input changes, so a retry
// repeats the same command and never makes a second draft or a second request.
import {
  composeBrief,
  draftCommandId,
  draftProblems,
  type DraftFormValues,
} from '@corridra/domain/mission-drafts';
import { archivedRefusalText } from '../account/archived-refusal';

export type WizardScope = { issuer: string; subject: string; workspaceId: string };
export type SavedDraft = { id: string; version: number };
export type DraftOutcome =
  | { kind: 'saved'; draft: SavedDraft }
  | { kind: 'denied' }
  | { kind: 'conflict'; current: number | null }
  | { kind: 'failed' };
export type SendOutcome =
  | { kind: 'sent'; requestId: string }
  | { kind: 'denied' }
  | { kind: 'archived'; message: string }
  | { kind: 'conflict' }
  | { kind: 'not-closed'; requestId: string }
  | { kind: 'failed' };

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);

function headers(scope: WizardScope, json = false): Record<string, string> {
  return {
    'x-corridra-customer-subject': scope.subject,
    'x-corridra-customer-issuer': scope.issuer,
    ...(json ? { 'content-type': 'application/json' } : {}),
  };
}

/** One command id per distinct input: the same input saved again repeats the command, a changed one is a new command. */
export class SaveMemory {
  private signature = '';
  private commandId = '';
  idFor(signature: string): string {
    if (signature !== this.signature) {
      this.signature = signature;
      this.commandId = crypto.randomUUID();
    }
    return this.commandId;
  }
  forget() {
    this.signature = '';
  }
}

export async function saveDraft(
  scope: WizardScope,
  draft: SavedDraft | null,
  details: DraftFormValues,
  memory: SaveMemory,
): Promise<DraftOutcome> {
  if (draftProblems(details).length) return { kind: 'failed' };
  const version = draft?.version ?? 0;
  const commandId = memory.idFor(JSON.stringify([draft?.id ?? null, version, details]));
  try {
    const response = await fetch('/api/customer-mission-drafts', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: headers(scope, true),
      body: JSON.stringify({
        action: 'save',
        input: {
          commandId,
          workspaceId: scope.workspaceId,
          draftId: draft?.id ?? null,
          expectedVersion: version,
          details,
          acknowledged: true,
        },
      }),
    });
    if (response.status === 401 || response.status === 403) return { kind: 'denied' };
    if (response.status === 409)
      return { kind: 'conflict', current: draft ? await currentVersion(scope, draft.id) : null };
    if (!response.ok) return { kind: 'failed' };
    const view = (await response.json()) as {
      workspaceId?: unknown;
      commandId?: unknown;
      draft?: { id?: unknown; version?: unknown };
    };
    const id = view.draft?.id;
    const saved = view.draft?.version;
    if (
      view.workspaceId !== scope.workspaceId ||
      view.commandId !== commandId ||
      !isUuid(id) ||
      typeof saved !== 'number' ||
      !Number.isInteger(saved)
    )
      return { kind: 'failed' };
    memory.forget();
    return { kind: 'saved', draft: { id, version: saved } };
  } catch {
    return { kind: 'failed' };
  }
}

async function currentVersion(scope: WizardScope, draftId: string): Promise<number | null> {
  try {
    const response = await fetch(
      '/api/customer-mission-drafts?' +
        new URLSearchParams({ workspaceId: scope.workspaceId, draftId }),
      { cache: 'no-store', credentials: 'same-origin', headers: headers(scope) },
    );
    if (!response.ok) return null;
    const view = (await response.json()) as { currentVersion?: unknown };
    return Number.isInteger(view.currentVersion) ? (view.currentVersion as number) : null;
  } catch {
    return null;
  }
}

/** The newest open draft of this business, with its saved answers; null when there is none or it cannot be read. */
export async function loadLatestDraft(
  scope: WizardScope,
): Promise<{ draft: SavedDraft; details: DraftFormValues } | null | 'denied'> {
  try {
    const list = await fetch(
      '/api/customer-mission-drafts?' + new URLSearchParams({ workspaceId: scope.workspaceId }),
      { cache: 'no-store', credentials: 'same-origin', headers: headers(scope) },
    );
    if (list.status === 401 || list.status === 403) return 'denied';
    if (!list.ok) throw new Error('list');
    const page = (await list.json()) as {
      workspaceId?: unknown;
      drafts?: { id: string; status: string; updatedAt: string }[];
    };
    if (page.workspaceId !== scope.workspaceId || !Array.isArray(page.drafts))
      throw new Error('list');
    const open = page.drafts
      .filter((row) => row.status === 'OPEN' && isUuid(row.id))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
    if (!open) return null;
    const view = await fetch(
      '/api/customer-mission-drafts?' +
        new URLSearchParams({ workspaceId: scope.workspaceId, draftId: open.id }),
      { cache: 'no-store', credentials: 'same-origin', headers: headers(scope) },
    );
    if (view.status === 401 || view.status === 403) return 'denied';
    if (!view.ok) throw new Error('view');
    const body = (await view.json()) as {
      workspaceId?: unknown;
      draft?: { id?: unknown; version?: unknown; details?: DraftFormValues };
    };
    const saved = body.draft;
    if (
      body.workspaceId !== scope.workspaceId ||
      !saved ||
      saved.id !== open.id ||
      typeof saved.version !== 'number' ||
      !Number.isInteger(saved.version) ||
      !saved.details ||
      !Array.isArray(saved.details.requirements) ||
      !Array.isArray(saved.details.outcomes)
    )
      throw new Error('view');
    return { draft: { id: open.id, version: saved.version }, details: saved.details };
  } catch {
    throw new Error('draft');
  }
}

async function closeDraft(scope: WizardScope, draft: SavedDraft, requestId: string) {
  const response = await fetch('/api/customer-mission-drafts', {
    method: 'POST',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: headers(scope, true),
    body: JSON.stringify({
      action: 'close',
      input: {
        commandId: await draftCommandId('close', draft.id, draft.version),
        workspaceId: scope.workspaceId,
        draftId: draft.id,
        outcome: 'SUBMITTED',
        requestId,
      },
    }),
  });
  return response.ok;
}

/**
 * Sends the request. With a saved draft the command id comes from the draft and its version, so sending twice returns
 * the original request; without drafts the caller's own id (kept for the life of the dialog) does the same.
 */
export async function sendRequest(
  scope: WizardScope,
  details: DraftFormValues,
  draft: SavedDraft | null,
  fallbackCommandId: string,
): Promise<SendOutcome> {
  const brief = composeBrief(details);
  if (!brief) return { kind: 'failed' };
  try {
    const response = await fetch('/api/customer-requests', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: headers(scope, true),
      body: JSON.stringify({
        commandId: draft
          ? await draftCommandId('send', draft.id, draft.version)
          : fallbackCommandId,
        workspaceId: scope.workspaceId,
        brief,
      }),
    });
    if (response.status === 401 || response.status === 403) return { kind: 'denied' };
    const archived = await archivedRefusalText(response);
    if (archived) return { kind: 'archived', message: archived };
    if (response.status === 409) return { kind: 'conflict' };
    if (!response.ok) return { kind: 'failed' };
    const ack = (await response.json()) as { id?: unknown; workspaceId?: unknown };
    if (!isUuid(ack.id) || ack.workspaceId !== scope.workspaceId) return { kind: 'failed' };
    if (draft && !(await closeDraft(scope, draft, ack.id).catch(() => false)))
      return { kind: 'not-closed', requestId: ack.id };
    return { kind: 'sent', requestId: ack.id };
  } catch {
    return { kind: 'failed' };
  }
}
