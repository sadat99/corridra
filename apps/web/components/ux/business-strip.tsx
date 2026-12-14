// The Business strip (ADR-099): Money, Reports, Team, Settings and System as one grey pill row under the title of every
// Business page. Links only (see businessStripFor in lib/ux/team-map.ts): each link is a page the role may already open.
// It is the same row as the family row of Work and Network, so it looks and behaves the same; the words are English
// until the native review opens, so the row is marked lang="en" (by the shared row). The row of the page's own tabs under
// it (Audit, Health, Owner Controls) is drawn as quiet underlined tabs, so the two levels read as strip, then tabs.
import type { FamilyTab } from '../../lib/ux/team-map';
import { TeamFamilyTabs } from './team-family-tabs';

export function BusinessStrip({ label, tabs }: { label: string; tabs: readonly FamilyTab[] }) {
  return <TeamFamilyTabs label={label} tabs={tabs} className="ux-business-strip" />;
}
