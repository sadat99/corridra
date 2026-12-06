// Server side of the programme page: the one registration the address names, read through the participant read the account
// already makes (the same call the Taking part list makes), never a new one. A registration the person does not hold, or
// one they withdrew from or lost, is "missing"; a failed read is "failed", never treated as missing.
import { foundations } from '../../../../lib/foundations';
import { movePageCap } from '../../../../lib/move-constants';
import { followPages } from '../../../../lib/move-pages';
import { formatDate } from '../../../../lib/ux/format';
import type { JourneyRegistration } from './programme-journey';

export type RegistrationRead =
  { kind: 'found'; registration: JourneyRegistration } | { kind: 'missing' } | { kind: 'failed' };

type Own = {
  id?: unknown;
  status?: unknown;
  name?: unknown;
  programmeId?: unknown;
  displayLabel?: unknown;
  labelVersion?: unknown;
  labelChangedBy?: unknown;
  consentedAt?: unknown;
  reportingPurpose?: unknown;
};
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value : undefined;

export async function readRegistration(
  id: string,
  subject: string,
  issuer: string,
): Promise<RegistrationRead> {
  const services = foundations();
  if (!services) return { kind: 'failed' };
  const own = await services.ready
    .then(() =>
      followPages(async (after) => {
        const page = (await services.customerParticipants.own(
          { pageSize: 25, ...(after ? { after } : {}) },
          subject,
          issuer,
        )) as { registrations?: unknown[]; nextAfter?: string | null };
        return { items: page.registrations ?? [], nextAfter: page.nextAfter };
      }, movePageCap),
    )
    .catch(() => null);
  if (!own || own.failed) return { kind: 'failed' };
  const found = (own.items as Own[]).find((registration) => registration.id === id);
  // The list may be longer than what was read: a registration not seen is not proven missing.
  if (!found) return own.complete ? { kind: 'missing' } : { kind: 'failed' };
  const name = text(found.name);
  if (found.status !== 'REGISTERED' || !name) return { kind: 'missing' };
  const consented = text(found.consentedAt);
  return {
    kind: 'found',
    registration: {
      id,
      name,
      programmeId: text(found.programmeId),
      registeredOn: consented ? formatDate(consented) : undefined,
      displayLabel: text(found.displayLabel),
      labelVersion: typeof found.labelVersion === 'number' ? found.labelVersion : undefined,
      labelChangedBy:
        found.labelChangedBy === 'organiser' || found.labelChangedBy === 'participant'
          ? found.labelChangedBy
          : undefined,
      reportingPurpose: text(found.reportingPurpose),
    },
  };
}
