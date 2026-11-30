'use client';
// Customer account v18 New Request (gap spec 6.2; canvas artboard 4): the "Sending for" card above the form. It says who
// the request is sent as and for which business (the business of the address), and "Change" opens Acting for in the
// header, the one place the businesses are listed; picking one there opens the request page of that business, so this
// card, the header and the form always name the same business. Nothing here is a second menu and nothing decides
// access: the page and the request command check the person and the workspace again. Without a script, or when the
// header holds no menu, "Change" goes to My Businesses.
import { actingForId } from '../../../../components/ux/acting-for-menu';
import './sending-for.css';

export function SendingFor({ person, business }: { person?: string; business: string }) {
  return (
    <section className="send18" aria-labelledby="send18-title">
      <h2 id="send18-title" className="send18-h2" lang="en">
        Sending for
      </h2>
      {person ? (
        <p className="send18-line" lang="en">
          You are <strong dir="auto">{person}</strong> · signed in
        </p>
      ) : null}
      <p className="send18-line" lang="en">
        On behalf of <strong dir="auto">{business}</strong>{' '}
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
