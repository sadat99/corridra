// The six cards of More in customer account v18 (canvas artboard 11), from what is on. Pure: the page reads each input
// (problem reports installed, the support WhatsApp number, the email choices page, the programme pages, All Tools) and this
// says what each card holds. A card whose page is off is left out, and no line claims more than its page has.
export type MoreCardInputs = {
  /** The Report a Problem module and the customer's own word removal are both installed. */
  problemReports: boolean;
  /** The support WhatsApp number is set (a usable address exists). */
  whatsapp: boolean;
  /** The email choices page exists. */
  notifications: boolean;
  /** The programme pages (Organise) are on, so templates and series can be reached. */
  programmes: boolean;
  /** All Tools exists (the navigation switch is on). */
  allTools: boolean;
};

export type MoreCardData =
  { id: string; title: string; line: string; href: string } | { id: 'language'; title: string };

/** The help line names only what the Help menu really offers right now. */
export function helpLine(input: Pick<MoreCardInputs, 'problemReports' | 'whatsapp'>): string {
  const offers = [
    ...(input.problemReports ? ['report a problem'] : []),
    ...(input.whatsapp ? ['chat on WhatsApp'] : []),
  ];
  return offers.length
    ? `See how Corridra works, ${offers.join(' or ')}.`
    : 'See how Corridra works.';
}

export function moreCardList(input: MoreCardInputs): MoreCardData[] {
  return [
    {
      id: 'help',
      title: 'Help and Support',
      line: helpLine(input),
      href: input.problemReports ? '/account/problem-reports' : '/how-it-works',
    },
    ...(input.notifications
      ? [
          {
            id: 'notifications',
            title: 'Notifications',
            line: 'Email choices, one email a day and quiet hours. Account security messages and request receipts are separate and can still be sent.',
            href: '/account/notifications',
          },
        ]
      : []),
    {
      id: 'account',
      title: 'Account and Privacy',
      line: 'Your profile, sign-in and privacy, below. Changing your email and exporting your data are not available yet.',
      href: '#account-settings',
    },
    { id: 'language', title: 'Language and Reading' },
    ...(input.allTools
      ? [
          {
            id: 'all-tools',
            title: 'All Tools',
            line: 'An index of every page you can open.',
            href: '/account/all-tools',
          },
        ]
      : []),
    ...(input.programmes
      ? [
          {
            id: 'templates',
            title: 'Delegation Templates and Series',
            line: 'Reusable programme structures and editions, under Delegations.',
            href: '/account/delegations/organise',
          },
        ]
      : []),
  ];
}
