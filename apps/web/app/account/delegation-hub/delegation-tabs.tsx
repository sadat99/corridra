// Taking part and Organising as two links (customer account v18, canvas 3 Dec 2026): one page, the tab in `?tab=`. The
// links are plain addresses of this same page, so the choice survives a reload and a shared link, and the current one
// carries aria-current. Navigation only: it grants nothing, and the list under it reads what the person may see.
import { SegmentLinks } from '../../../components/ux/sub-tabs';
import { v18DelegationWords } from '../../../lib/ux/account-v18-words';

export const delegationTabs = ['taking-part', 'organising'] as const;
export type DelegationTab = (typeof delegationTabs)[number];
export const delegationHubPath = '/account/delegation-hub';

/** The tab an address names: Taking part for none or an unknown word. */
export function parseDelegationTab(value: string | string[] | undefined): DelegationTab {
  const word = Array.isArray(value) ? value[0] : value;
  return delegationTabs.find((tab) => tab === word) ?? 'taking-part';
}

export function DelegationTabs({
  tab,
  takingPartCount,
}: {
  tab: DelegationTab;
  takingPartCount?: string;
}) {
  return (
    <div className="deleg18-seg">
      <SegmentLinks
        label={v18DelegationWords.tabsLabel}
        segments={[
          {
            id: 'taking-part',
            label: takingPartCount
              ? `${v18DelegationWords.takingPart} · ${takingPartCount}`
              : v18DelegationWords.takingPart,
            href: `${delegationHubPath}?tab=taking-part`,
            current: tab === 'taking-part',
          },
          {
            id: 'organising',
            label: v18DelegationWords.organising,
            href: `${delegationHubPath}?tab=organising`,
            current: tab === 'organising',
          },
        ]}
      />
    </div>
  );
}
