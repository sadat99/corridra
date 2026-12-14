// The parent of a staff page that is more than one level deep (operator v3, OV3-06, amended by ADR-099): where its one
// back link leads. The five Business pages are top pages like Missions and carry no back link; the owner page and the
// Invoice Issuer sit under Business, Routes and Settings. Pure, so it is tested without a browser. The back link is
// navigation only: it grants nothing, and the parent page still checks the role.
import { teamSectionHref } from './shells';

export type TeamBack = { label: string; href: string };

/** The owner page and the Invoice Issuer go back to Routes and Settings (/operator/settings with section addresses on). */
export const settingsBack = (urls: boolean, workspace = ''): TeamBack => ({
  label: 'Back to Routes and Settings',
  href: teamSectionHref('workspace-settings', urls, workspace),
});

/** A refused owner page or Invoice Issuer goes to Money, which every role that sees Business can open (Settings is owner and admin only). */
export const moneyBack = (urls: boolean, workspace = ''): TeamBack => ({
  label: 'Back to Money',
  href: teamSectionHref('workspace-commercial', urls, workspace),
});
