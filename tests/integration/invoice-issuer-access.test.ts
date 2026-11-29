import { describe, expect, it } from 'vitest';
import { chooseIssuerTenant } from '../../apps/web/app/operator/invoice-issuer/issuer-access';

// Who may open the Invoice Issuer page: only a workspace the person OWNS. A person who is admin, operator, reviewer or
// viewer everywhere gets no workspace, and the page shows the owner-only note and never the form.
const tenant = (id: string, role: string) => ({ id, name: id, role });

describe('the Invoice Issuer is for owners only', () => {
  it('refuses a person who owns no workspace, whichever one the address names', () => {
    const tenants = ['admin', 'operator', 'reviewer', 'viewer'].map((role) => tenant(role, role));
    for (const entry of tenants) expect(chooseIssuerTenant(tenants, entry.id)).toBeUndefined();
    expect(chooseIssuerTenant(tenants)).toBeUndefined();
  });
  it('never selects a workspace the person only administers, even when the address names it', () => {
    const tenants = [tenant('a', 'admin'), tenant('o', 'owner')];
    expect(chooseIssuerTenant(tenants, 'a')?.id).toBe('o');
    expect(chooseIssuerTenant(tenants, 'o')?.id).toBe('o');
  });
});
