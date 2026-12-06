// More in customer account v18 (canvas, 5 Dec 2026): five groups, then Sign Out. Your business (three links), You (the profile
// card, reset password), Preferences (Language, Text Size, Email choices), Privacy and data (the privacy notice, this device,
// closing the account, erasure) and Help. Pure: the page reads each input and this says which rows exist. A row whose page
// is off is left out. Owner, 5 Dec 2026: Stronger Colours and Less Movement are gone, and nothing is listed twice.
import { v18MoreWords as words } from './account-v18-words';

export type MoreCardInputs = {
  /** Customer workspaces are on: My businesses exists. */
  businesses: boolean;
  /** Customer billing is on: Plan and invoices exists. */
  billing: boolean;
  /** The programme pages (Organise) are on, so templates and series can be reached. */
  programmes: boolean;
  /** The Library page is on (owner, 6 Dec 2026): the templates and series row opens it. Absent means the earlier address. */
  library?: boolean;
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
      /** Hidden from the rail breakpoint up, where the left bar carries the same link. */
      railHidden?: boolean;
    }
  | { kind: 'language'; id: 'language'; label: string; icon: string }
  | { kind: 'reading'; id: 'reading' };

export type MoreGroup = {
  id: 'business' | 'you' | 'preferences' | 'privacy' | 'help';
  title: string;
  /** You and Privacy also draw a block the page gives; Help also draws the rows of the help model. */
  rows: MoreRow[];
};

export function moreGroups(input: MoreCardInputs): MoreGroup[] {
  const link = (id: string, label: string, href: string, icon: string, more = {}): MoreRow => ({
    kind: 'link',
    id,
    label,
    href,
    icon,
    ...more,
  });
  return [
    {
      id: 'business',
      title: words.business,
      rows: [
        ...(input.businesses
          ? [link('businesses', words.myBusinesses, '/account/businesses', 'companies')]
          : []),
        ...(input.billing ? [link('billing', words.plan, '/account/billing', 'document')] : []),
        ...(input.programmes
          ? [
              input.library
                ? link('templates', 'Library', '/account/delegation-hub/library', 'mission')
                : link(
                    'templates',
                    'Delegation Templates and Series',
                    '/account/delegations/organise',
                    'mission',
                  ),
            ]
          : []),
      ],
    },
    {
      id: 'you',
      title: words.you,
      rows: [link('password', words.resetPassword, '/forgot-password', 'lock')],
    },
    {
      id: 'preferences',
      title: words.preferences,
      rows: [
        { kind: 'language', id: 'language', label: words.language, icon: 'globe' },
        { kind: 'reading', id: 'reading' },
        ...(input.notifications
          ? [
              link('notifications', words.emailChoices, '/account/notifications', 'inbox', {
                unread: true,
              }),
            ]
          : []),
      ],
    },
    {
      id: 'privacy',
      title: words.privacyGroup,
      rows: [link('privacy', words.privacy, '/privacy', 'lock')],
    },
    {
      id: 'help',
      title: words.help,
      rows: input.allTools
        ? [link('all-tools', 'All Tools', '/account/all-tools', 'grid', { railHidden: true })]
        : [],
    },
  ];
}
