import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { WorkspaceShell } from '../../../components/workspace-shell';
import { foundations } from '../../../lib/foundations';
import {
  operatorReturnTo,
  operatorSignInPage,
  operatorSignInPath,
} from '../../../lib/workspace-navigation';

type Services = NonNullable<ReturnType<typeof foundations>>;
export type DelegationsSession =
  | { kind: 'page'; page: ReactNode }
  | { kind: 'signed-in'; services: Services; tenant: { id: string; name: string; role: string } };

/**
 * The sign-in address that comes back to this Delegations page and workspace. Only an address the closed return list
 * keeps unchanged is used; anything else returns to the workspace, as every other staff page does.
 */
function signInFor(path: string, requested?: string): string {
  const next = requested ? path + '?workspace=' + encodeURIComponent(requested) : path;
  return operatorReturnTo(next) === next
    ? operatorSignInPage + '?next=' + encodeURIComponent(next)
    : operatorSignInPath(requested);
}

/**
 * The session check every Delegations page shares (ADR-095), the same as the Inbox: the protected workspace must be
 * configured, a signed-out person goes to sign in, and the chosen staff workspace must be one of the person's own. The
 * answer for a workspace that cannot be read names no programme and no count. Who may read what is decided again by the
 * route and the database on every read. `path` is the page's own address, so signing in comes back to it.
 */
export async function delegationsSession(
  path: string,
  requested?: string,
): Promise<DelegationsSession> {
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
  if (!identity) redirect(signInFor(path, requested));
  const tenants = await s.access.tenants(identity.token);
  const tenant = tenants.find((candidate) => candidate.id === requested) ?? tenants[0];
  if (!tenant)
    return {
      kind: 'page',
      page: (
        <WorkspaceShell title="Workspace access is unavailable.">
          <p>Your session needs a current authenticator check and an active membership.</p>
          <a className="text-link" href={signInFor(path, requested)}>
            Verify your access
          </a>
        </WorkspaceShell>
      ),
    };
  return { kind: 'signed-in', services: s, tenant };
}
