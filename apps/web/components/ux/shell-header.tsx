'use client';
// Chooses the header for the page (D14). With CORRIDRA_UX_SHELLS_V2 on, a signed-in page (team,
// customer or contributor) gets its shell's own header and never the public marketing header. Off,
// or on a public page, it is the public header exactly as before. Owner: WS-E.
import { usePathname } from 'next/navigation';
import { isBarePublicPage } from '../../lib/ux/bare-pages';
import { BrandLockup, SiteHeader } from '../site-header';
import { signedInShellFor } from '../../lib/ux/shells';
import { AppHeader } from './app-header';

export function ShellHeader({
  shells,
  notifications,
  live,
  accounts,
  mode,
  whatsappHref,
  pocket = false,
  homeV43 = false,
  accountV18 = false,
}: {
  /** CORRIDRA_UX_SHELLS_V2, read on the server. */
  shells: boolean;
  /** CORRIDRA_NOTIFICATIONS_V2: the signed-in header shows the inbox. */
  notifications: boolean;
  /** True on the production service: the team header says "Live", elsewhere "Preview". */
  live: boolean;
  accounts?: boolean;
  mode?: 'sample' | 'real';
  /** The support WhatsApp link, only when the owner has set a usable number. Signed-in headers only, never the public one. */
  whatsappHref?: string;
  /** CORRIDRA_UX_POCKET, read on the server: the customer header adds the page title for the phone header. */
  pocket?: boolean;
  /** CORRIDRA_UX_HOME_V43, read on the server: the public header gets the Solutions menu. */
  homeV43?: boolean;
  /** CORRIDRA_UX_ACCOUNT_V18, read on the server: the customer header drops the bell, the help menu and the language. */
  accountV18?: boolean;
}) {
  const pathname = usePathname();
  // A bare page (the decision card) renders no header, so nothing here can ask the server who is signed in.
  if (isBarePublicPage(pathname)) return null;
  const shell = shells ? signedInShellFor(pathname) : null;
  if (shell)
    return (
      <AppHeader
        kind={shell}
        live={live}
        notifications={notifications}
        brandMark={<BrandLockup />}
        whatsappHref={whatsappHref}
        {...(pocket ? { pocket } : {})}
        {...(accountV18 ? { accountV18 } : {})}
      />
    );
  return <SiteHeader accounts={accounts} mode={mode} {...(homeV43 ? { homeV43 } : {})} />;
}
