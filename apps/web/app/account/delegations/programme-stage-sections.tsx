// One section of an organising-room stage (owner boards J16 and J17, 8 Dec 2026): a card with its title, one line saying why
// it exists, and the panel. Titles and why lines are the board's words (v18StageSectionWords); the card is the room's own
// `.programme-card`. A panel that draws its own cards (a `bare` section) is not wrapped.
import type { ReactNode } from 'react';
import { sectionDomId, type RoomSectionKey } from '../../../lib/programme-stages';
import { v18StageSectionWords as words } from '../../../lib/ux/account-v18-words';

export function StageCard({
  programmeId,
  section,
  children,
}: {
  programmeId: string;
  section: Exclude<RoomSectionKey, 'actions'>;
  children: ReactNode;
}) {
  const text = words[section];
  return (
    <section
      id={sectionDomId(programmeId, section)}
      data-section={section}
      className="programme-card programme-stage-card"
      aria-labelledby={`${sectionDomId(programmeId, section)}-title`}
    >
      <h4 id={`${sectionDomId(programmeId, section)}-title`} className="programme-card-title">
        {text.title}
      </h4>
      <p className="room-group-purpose programme-card-why">{text.why}</p>
      <div className="programme-stage-card-body">{children}</div>
    </section>
  );
}
