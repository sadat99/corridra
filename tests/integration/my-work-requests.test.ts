import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canWithdraw,
  type RequestRow,
  type Withdrawals,
} from '../../apps/web/app/account/use-saved-requests';

// My Work on customer account v18 is one list (slice E): a request row opens in place and the saved-request logic lives in one
// hook. These tests pin the join between a work row and its saved request, and the rules the hook keeps unchanged. The browser
// behaviour is tests/ux/my-work-one-list.spec.ts.
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');
const row = (over: Partial<RequestRow> = {}): RequestRow => ({
  id: '11111111-1111-4111-8111-111111111111',
  workspaceId: '33333333-3333-4333-8333-333333333333',
  createdAt: '2026-11-20T09:00:00.000Z',
  synthetic: true,
  available: true,
  progress: { status: 'MEETINGS', receivedAt: '2026-11-20T09:00:00.000Z', replies: [] },
  ...over,
});
const open: Withdrawals = { open: true, reasons: {} };

describe('the join between a work row and its saved request', () => {
  it('uses the private request id: the work item id is the id the saved read returns', () => {
    const load = source('lib/work-items/load.ts');
    expect(load).toMatch(/key: `request:\$\{id\}`,\s*kind: 'request',\s*id,/);
    const list = source('app/account/work-list-v18.tsx');
    expect(list).toContain('id={item.id}');
    expect(list).toContain(".filter((item) => item.kind === 'request').map((item) => item.id)");
    expect(source('app/account/my-work-requests.tsx')).toContain(
      'saved.requests.find((one) => one.id === id)',
    );
  });

  it('draws a saved record as a row only when no work row stands for it, and only under All and Other', () => {
    const rows = source('app/account/my-work-requests.tsx');
    expect(rows).toContain(
      '!shared.listed.has(request.id) && (request.withdrawn === true || !request.available)',
    );
    expect(source('app/account/work-list-v18.tsx')).toContain(
      "(filter === 'all' || filter === 'other') && status === 'all'",
    );
  });
});

describe('the withdraw rules are the hook’s, unchanged', () => {
  it('offers Withdraw only while withdrawing is open, the progress is available and the request is not finished', () => {
    expect(canWithdraw(open, row())).toBe(true);
    expect(canWithdraw({ open: false, reasons: {} }, row())).toBe(false);
    expect(canWithdraw(open, row({ available: false, progress: null }))).toBe(false);
    expect(
      canWithdraw(open, row({ progress: { status: 'CLOSED', receivedAt: 'x', replies: [] } })),
    ).toBe(false);
    expect(
      canWithdraw(open, row({ progress: { status: 'CANCELLED', receivedAt: 'x', replies: [] } })),
    ).toBe(false);
    expect(canWithdraw(open, row({ withdrawn: true }))).toBe(false);
  });

  it('keeps the commands, headers and words, with one command id per decision', () => {
    const hook = source('app/account/use-saved-requests.ts');
    expect(hook).toContain(
      "{ action: 'withdraw', requestId: request.id, commandId, reason: why.trim() }",
    );
    expect(hook).toContain("{ action: 'restore', requestId: request.id, commandId }");
    expect(hook).toContain("'/api/customer-request-withdrawals'");
    expect(hook).toContain('commands.current.get(key) ?? crypto.randomUUID()');
    for (const words of ['Request restored.', 'This request is not available to change.'])
      expect(hook).toContain(words);
  });

  it('has no Refresh and no Saved requests section on the one list', () => {
    const island = source('app/account/my-work-requests.tsx');
    expect(island).not.toContain('RefreshButton');
    expect(island).not.toContain('<h2');
    expect(island).toContain('Try Again');
    expect(island).toContain('Open Request Details');
    expect(island.match(/A saved request is not an accepted engagement/g)).toHaveLength(1);
    expect(source('app/account/page.tsx')).not.toMatch(/<CustomerRequests[^>]*business=/);
  });
});

describe('saved requests do not depend on the work read or on workspaces', () => {
  it('draws them on their own when only requests are on (requestIssuer set, workspaceIssuer not)', () => {
    const page = source('app/account/page.tsx');
    expect(page).toMatch(/requestIssuer && !workspaceIssuer && \(\s*<SavedRequestsOnly/);
    expect(page).toContain('<div id="customer-requests" tabIndex={-1}>');
    const island = source('app/account/my-work-requests.tsx');
    expect(island).toContain('export function SavedRequestsOnly');
    expect(island).toMatch(/<MyWorkRequests \{\.\.\.props\} listed=\{\[\]\} standalone>/);
    // With no work list every saved request is a row, with its details link, Withdraw and Restore.
    expect(island).toContain('shared.standalone ||');
    expect(island).toContain('<Actions request={request} panel={live} />');
  });

  it('mounts the island in every state of the list, so a withdrawn request keeps Restore', () => {
    const list = source('app/account/work-list-v18.tsx');
    // One island around the whole body, not only the list and filtered-empty states.
    expect(list).toContain('{wrap(');
    expect(list).toMatch(
      /requests && state !== 'list' && state !== 'filtered-empty' \? \(\s*<>\s*<SavedRequestsNote \/>\s*<SavedRecordList \/>/,
    );
    expect(list.match(/<SavedRequestsNote \/>/g)).toHaveLength(2);
  });
});
