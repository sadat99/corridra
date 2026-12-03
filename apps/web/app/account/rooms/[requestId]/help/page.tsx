import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { CustomerShell } from '../../../../../components/customer-shell';
import { requestContext } from '../../../../../lib/work-items/request-context';
import { uxSwitchOn } from '../../../../../lib/ux-switches';
import { serviceRequestSession } from '../../../service-requests/session';
import { RoomHelp } from '../room-help';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Get paid local help | Corridra',
  robots: { index: false, follow: false },
};

/**
 * Get paid local help for one request (canvas), on customer account v18. It prefills the existing service request form
 * from the request and sends the existing command; with CORRIDRA_UX_ACCOUNT_V18 at "false" the address does not exist and
 * the help form is the one it always was.
 */
export default async function Page({ params }: { params: Promise<{ requestId: string }> }) {
  const parsed = z.uuid().safeParse((await params).requestId);
  if (!parsed.success || !uxSwitchOn('CORRIDRA_UX_ROAD')) notFound();
  if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18'))
    redirect(`/account/service-requests/new?kind=request&ref=${parsed.data}`);
  const session = await serviceRequestSession();
  if ('notice' in session) return session.notice;
  const context = await requestContext(session.subject, session.issuer, parsed.data);
  return (
    <CustomerShell tab="work" eyebrow="ROOM" title={null} quietTitle>
      <RoomHelp
        requestId={parsed.data}
        subject={session.subject}
        issuer={session.issuer}
        workspaceId={context.workspaceId}
        business={context.business}
        reference={context.reference}
      />
    </CustomerShell>
  );
}
