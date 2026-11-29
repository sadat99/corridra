import '../operator-overview.css';
import './all-tools.css';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { deskFrame } from '../../../components/ux/desk-frame';
import { TeamContextPublisher } from '../../../components/ux/team-context-publisher';
import { WorkspaceShell } from '../../../components/workspace-shell';
import { foundations } from '../../../lib/foundations';
import { privatePageMetadata } from '../../../lib/ux/page-metadata';
import { allToolsFor } from '../../../lib/ux/team-map';
import { operatorSignInPath } from '../../../lib/workspace-navigation';
import { staffShellOptions } from '../staff-shell-options';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = privatePageMetadata('All Tools');

/**
 * All Tools (Operator OS Option D): an index of every page the signed-in role may open in this workspace, each once,
 * grouped as the menu is. It is never a landing page, a sign-in default or a return address. The list is derived from
 * the same gates as the menu (lib/ux/team-map.ts), on the server, so it has no loading flash; a row is convenience
 * only and every page and the server still decide who may open it.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const requested = (await searchParams).workspace;
  const s = foundations();
  if (!s)
    return (
      <WorkspaceShell title="Workspace access is unavailable.">
        <p>The protected workspace is not configured in this environment.</p>
      </WorkspaceShell>
    );
  await s.ready;
  const identity = await s.provider.getSession(await headers());
  // The sign-in return goes to the workspace home, never back to this index.
  if (!identity) redirect(operatorSignInPath(requested));
  const tenants = await s.access.tenants(identity.token);
  const tenant = tenants.find((candidate) => candidate.id === requested) ?? tenants[0];
  if (!tenant)
    return (
      <WorkspaceShell title="Workspace access is unavailable.">
        <p>Your session needs a current authenticator check and an active membership.</p>
        <a className="text-link" href={operatorSignInPath(requested)}>
          Verify your access
        </a>
      </WorkspaceShell>
    );
  const options = await staffShellOptions();
  const frame = deskFrame({ place: 'all-tools', urls: options.urls, ownerPage: false });
  const sections = allToolsFor(tenant.role, { ...options, workspace: tenant.id });
  return (
    <WorkspaceShell
      title={frame.title}
      lead={frame.lead}
      className={'ux-operator-home ' + frame.className}
    >
      <TeamContextPublisher tenant={tenant.id} role={tenant.role} />
      <div className="ux-all-tools">
        {sections.map((section) => (
          <section key={section.key} aria-labelledby={'all-tools-' + section.key}>
            <h2 id={'all-tools-' + section.key}>{section.label}</h2>
            <ul>
              {section.items.map((row) => (
                <li key={row.id}>
                  <a href={row.href}>{row.label}</a>
                  <p>{row.line}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </WorkspaceShell>
  );
}
