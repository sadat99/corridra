'use client';
// My Businesses in customer account v18 (canvas artboard 9; owner, 29 Nov 2026): one row per business with its name, a
// second line, the person's role as a capsule and the existing Actions menu as "Manage". The second line holds only what
// was read: the profile line from the company profile (a trust label, or "no profile yet"), never a count nobody read.
// The cards under the list (Invite a colleague, Business profile) use the same reads and commands the page already had.
import type { ReactNode } from 'react';
import { StatusPill } from '../move/status-pill';
import { businessProfileWords, type BusinessProfileLine } from '../../../lib/ux/business-profile';
import './businesses-v18.css';

export type BusinessRole = 'owner' | 'admin' | 'member';

export type BusinessRowView = {
  id: string;
  name: string;
  role: BusinessRole;
  archived: boolean;
  /** The profile line, or null while it is unread or could not be read. */
  profile: BusinessProfileLine | null;
  /** The company link status the list already shows, or nothing. */
  link: ReactNode;
  /** The existing Actions menu, labelled Manage; nothing when the person has no action here. */
  menu: ReactNode;
};

export const businessRoleWords: Record<BusinessRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
};
const roleTone = { owner: 'positive', admin: 'info', member: 'unknown' } as const;

export function BusinessRows({ rows }: { rows: readonly BusinessRowView[] }) {
  return (
    <ul className="biz18-rows" aria-label="Your businesses">
      {rows.map((row) => (
        <li key={row.id} className="biz18-row">
          <div className="biz18-words">
            <p className="biz18-name">
              <strong dir="auto">{row.name}</strong>
              {row.archived ? (
                <>
                  {' '}
                  <span className="ux-badge" lang="en">
                    Archived
                  </span>
                </>
              ) : null}
            </p>
            {row.profile ? (
              <p className="biz18-line" lang="en">
                {businessProfileWords(row.profile)}
              </p>
            ) : null}
            {row.link}
          </div>
          <StatusPill words={businessRoleWords[row.role]} tone={roleTone[row.role]} />
          <div className="biz18-manage">{row.menu}</div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Invite a colleague. Email invitations need server work and say so; the code is the existing owner-only invitation, made
 * by the same command as before (the team dialog), so nothing about who may create one or how long it lasts is claimed
 * here beyond what that dialog states when the code is shown.
 */
export function InviteCard({
  byEmail,
  target,
  ownsMany,
  ownsNone,
  onCreate,
}: {
  /** The "Invite by email, Coming soon" row, drawn by the page from the catalogue. */
  byEmail: ReactNode;
  target: { id: string; name: string } | null;
  ownsMany: boolean;
  ownsNone: boolean;
  onCreate: (id: string) => void;
}) {
  return (
    <section className="biz18-card" aria-labelledby="biz18-invite-title">
      <h2 id="biz18-invite-title" lang="en">
        Invite a colleague
      </h2>
      {byEmail}
      <p lang="en">
        {ownsNone
          ? 'Only the owner of a business can create an invitation code.'
          : target
            ? `Create a code for ${target.name} and share it privately. Your colleague joins with it from Join a Business. You can cancel an invitation from the team list.`
            : ownsMany
              ? 'Choose the business you act for at the top of the page to create a code for it, or use Manage on one of your own.'
              : 'Only the owner of a business can create an invitation code.'}
      </p>
      {target ? (
        <button
          type="button"
          className="button biz18-btn"
          lang="en"
          onClick={() => onCreate(target.id)}
        >
          Create Invitation Code
        </button>
      ) : null}
    </section>
  );
}

/** Business profile: the profile's real trust label with a way to the profile page, and nothing more. */
export function ProfileCard({
  name,
  profile,
  href,
  canEdit,
}: {
  name: string;
  profile: BusinessProfileLine | null;
  href: string;
  canEdit: boolean;
}) {
  return (
    <section className="biz18-card" aria-labelledby="biz18-profile-title">
      <h2 id="biz18-profile-title" lang="en">
        Business profile
      </h2>
      <p className="biz18-card-name" dir="auto">
        {name}
      </p>
      {profile ? (
        profile.kind === 'label' ? (
          <StatusPill words={profile.label} tone="info" />
        ) : (
          <p lang="en">No profile has been written yet.</p>
        )
      ) : (
        <p lang="en">The profile could not be read just now.</p>
      )}
      <p lang="en">Everything in a company profile is self-reported and unverified.</p>
      {/* A plain link, as the menu rows of this list are: the workspaces screen leaves by a page load and does not carry the router. */}
      <a className="button button-secondary biz18-btn" href={href} lang="en">
        {canEdit ? 'Edit Company Profile' : 'View Company Profile'}
      </a>
    </section>
  );
}
