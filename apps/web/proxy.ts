import { NextResponse, type NextRequest } from 'next/server';
import { canonicalPageRedirect, canonicalRedirectStatus } from './lib/canonical-origin';
import { retiredAddressTarget } from './lib/ux/retired-addresses';
import { uxSwitchOn } from './lib/ux-switches';
import { missingTeamSessionHint } from './lib/team-session-hint';

export function proxy(request: NextRequest) {
  // The Business list, All Tools and View As are no longer pages: each address leads to Business, Money (ADR-099).
  const retired = retiredAddressTarget(
    request.nextUrl.pathname,
    request.nextUrl.searchParams.get('workspace'),
    uxSwitchOn('CORRIDRA_UX_OPERATOR_URLS'),
  );
  if (retired) {
    // A page address moves with 307; a stale form post is answered with 303, so the person lands on the page by a GET.
    const readOnly = request.method === 'GET' || request.method === 'HEAD';
    const moved = NextResponse.redirect(new URL(retired, request.url), readOnly ? 307 : 303);
    moved.headers.set('Cache-Control', 'no-store');
    moved.headers.set('Referrer-Policy', 'no-referrer');
    return moved;
  }
  // Every page on another host of the production deployment moves to the owned address with its
  // path and query (CQ-17). API routes, assets and files are not matched below, so provider
  // callbacks issued for the old alias keep working (ADR-034).
  const destination = canonicalPageRedirect(request);
  if (!destination) {
    const response = NextResponse.next();
    // A team session from before the marker existed gets its marker on the next page it opens (public-customer-24).
    const hint = missingTeamSessionHint(
      request.headers.get('cookie'),
      request.nextUrl.protocol === 'https:',
    );
    if (hint) response.headers.append('Set-Cookie', hint);
    return response;
  }
  const response = NextResponse.redirect(destination, canonicalRedirectStatus);
  // Not cached: a rollback of the production origin must not leave browsers looping.
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}

export const config = {
  // Pages only: not /api, not Next assets, not /.well-known and not any path ending in a file name.
  matcher: ['/((?!api/|_next/|\\.well-known/|[^?]*\\.[A-Za-z0-9]+$).*)'],
};
