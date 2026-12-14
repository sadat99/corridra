// The one back link of a staff page that is more than one level deep (operator v3, OV3-06), drawn above the title in the
// header's `above` slot, as the customer pages draw theirs (PageFrameAbove): "Back to Routes and Settings" on the owner page and the Invoice Issuer.
// A full page load, like the links it replaces. Nothing else in the page links to the same address (the breadcrumb is
// plain text). Presentation only.
import './team-back-link.css';
import { OperatorIcon } from '../operator-icon';
import type { TeamBack } from '../../lib/ux/team-parent';

export function TeamBackLink({ back }: { back: TeamBack }) {
  return (
    <div className="ux-frame-above">
      <a className="text-link ux-back" href={back.href}>
        <OperatorIcon name="chevron" />
        <span>{back.label}</span>
      </a>
    </div>
  );
}
