import { afterEach, describe, expect, it, vi } from 'vitest';

// Owner report, 11 Dec 2026: inviting a person left "Participant details could not be confirmed" on screen for good. The
// server accepts a real-use label of two characters or more, but the page refused every label under eleven (the test-mode
// length), so one short invitation made every later read of the programme fail. The page now agrees with the server.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const scope = { subject: 's', issuer: 'i', workspaceId: id(1), programmeId: id(2) };
const view = (label: string) => ({
  synthetic: false,
  workspaceId: id(1),
  programmeId: id(2),
  registrations: [
    { id: id(3), displayLabel: label, consentedAt: '2026-12-01T00:00:00Z', status: 'REGISTERED' },
  ],
  invitations: [{ id: id(4), label, expiresAt: '2999-01-01T00:00:00Z', status: 'ISSUED' }],
  nextInvitationAfter: null,
  nextRegistrationAfter: null,
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});
async function parser(real: boolean) {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_CORRIDRA_REAL_USE_ENABLED', real ? 'true' : 'false');
  return (await import('../../apps/web/app/account/delegations/participant-client'))
    .parseParticipantView;
}

describe('invitation and registration labels', () => {
  it('real use: a short label the server accepted is shown, not treated as a failed read', async () => {
    const parse = await parser(true);
    for (const label of ['Ravi', 'Jane Doe', 'AB'])
      expect(parse(view(label), scope).invitations[0]?.label).toBe(label);
  });
  it('real use: a one-character label is still refused, as the server refuses it', async () => {
    const parse = await parser(true);
    expect(() => parse(view('A'), scope)).toThrow();
  });
  it('test mode keeps the test word', async () => {
    const parse = await parser(false);
    expect(() => parse({ ...view('Synthetic Ravi'), synthetic: true }, scope)).not.toThrow();
    expect(() => parse({ ...view('Ravi'), synthetic: true }, scope)).toThrow();
  });
});
