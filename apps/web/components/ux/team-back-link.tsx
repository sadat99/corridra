'use client';
// The one back link of a staff page that is more than one level deep (operator v3, OV3-06), drawn above the title in the
// header's `above` slot, as the customer pages draw theirs (PageFrameAbove): "Back to Business" on a page under Business.
// A full page load, like the links it replaces. Nothing else in the page links to the same address (the breadcrumb is
// plain text). Presentation only. The workspace sections (Money, Reports and the rest) take their parent from the place
// in view, which follows the address like the title does.
import './team-back-link.css';
import { useSyncExternalStore } from 'react';
import { OperatorIcon } from '../operator-icon';
import { teamBackForPlace, type TeamBack } from '../../lib/ux/team-parent';
import {
  readServerTeamContext,
  readTeamContext,
  subscribeTeamContext,
} from '../../lib/ux/team-context';
import { useDeskPlace } from './desk-segments';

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

/** The back link of the workspace section in view, if it sits under Business: none on Today, Missions and the rest. */
export function TeamSectionBack() {
  const place = useDeskPlace('home');
  const { tenant } = useSyncExternalStore(
    subscribeTeamContext,
    readTeamContext,
    readServerTeamContext,
  );
  const back = teamBackForPlace(place, tenant);
  return back ? <TeamBackLink back={back} /> : null;
}
