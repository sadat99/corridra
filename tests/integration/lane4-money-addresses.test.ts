import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inSectionAddresses, sectionOfFragment } from '../../apps/web/lib/operator-urls';
import { authenticatorReturnTarget } from '../../apps/web/lib/authenticator-check';
import { issuerLinkFor, ownerIssuerLink } from '../../apps/web/lib/owner-access';
import { invoiceIssuerEnabled } from '../../packages/auth/src/customer-invoicing-real-issuer';

// Option D Lane 4, PR C: the billing hub moved from Reports to Money. Its five block addresses follow it, the way back
// after an authenticator check goes to the section that now holds them, and the issuer link on Money keeps the one rule
// the Owner page uses (owner only, switch exactly "true").
const read = (path: string) => readFileSync(resolve(path), 'utf8');
const blocks = [
  'billing-services',
  'billing-plans',
  'billing-sample-invoices',
  'billing-invoices',
  'billing-payments',
] as const;
const tenant = '11111111-1111-4111-8111-111111111111';

describe('the billing addresses follow the hub to Money', () => {
  it('inSectionAddresses maps the five billing blocks to workspace-commercial', () => {
    for (const block of blocks) {
      expect(inSectionAddresses[block], block).toBe('workspace-commercial');
      expect(sectionOfFragment(block), block).toBe('workspace-commercial');
    }
  });
  it('the way back after a billing address goes to Commercial progress, for the owner and a viewer alike', () => {
    for (const role of ['owner', 'admin', 'operator', 'reviewer', 'viewer'])
      for (const block of blocks)
        expect(
          authenticatorReturnTarget(sectionOfFragment(block), role),
          `${role} ${block}`,
        ).toEqual({
          href: '#workspace-commercial',
          label: 'Commercial progress',
        });
  });
  it('Money mounts the hub under Commercial progress with the role, and the delivery experience no longer does', () => {
    const workspace = read('apps/web/app/operator/workspace.tsx');
    const panel = workspace.slice(
      workspace.indexOf('id="workspace-commercial"'),
      workspace.indexOf('id="workspace-delivery"'),
    );
    expect(panel).toContain(
      '<MoneyControls key={`money-${tenant}`} tenant={tenant} role={data.role} />',
    );
    const experience = read('apps/web/app/operator/delivery-experience.tsx');
    for (const gone of [
      'CustomerServiceRequests',
      'CustomerBilling',
      'CustomerInvoicing',
      'CustomerRealInvoicing',
      'CustomerSimulatedPayments',
      'StepUpReads',
      'billing-hub',
    ])
      // Whole identifiers only, so a longer name or id that merely contains one is not counted.
      expect(experience, gone).not.toMatch(new RegExp('\\b' + gone + '\\b'));
  });
  it('the hub keeps the owner and admin check, the group re-verify and every block id', () => {
    const hub = read('apps/web/app/operator/money-controls.tsx');
    expect(hub).toContain("if (!['owner', 'admin'].includes(role)) return null;");
    expect(hub).toContain('<StepUpReads what="plans, invoices and payments">');
    for (const block of blocks) expect(hub).toContain(`<div id="${block}" tabIndex={-1}>`);
  });
  it('the hub sits in one fold that is closed by default, with every block mounted inside it', () => {
    const hub = read('apps/web/app/operator/money-controls.tsx');
    expect(hub).toContain('<details id="money-billing" className="money-billing-fold">');
    expect(hub).not.toMatch(/<details[^>]*\bopen\b/);
    const inside = hub.slice(hub.indexOf('<details'), hub.indexOf('</details>'));
    expect(inside).toContain('<h3>Plans, Invoices and Payments</h3>');
    // The accessible name of the hub region is the visible heading, word for word.
    expect(inside).toContain(
      '<section aria-label="Plans, Invoices and Payments" className="billing-hub">',
    );
    for (const block of blocks) expect(inside).toContain(`<div id="${block}" tabIndex={-1}>`);
  });
});

describe('the issuer link on Money', () => {
  it('is offered only to the owner, and only while the server reads the switch as on', () => {
    expect(issuerLinkFor({ id: tenant, role: 'owner' }, true)).toBe(
      '/operator/invoice-issuer?workspace=' + tenant,
    );
    expect(issuerLinkFor({ id: tenant, role: 'owner' }, false)).toBeNull();
    for (const role of ['admin', 'operator', 'reviewer', 'viewer'])
      expect(issuerLinkFor({ id: tenant, role }, true), role).toBeNull();
  });
  it('the Owner page rule is the same rule, switch exactly "true"', () => {
    for (const value of [undefined, '', 'TRUE', 'yes', '1', 'false', ' true'])
      expect(
        ownerIssuerLink({ id: tenant, role: 'owner' }, {
          CORRIDRA_INVOICE_ISSUER: value,
        } as unknown as NodeJS.ProcessEnv),
        String(value),
      ).toBeNull();
  });
  it('the workspace hands Money the same switch reading the issuer screen uses to exist', () => {
    // invoice-issuer/page.tsx answers not found unless invoiceIssuerEnabled(); the link follows that one reading.
    expect(read('apps/web/app/operator/invoice-issuer/page.tsx')).toContain(
      'if (!invoiceIssuerEnabled()) notFound();',
    );
    expect(read('apps/web/app/operator/operator-entry.tsx')).toContain(
      'invoiceIssuer={invoiceIssuerEnabled()}',
    );
    for (const value of [undefined, '', 'TRUE', 'false'])
      expect(
        invoiceIssuerEnabled({ CORRIDRA_INVOICE_ISSUER: value } as unknown as NodeJS.ProcessEnv),
      ).toBe(false);
    expect(
      invoiceIssuerEnabled({ CORRIDRA_INVOICE_ISSUER: 'true' } as unknown as NodeJS.ProcessEnv),
    ).toBe(true);
  });
});
