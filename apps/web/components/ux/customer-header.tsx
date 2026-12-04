'use client';
// The customer header row (navigation v1, CustomerDesktop board): Acting for (customer account v18), Search, on phones
// the compact New Request, then the
// Listen and language code (top bar), the notifications bell, the help and accessibility menu and the avatar menu. Below 640 px the
// language and help menus live inside the avatar menu so the row fits. The sidebar carries the wide New Request.
// Customer account v18 (canvas, owner 3 Dec 2026): the row is Acting for, Search, New and the avatar only. The bell, the
// help menu, the language and Listen are gone from it: needs-you lives on Home, the unread count on the Notifications card
// in More, and Language and Help are cards in More. With the switch at "false" the row is exactly as it was.
// It reads only what the signed-in header already reads; nothing here decides access, and every page and action
// still checks on the server.
import './customer-bar.css';
import { usePathname } from 'next/navigation';
import { ActingForMenu } from './acting-for-menu';
import { CustomerSearch } from './customer-search';
import { NewRequestLink } from './customer-rail';
import { TopBarTools } from './top-bar';
import { AvatarMenu, HelpMenu, NotificationsPanel, useCustomerHelpGroups } from './utility-menus';

export function CustomerBar({
  notifications,
  whatsappHref,
  accountV18 = false,
}: {
  notifications: boolean;
  /** The support WhatsApp link, when the owner has set a number; absent, Chat on WhatsApp says Coming soon. */
  whatsappHref?: string;
  /** CORRIDRA_UX_ACCOUNT_V18 (read on the server): drop the language, the bell and the help menu. */
  accountV18?: boolean;
}) {
  const pathname = usePathname() ?? '';
  const onAccount = pathname === '/account' || pathname.startsWith('/account/');
  const helpGroups = useCustomerHelpGroups(whatsappHref);
  return (
    <div className="ux-bar-tools">
      {/* Customer account v18: Acting for comes first, before Search (canvas artboard 1). Drawn only when the page
          handed it the person's businesses (acting-for.tsx), so with the switch at "false" nothing is added. */}
      <ActingForMenu />
      <CustomerSearch />
      <NewRequestLink className="ux-bar-primary ux-bar-new-narrow" />
      {accountV18 ? null : (
        <>
          {/* UI/UX.v4 top bar (owner option 1a): Listen and the language as its code, icon plus word. Under 360 px the drawer holds them. */}
          <div className="ux-bar-topbar">
            <TopBarTools />
          </div>
          {notifications ? (
            <NotificationsPanel counted={onAccount} endpoint="/api/customer-inbox" />
          ) : null}
          <HelpMenu groups={helpGroups} />
        </>
      )}
      <AvatarMenu active={onAccount} whatsappHref={whatsappHref} />
    </div>
  );
}
