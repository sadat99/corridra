// The context line of the Delegations pages in customer account v18 (canvas artboards 14, 8 and 15; owner, 29 Nov 2026,
// relayed via G77: back-arrow context links): an arrow link back to the Delegations hub, then where this page is. It
// draws the same look as the Room's context line and reads nothing.
import Link from 'next/link';
import { CorridraIcon } from '../../../components/corridra-icon';
import './context-line.css';

export function DelegationContext({ here }: { here: string }) {
  return (
    <p className="ctx18" lang="en">
      <Link prefetch={false} className="ctx18-back" href="/account/delegation-hub">
        <CorridraIcon name="arrow" />
        Delegations
      </Link>
      {' · '}
      {here}
    </p>
  );
}
