// More in customer account v18 (canvas, 3 Dec 2026): three groups of rows, Business and Account from here, Help from the one
// help model on the page (it knows the WhatsApp number and whether Report a Problem is installed). Pure: the page reads each
// input and this says which rows exist. A row whose page is off is left out, and no line claims more than its page holds.
// Everything the bell, the Help menu and the language menu offered is here: Notifications (with the unread count),
// Language, Text Size, Stronger Colours and Less Movement in Account; How It Works, How We Label Facts, WhatsApp, Report
// a Problem and the privacy notice in Help.
import { v18MoreWords as words } from './account-v18-words';

export type MoreCardInputs = {
  /** Customer workspaces are on: My businesses exists. */
  businesses: boolean;
  /** Customer billing is on: Plan and invoices exists. */
  billing: boolean;
  /** The programme pages (Organise) are on, so templates and series can be reached. */
  programmes: boolean;
  /** The email choices page exists. */
  notifications: boolean;
  /** All Tools exists (the navigation switch is on). */
  allTools: boolean;
};

export type MoreRow =
  | {
      kind: 'link';
      id: string;
      label: string;
      href: string;
      icon: string;
      /** The quiet word at the right of the row, before the chevron. */
      value?: string;
      /** The row carries the unread count, read in the browser. */
      unread?: boolean;
    }
  | { kind: 'language'; id: 'language'; label: string; icon: string }
  | { kind: 'reading'; id: 'reading' };

export type MoreGroup = {
  id: 'business' | 'account' | 'help';
  title: string;
  /** Help has no rows here: they come from the help model on the page. */
  rows: MoreRow[];
};

export function moreGroups(input: MoreCardInputs): MoreGroup[] {
  return [
    {
      id: 'business',
      title: words.business,
      rows: [
        ...(input.businesses
          ? [
              {
                kind: 'link' as const,
                id: 'businesses',
                label: words.myBusinesses,
                href: '/account/businesses',
                icon: 'companies',
              },
            ]
          : []),
        ...(input.billing
          ? [
              {
                kind: 'link' as const,
                id: 'billing',
                label: words.plan,
                href: '/account/billing',
                icon: 'document',
              },
            ]
          : []),
        ...(input.programmes
          ? [
              {
                kind: 'link' as const,
                id: 'templates',
                label: 'Delegation Templates and Series',
                href: '/account/delegations/organise',
                icon: 'mission',
              },
            ]
          : []),
      ],
    },
    {
      id: 'account',
      title: words.account,
      rows: [
        {
          kind: 'link',
          id: 'account',
          label: words.profile,
          href: '#account-settings',
          icon: 'people',
        },
        { kind: 'language', id: 'language', label: words.language, icon: 'globe' },
        { kind: 'reading', id: 'reading' },
        ...(input.notifications
          ? [
              {
                kind: 'link' as const,
                id: 'notifications',
                // One row for the two things the canvas and the bell each had: the unread count, and the page of email choices.
                label: words.notifications,
                value: words.emailChoices,
                href: '/account/notifications',
                icon: 'inbox',
                unread: true,
              },
            ]
          : []),
        ...(input.allTools
          ? [
              {
                kind: 'link' as const,
                id: 'all-tools',
                label: 'All Tools',
                href: '/account/all-tools',
                icon: 'grid',
              },
            ]
          : []),
      ],
    },
    { id: 'help', title: words.help, rows: [] },
  ];
}
