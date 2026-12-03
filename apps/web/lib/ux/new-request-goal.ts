// New Request with a goal already chosen (customer account v18, canvas 3 Dec 2026). The New Request dialog starts at
// step 2 when the address carries a goal it knows; with none, or an unknown one, it starts at step 1 as before.
// The contract is one query parameter on the existing New Request address: `goal=source|sell|delegation`. The address
// itself is still chosen by `newRequestFor` (customer-navigation.ts), so a person with one business opens its request
// page, one with several opens where requests are made, one with none opens the plan page. Pure.
export const newRequestGoals = ['source', 'sell', 'delegation'] as const;
export type NewRequestGoal = (typeof newRequestGoals)[number];

/** `href` with `goal=` added to its query, before any `#` part. */
export function withGoal(href: string, goal: NewRequestGoal): string {
  const hash = href.indexOf('#');
  const path = hash === -1 ? href : href.slice(0, hash);
  const rest = hash === -1 ? '' : href.slice(hash);
  return `${path}${path.includes('?') ? '&' : '?'}goal=${goal}${rest}`;
}

/** The goal an address names, or null for none or one this version does not know. */
export function goalFrom(value: string | string[] | null | undefined): NewRequestGoal | null {
  const word = Array.isArray(value) ? value[0] : value;
  return newRequestGoals.find((goal) => goal === word) ?? null;
}
