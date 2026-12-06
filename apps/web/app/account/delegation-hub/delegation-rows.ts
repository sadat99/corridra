// The rows of the Delegations hub list (customer account v18, canvas artboard 6): the delegations a person organises
// (the work items of kind programme the work list already reads) and the ones they take part in (the registrations the
// participant read already returns). Pure: it adds no read and invents nothing. The rows carry no stage or status,
// because the people read the programme room uses is one query per programme. An organised row does carry its
// workspace, its programme id and the programme's own archived flag, so the Organising list can filter by them and
// derive a stage in the browser from that programme's own reads (organising-model.ts); a date is drawn only when the
// record has one.
import { formatDate } from '../../../lib/ux/format';
import { contentLang, workDateWords } from '../../../lib/work-items/view';
import type { WorkList } from '../../../lib/work-items/types';

export type DelegationRow = {
  key: string;
  role: 'organise' | 'participate';
  title: string;
  titleLang?: 'zh' | 'bn';
  /** The business that organises it (organise), or the name the person registered under (participate). */
  line?: string;
  href: string;
  /** Organise rows: the workspace and programme the row stands for, and the programme's own archived flag. */
  workspaceId?: string;
  programmeId?: string;
  archived?: boolean;
  date?: string;
  dateWords?: string;
};

type Own = {
  id?: unknown;
  status?: unknown;
  name?: unknown;
  displayLabel?: unknown;
  consentedAt?: unknown;
};

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value : null;

/** Programmes the person organises, newest first as the work list gave them. */
export function organiseRows(list: WorkList): DelegationRow[] {
  const names = new Map(list.workspaces.map((workspace) => [workspace.id, workspace.name]));
  return list.items
    .filter((item) => item.kind === 'programme')
    .map((item) => {
      const title = item.title ?? 'Programme';
      return {
        key: item.key,
        role: 'organise' as const,
        title,
        titleLang: contentLang(title),
        line: names.get(item.workspaceId),
        href: item.href,
        workspaceId: item.workspaceId,
        programmeId: item.id,
        archived: item.archived === true,
        date: item.at ? formatDate(item.at) : undefined,
        dateWords: workDateWords(item) || undefined,
      };
    });
}

/** Registrations the person holds. Only a current one carries a programme name; withdrawn and revoked ones are not rows. */
export function participateRows(
  registrations: readonly unknown[],
  /** Taking part list and programme page: a card opens the programme's own page, not the old list. */
  programmePage = false,
): DelegationRow[] {
  return (registrations as Own[]).flatMap((registration) => {
    const id = text(registration.id);
    const title = text(registration.name);
    if (registration.status !== 'REGISTERED' || !id || !title) return [];
    const consented = text(registration.consentedAt);
    return [
      {
        key: `registration:${id}`,
        role: 'participate' as const,
        title,
        titleLang: contentLang(title),
        line: text(registration.displayLabel) ?? undefined,
        href: programmePage
          ? `/account/delegation-hub/${id}`
          : `/account/delegations#registration-${id}`,
        date: consented ? formatDate(consented) : undefined,
        dateWords: consented ? 'Registered' : undefined,
      },
    ];
  });
}

/** The registration's id, from its row key (`registration:<id>`). A plain module, so the server page and the browser lists share it. */
export const registrationIdOf = (key: string) => key.slice('registration:'.length);
