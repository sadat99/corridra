import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { WorkspaceShell } from '../../../components/workspace-shell';
import { foundations } from '../../../lib/foundations';
import { operatorSignInPath } from '../../../lib/workspace-navigation';

type Services = NonNullable<ReturnType<typeof foundations>>;
export type DelegationsSession =
  | { kind: 'page'; page: ReactNode }
  | { kind: 'signed-in'; services: Services; tenant: { id: string; name: string; role: string } };

/**
 * The session check every Delegations page shares (ADR-095), the same as the Inbox: the protected workspace must be
 * configured, a signed-out person goes to sign in, and the chosen staff workspace must be one of the person's own. The
 * answer for a workspace that cannot be read names no programme and no count. Who may read what is decided again by the
 * route and the database on every read.
 */
export async function delegationsSession(requested?: string): Promise<DelegationsSession> {
  const s = foundations();
  if (!s)
    return {
      kind: 'page',
      page: (
        <WorkspaceShell title="Workspace access is unavailable.">
          <p>The protected workspace is not configured in this environment.</p>
        </WorkspaceShell>
      ),
    };
  await s.ready;
  const identity = await s.provider.getSession(await headers());
  if (!identity) redirect(operatorSignInPath(requested));
  const tenants = await s.access.tenants(identity.token);
  const tenant = tenants.find((candidate) => candidate.id === requested) ?? tenants[0];
  if (!tenant)
    return {
      kind: 'page',
      page: (
        <WorkspaceShell title="Workspace access is unavailable.">
          <p>Your session needs a current authenticator check and an active membership.</p>
          <a className="text-link" href={operatorSignInPath(requested)}>
            Verify your access
          </a>
        </WorkspaceShell>
      ),
    };
  return { kind: 'signed-in', services: s, tenant };
}
