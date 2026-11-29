'use client';
// The Paid services tab of the Inbox: the paid service request panel of Reports, mounted only once it is asked for.
// The panel reads as soon as it is drawn, so this draws it only after Load, or when the tab is the open one and a
// list of this Inbox has passed the fresh authenticator check. Before that nothing is requested and nothing is
// counted. Who may read is still decided by the route and the database (owner or admin, fresh check).
import { useState } from 'react';
import { StepUpReads } from '../../../components/ux/step-up-reads';
import { wsLane3En as words } from '../../../lib/i18n/ws/ws-lane3';
import { CustomerServiceRequests } from '../customer-service-requests';
import { useInboxOpenLoad } from './inbox-check';

const anchor = 'inbox-service-requests';

export function ServiceRequestsTab({ tenant }: { tenant: string }) {
  const [asked, setAsked] = useState(false);
  const readPassed = useInboxOpenLoad(anchor, () => setAsked(true), asked);
  return (
    <div id={anchor} className="ux-panel">
      {asked ? (
        <StepUpReads what="paid services">
          <CustomerServiceRequests tenant={tenant} tabbed onReadPassed={readPassed} />
        </StepUpReads>
      ) : (
        <>
          <h2 className="sr-only">{words['l3.inbox.services']}</h2>
          <p role="status">{words['l3.inbox.servicesChoose']}</p>
          <button className="text-link" type="button" onClick={() => setAsked(true)}>
            {words['l3.inbox.servicesLoad']}
          </button>
        </>
      )}
    </div>
  );
}
