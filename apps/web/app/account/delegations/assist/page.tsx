import '../../../../components/ux/row-list.css';
import '../../calm-lists.css';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CustomerShell } from '../../../../components/customer-shell';
import { uxSwitchOn } from '../../../../lib/ux-switches';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Request assistance | Corridra',
  robots: { index: false, follow: false },
};

const steps = [
  {
    title: 'You describe it',
    words:
      'Where, when, how many companies, what you want to achieve, and a budget if you have one.',
  },
  {
    title: 'The team proposes',
    words:
      'A plan, dates, a quotation and what is included. You read it in your request and can ask questions.',
  },
  {
    title: 'You accept',
    words:
      'You accept the quotation. The delegation is then set up for you, and you or your companies take part.',
  },
] as const;

/**
 * Request assistance (customer account v18): what asking the Corridra team to run a delegation means. The request
 * form needs a server command that does not exist yet (ADR-096, contract 7), so this page explains the three
 * steps and offers only what works today: asking the team about a delegation already set up.
 */
export default function Page() {
  // Customer account v18 (live by default); set to "false", this page does not exist, as before.
  if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();
  return (
    <CustomerShell tab="delegations" eyebrow="DELEGATIONS" title="Request assistance">
      <p>
        <Link prefetch={false} className="text-link" href="/account/delegation-hub">
          ← Delegations
        </Link>
      </p>
      <section aria-label="What this means" className="ux-rows guide-area">
        <h2>Ask Corridra to run a delegation.</h2>
        <p>
          You hand the work to the Corridra team. Instead of setting up and running the programme
          yourself, you describe what you want. The team plans it, finds the companies and
          suppliers, and runs the days. You decide: you review their plan and price, and nothing
          starts until you accept.
        </p>
        <ol>
          {steps.map((step) => (
            <li key={step.title} className="ux-row">
              <span className="ux-row-title">{step.title}</span>
              <span className="ux-row-cell">{step.words}</span>
            </li>
          ))}
        </ol>
      </section>
      <section aria-label="Sending the request">
        <p role="status" className="ux-empty">
          Sending this request from here is not available yet. Until it is, you can ask the Corridra
          team about a delegation you have already set up, or set one up yourself.
        </p>
        <p>
          <Link prefetch={false} className="text-link" href="/account/service-requests">
            Ask the team about a delegation
          </Link>
          {' · '}
          <Link prefetch={false} className="text-link" href="/account/delegations/organise">
            Set one up yourself
          </Link>
        </p>
        <p>
          Scope and price of the managed service are for the Corridra team to quote. Nothing here is
          a commitment.
        </p>
      </section>
    </CustomerShell>
  );
}
