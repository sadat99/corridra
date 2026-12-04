'use client';
// The customer phone bar (customer account v18, canvas artboard 12, owner ruling of 29 Nov 2026 relayed via G77): below
// 1024 px the five places are a bar at the bottom edge, each a real link with its icon and its word. It is drawn only
// with CORRIDRA_UX_ACCOUNT_V18 on and journey modes off (customer-shell.tsx); the shell then passes narrow="tabs" to the
// left bar frame, so below 1024 px there is no drawer and no second navigation landmark, and from 1024 px the sidebar is
// as it was. From 640 to 1023 px the same nav is the labelled tablet rail (customer-phone-bar.css), with the round New
// button on top, so the one landmark is the bar, the rail or the sidebar at every width. It lists the same five items the sidebar lists, from one model, and decides nothing about access: every
// page still checks on the server. My Businesses and Plan and Invoices are not in the bar; on phones they are under More.
import './customer-phone-bar.css';
import './customer-sidebar-v18.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { OperatorIcon } from '../operator-icon';
import { customerV18Here } from '../../lib/ux/customer-navigation';
import { NewRequestLink, type CustomerSideItem } from './customer-rail';

export function CustomerPhoneBar({
  label,
  items,
  current,
}: {
  /** The accessible name of the navigation landmark. */
  label: string;
  items: readonly CustomerSideItem[];
  /** The key of the current place, as the sidebar marks it. */
  current: string;
}) {
  const pathname = usePathname() ?? '';
  const own = customerV18Here(pathname);
  // Delegations pages keep Delegations current. My Businesses and Plan and Invoices are under More on a phone, so More is current there.
  const here = own === 'businesses' || own === 'billing' ? 'more' : (own ?? current);
  return (
    <nav className="ux-phone-bar" aria-label={label} data-account="v18">
      {/* The rail's round New button (hidden below 640 px, where the top bar has New, and from 1024 px, where the sidebar has it). */}
      <NewRequestLink className="ux-phone-bar-new" />
      <ul>
        {items.map((item) => (
          <li key={item.key}>
            <Link
              prefetch={false}
              href={item.href}
              aria-current={item.key === here ? 'page' : undefined}
            >
              <span className="ux-phone-bar-icon">
                {item.icon ? <OperatorIcon name={item.icon} /> : null}
                {item.count ? (
                  <span className="ux-phone-bar-count" aria-hidden="true">
                    {item.count}
                  </span>
                ) : null}
              </span>
              <span className="ux-phone-bar-word">{item.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
