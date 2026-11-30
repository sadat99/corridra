'use client';
// The pieces of Join or continue in customer account v18 (canvas artboard 14) that are not the registration list: the
// link card, the Acting for card and the way in as words with a six segment bar. They read nothing: the page and the
// participant read hand in what they already hold, and no word claims more than that record says.
import { actingForId } from '../../../components/ux/acting-for-menu';
import { wayInSteps, type WayIn } from './participant-home-model';
import './join-v18.css';

export function LinkCard() {
  return (
    <section className="join18-card" aria-labelledby="join18-link-title">
      <h2 id="join18-link-title" className="join18-h2" lang="en">
        I have a link
      </h2>
      <p lang="en">
        Open the organiser&apos;s public page. You can read everything before applying.
      </p>
    </section>
  );
}

/**
 * "While you are on this programme" (canvas artboard 8): a way to start the person's own request from the registrations.
 * It is the same New Request address as the sidebar and the header (the chosen business, else the list of businesses).
 */
export function StartRequestCard({ href }: { href: string }) {
  return (
    <section className="join18-card join18-start" aria-labelledby="join18-start-title">
      <h2 id="join18-start-title" className="join18-h2" lang="en">
        While you are on a programme
      </h2>
      <p lang="en">
        Start your own buying or selling request from here. Only what you choose to share goes to
        the organiser.
      </p>
      <a className="button button-secondary join18-btn" href={href} lang="en">
        Start a Request
      </a>
    </section>
  );
}

/** The business the header's Acting for shows. "Change" opens that menu, the one place the businesses are listed. */
export function ActingCard({ business }: { business: string }) {
  return (
    <section className="join18-card" aria-labelledby="join18-acting-title">
      <h2 id="join18-acting-title" className="join18-h2" lang="en">
        Acting for
      </h2>
      <p lang="en">
        The business you are working for in this account. You apply and join as yourself.
      </p>
      <p className="join18-now" lang="en">
        Now <strong dir="auto">{business}</strong>{' '}
        <a
          className="text-link"
          href="/account/businesses"
          onClick={(event) => {
            const menu = document.getElementById(actingForId);
            if (!(menu instanceof HTMLDetailsElement)) return;
            event.preventDefault();
            menu.open = true;
            menu.querySelector('summary')?.focus();
          }}
        >
          Change
        </a>
      </p>
    </section>
  );
}

/** "Step 4 of 6: Confirm your place · Next: Fee and payment", with the six segments as decoration beside the words. */
export function WayInLine({ way }: { way: WayIn }) {
  return (
    <div className="join18-way">
      <span className="join18-bar" aria-hidden="true">
        {wayInSteps.map((name, index) => (
          <i
            key={name}
            data-state={index + 1 < way.step ? 'done' : index + 1 === way.step ? 'now' : 'later'}
          />
        ))}
      </span>
      <p lang="en">
        Step {way.step} of {wayInSteps.length}: {way.name}
        {way.next ? <> · Next: {way.next}</> : null}
      </p>
    </div>
  );
}
