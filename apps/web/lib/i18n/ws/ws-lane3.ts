import { inEveryLanguage } from '../lang';

// Option D lane 3 message block (Inbox, Delegations, Network). Only lane 3 edits this file. Keys start with "l3.".
// English is the source and these staff words are shown in English in every language until a native review
// (open, D16): a language with no words for a key shows English. No count is ever part of a label.
export const wsLane3En = {
  'l3.inbox.services': 'Paid services',
  'l3.inbox.links': 'Company link requests',
  'l3.inbox.servicesLoad': 'Load Paid Service Requests',
  'l3.inbox.servicesChoose':
    'Choose Load to read the paid service requests. Nothing is read until then.',
} as const;

/** These words in every other language (lang/<code>.ts), English where a language has none yet. */
export const wsLane3 = inEveryLanguage(wsLane3En);
