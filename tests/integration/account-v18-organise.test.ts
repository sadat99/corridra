import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';
import { isTitleCase } from '../../apps/web/lib/ux/title-case';

// Customer account v18 Organise (gap spec 9; canvas artboards 13, 16, 17, 18, 19, 20 and 7; owner, 29 Nov 2026, relayed
// via G77: progress bars with their words, five fields on step 1, back-arrow context line, the horizontal stage bar and
// underlined views). The wizard has the canvas sentence as its h1 on every step, four labelled bars with "Step N of 4",
// Who can join and Terms and fees as steps 2 and 3, a review checklist with Done or Not set, Publish Programme, and a
// live page after Publish. The room draws the request Room's row stage bar and underlined views. With
// CORRIDRA_UX_ACCOUNT_V18 at "false" the wizard, the page and the room are as they were.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (
  element: unknown,
) => string;

const draft = vi.hoisted(() => ({ value: null as Record<string, unknown> | null }));
vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    className,
  }: {
    children: unknown;
    href: string;
    className?: string;
  }) => createElement('a', { href, className }, children as never),
}));
vi.mock('../../apps/web/lib/ux/use-form-draft', () => ({
  useFormDraft: () => ({
    draft: draft.value,
    restored: true,
    save: () => {},
    clear: () => {},
  }),
}));
vi.doMock(web.resolve('next/navigation'), () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const render = (type: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(type, props));
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');
const dashes = /[–—]/;

const workspaceId = '22222222-2222-4222-8222-222222222222';
const base = {
  subject: 'synthetic-alice',
  issuer: 'https://issuer.example',
  workspaceId,
  templatesEnabled: false,
  onPublished: () => {},
  onDenied: () => {},
};
const kept = (step: number, over: Record<string, unknown> = {}) => ({
  step,
  title: 'Synthetic Guangzhou buying trip',
  destination: 'Guangzhou, China',
  templateId: '',
  dates: '12 to 16 March 2027',
  unsure: false,
  audience: 'Importers of textiles and trims.',
  summary: 'Meet textile and trim suppliers in Guangzhou.',
  fee: '',
  capacity: '40',
  eligibility: 'A registered company with an import licence.',
  ...over,
});

describe('the wizard words', () => {
  it('are the canvas sentences, with no em or en dash, and the action is Title Case', async () => {
    const words = await load('app/account/delegations/organise-v18.tsx');
    expect(words.organiseSteps).toEqual([
      'Name and place',
      'Who can join',
      'Terms and fees',
      'Review and publish',
    ]);
    expect(words.organiseHeadings).toEqual([
      'Set up a delegation.',
      'Who can join.',
      'Terms and fees.',
      'Review and publish.',
    ]);
    expect(words.organiseLeads[0]).toBe(
      'Nothing is public until you publish. Your answers are kept as you go.',
    );
    expect(words.organiseLeads[1]).toBe('Decide who may apply, how many, and how they get in.');
    expect(words.organiseLeads[2]).toBe(
      'What participants agree to, and what they pay you. Corridra does not collect the money.',
    );
    expect(words.organiseLeads[3]).toBe(
      'Check everything. Publishing makes the page public and opens applications.',
    );
    expect(words.organisePublish).toBe('Publish Programme');
    expect(isTitleCase(words.organisePublish)).toBe(true);
    for (const text of [
      ...words.organiseSteps,
      ...words.organiseHeadings,
      ...words.organiseLeads,
      words.organiseAfterPublishing,
      words.organiseEligibilityHelper,
    ])
      expect(text).not.toMatch(dashes);
    expect(words.organiseEligibilityHelper).toBe(
      'Eligibility helps you assess applicants. You still decide each place.',
    );
    expect(words.organiseAfterPublishing).toBe(
      'You add terms, more prices and your own plan in the organiser room after publishing.',
    );
    expect(source('app/account/delegations/organise-v18.tsx')).not.toMatch(dashes);
  });
});

// Words are checked on what is read, with generated ids (programme and workspace ids such as "5fee39aa-...") and dates taken
// out first. Tags, field names, classes and the share host (`<progress`, `name="first-fee"`, `org18-`, `wa.me`) stay plain
// markup checks: they sit in markup or links that no id can spell. Source files and CSS are static text and stay as they were.
const seen = { html: true };
const seenAnyCase = { html: true, ignoreCase: true };

describe('the forbidden-word checks of this file', () => {
  it('catches a leaked word (mutant) and ignores a generated id', () => {
    const leak =
      '<ol><li>Name: Done</li><li>Not needed</li></ol><button>Save and Finish Later</button>';
    expect(findForbidden(leak, ['Not tracked yet', 'Done'], seen)).toHaveLength(1);
    expect(findForbidden(leak, ['skipped', 'not needed'], seenAnyCase)).toHaveLength(1);
    expect(findForbidden(leak, ['Save and Finish Later'], seenAnyCase)).toHaveLength(1);
    const id =
      '<a href="/account/delegations/organise?programme=5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37" data-id="5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37">Open</a>';
    expect(findForbidden(id, ['Done', 'fee', 'Copy Link'], seen)).toEqual([]);
  });
});

describe('the four bars', () => {
  it('name every step, mark the current one, and keep the words "Step N of 4: Name" with the next step', async () => {
    const { OrganiseSteps } = await load('app/account/delegations/organise-v18.tsx');
    const second = render(OrganiseSteps, { step: 1 });
    for (const name of [
      '1 Name and place',
      '2 Who can join',
      '3 Terms and fees',
      '4 Review and publish',
    ])
      expect(second).toContain(name);
    expect(second).toContain('Step 2 of 4: Who can join');
    expect(second).toContain(' · Next: ');
    expect(second).toContain('Terms and fees');
    expect(second.match(/aria-current="step"/g)).toHaveLength(1);
    // A finished step says so in words for assistive technology, not by colour alone.
    expect(second).toContain(', done');
    const last = render(OrganiseSteps, { step: 3 });
    expect(last).toContain('Step 4 of 4: Review and publish');
    expectNoForbidden(last, ['Next:'], seen);
  });
});

describe('the first run with the switch on', () => {
  it('step 1 is "Set up a delegation." with the five canvas fields and the live preview', async () => {
    draft.value = kept(0);
    const { FirstRun } = await load('app/account/delegations/first-run.tsx');
    const html = render(FirstRun, { ...base, v18: true });
    expect(html).toContain('<h1');
    expect(html).toContain('Set up a delegation.');
    expect(html).toContain('Nothing is public until you publish. Your answers are kept as you go.');
    expect(html).toContain('Step 1 of 4: Name and place');
    expect(html).toContain('Next: Who can join');
    for (const field of ['first-title', 'first-destination', 'first-dates', 'first-summary'])
      expect(html).toContain(`name="${field}"`);
    for (const label of ['Name', 'Where', 'Dates', 'Purpose'])
      expect(html).toContain(`<span>${label}</span>`);
    expect(html).toContain('Live preview of your public page');
    expect(html).toContain('Your public page so far');
    expect(html).toContain('Places, price and how to apply fill in as you go.');
    // No other step's lines, no old step heading, no single progress element.
    expect(html).not.toContain('name="first-fee"');
    expect(html).not.toContain('<progress');
    expectNoForbidden(html, ['Set up your delegation'], seen);
    // Not drawn: the button that only repeats what the first run already does.
    expectNoForbidden(html, ['Save and Finish Later'], seenAnyCase);
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it('step 2 is "Who can join." and asks eligibility, places and apply by with the helper', async () => {
    draft.value = kept(1);
    const { FirstRun } = await load('app/account/delegations/first-run.tsx');
    const html = render(FirstRun, { ...base, v18: true });
    expect(html).toContain('Who can join.');
    expect(html).toContain('Decide who may apply, how many, and how they get in.');
    expect(html).toContain('Step 2 of 4: Who can join');
    expect(html).toContain('Next: Terms and fees');
    for (const field of ['first-audience', 'first-eligibility', 'first-capacity', 'first-closes'])
      expect(html).toContain(`name="${field}"`);
    expect(html).toContain('Eligibility helps you assess applicants. You still decide each place.');
    // Structured eligibility, a minimum to run and a waiting list need the server: no control is drawn for them.
    expect(html).not.toContain('type="checkbox" name="first-eligib');
    expectNoForbidden(html, ['Minimum to run', 'Waiting list'], seen);
    expect(html).toContain('Back');
  });

  it('step 3 is "Terms and fees." with the fee line and where the rest is done', async () => {
    draft.value = kept(2);
    const { FirstRun } = await load('app/account/delegations/first-run.tsx');
    const html = render(FirstRun, { ...base, v18: true });
    expect(html).toContain('Terms and fees.');
    expect(html).toContain('Corridra does not collect the money.');
    expect(html).toContain('name="first-fee"');
    expect(html).toContain(
      'You add terms, more prices and your own plan in the organiser room after publishing.',
    );
    // The first run still writes no terms or price tier: it calls the same four routes as before.
    expect(html).toContain('The amount, the currency and who it is paid to.');
  });

  it('step 4 is a checklist of Done and Not set, the public preview, both ticks and Publish Programme', async () => {
    draft.value = kept(3, { fee: '' });
    const { FirstRun } = await load('app/account/delegations/first-run.tsx');
    const html = render(FirstRun, { ...base, v18: true });
    expect(html).toContain('Review and publish.');
    expect(html).toContain(
      'Check everything. Publishing makes the page public and opens applications.',
    );
    expect(html).toContain('Step 4 of 4: Review and publish');
    expect(html).toContain('Checks');
    expect(html).toContain('Name, place and dates');
    expect(html).toContain(': Done');
    // The fee was left empty: it says Not set, in words.
    expect(html).toMatch(/Fee<span class="org18-check-state">: Not set<\/span>/);
    expect(html).toContain('What the public will see');
    expect(html).toContain('name="first-ack-planning"');
    expect(html).toContain('name="first-ack-page"');
    expect(html).toContain('Publish Programme');
    expectNoForbidden(html, ['Publish the Page'], seen);
    expectNoForbidden(html, ['Save and Finish Later'], seenAnyCase);
    expect(html).toContain('aria-label="Edit Fee"');
  });

  it('the Done tick is a shape as well as a colour', () => {
    const css = source('app/account/delegations/organise-v18.css');
    expect(css).toMatch(/\.org18-checks li\[data-done='true'\] \.org18-tick/);
    expect(source('app/account/delegations/organise-v18.tsx')).toContain(
      'item.done ? <CorridraIcon name="check" /> : null',
    );
  });
});

describe('the first run with the switch off', () => {
  it('is the earlier wizard: its h2, its step heading, one progress element and the old step words', async () => {
    draft.value = kept(0);
    const { FirstRun } = await load('app/account/delegations/first-run.tsx');
    const html = render(FirstRun, { ...base });
    expect(html).toContain('Set up your delegation');
    expect(html).toContain('Step 1 of 4: Name and place');
    expect(html).toContain('<progress');
    expectNoForbidden(html, ['Set up a delegation.'], seen);
    expect(html).not.toContain('org18-');
    expect(html).not.toContain('<h1');
    draft.value = kept(1);
    const second = render(FirstRun, { ...base });
    expect(second).toContain('Step 2 of 4: Dates and people');
    expect(second).toContain('name="first-summary"');
    draft.value = kept(3);
    const review = render(FirstRun, { ...base });
    expect(review).toContain('Publish the Page');
    expectNoForbidden(review, ['Publish Programme'], seen);
  });

  it('keeps the first run lines and its existing keys; the new lines are separate constants', async () => {
    const run = await load('app/account/delegations/first-run.tsx');
    expect(run.firstRunStepLines).toEqual([
      ['title', 'destination'],
      ['dates', 'audience', 'summary'],
      ['fee', 'capacity'],
      [],
    ]);
    expect(run.firstRunMoreLines).toEqual(['organiser', 'focus', 'eligibility', 'closes']);
    const text = source('app/account/delegations/first-run.tsx');
    for (const key of [
      'pp.first.step.name',
      'pp.first.step.dates',
      'pp.first.step.fee',
      'pp.first.step.review',
      'pp.first.title',
      'pp.first.lead',
      'pp.edit.publish',
      'pp.edit.progress',
    ])
      expect(text, key).toContain(`'${key}'`);
  });
});

describe('the lines each v18 step asks for', () => {
  it('cover every line the page needs, once, so Publish can still be reached', async () => {
    const run = await load('app/account/delegations/first-run.tsx');
    const asked = [...run.firstRunStepLinesV18.flat(), ...run.firstRunMoreLinesV18];
    expect(new Set(asked).size).toBe(asked.length);
    // The same eleven lines the first run always had: none is dropped, none is invented.
    expect([...asked].sort()).toEqual(
      [...run.firstRunStepLines.flat(), ...run.firstRunMoreLines].sort(),
    );
    expect(run.firstRunStepLinesV18[0]).toEqual(['title', 'destination', 'dates', 'summary']);
    expect(run.firstRunStepLinesV18[2]).toEqual(['fee']);
    expect(run.firstRunStepLinesV18[3]).toEqual([]);
  });
});

describe('the review checklist', () => {
  it('says Done or Not set in words and edits the step the line is on', async () => {
    const { ReviewChecklist } = await load('app/account/delegations/organise-v18.tsx');
    const html = render(ReviewChecklist, {
      locked: false,
      onEdit: () => {},
      items: [
        { key: 'a', label: 'Purpose', value: 'Meet suppliers', done: true, step: 0 },
        { key: 'b', label: 'Fee', value: '', done: false, step: 2 },
      ],
    });
    expect(html).toContain('Purpose<span class="org18-check-state">: Done</span>');
    expect(html).toContain('Fee<span class="org18-check-state">: Not set</span>');
    expect(html).toContain('data-done="true"');
    expect(html).toContain('data-done="false"');
    expect(html).toContain('Meet suppliers');
    expect(html).toContain('aria-label="Edit Fee"');
  });
});

describe('the live page', () => {
  const props = {
    subject: 'synthetic-alice',
    issuer: 'https://issuer.example',
    workspaceId,
    programmeId: '33333333-3333-4333-8333-333333333333',
    name: 'Guangzhou buying trip',
    onOpenRoom: () => {},
  };
  it('is "Your programme is live." with the invitation card, what happens next and one primary', async () => {
    const { OrganiseLive } = await load('app/account/delegations/organise-v18.tsx');
    const html = render(OrganiseLive, { ...props, canInvite: true });
    expect(html).toContain('Your programme is live.');
    expect(html).toContain('Invite people directly');
    expect(html).toContain('Create Invitation Code');
    expect(html).toContain('What happens next');
    expect(html.match(/<li>/g)).toHaveLength(4);
    expect(html).toContain('Open the Organiser Room');
    expect(html.match(/primary-link/g)).toHaveLength(1);
    // Before the page's own record is read there is no link, no date and no share link: nothing is invented.
    expectNoForbidden(html, ['Copy Link', 'is open for applications'], seen);
    expect(html).not.toContain('wa.me');
    expect(html).not.toMatch(dashes);
  });
  it('draws no invitation card where the room has no Participants view', async () => {
    const { OrganiseLive } = await load('app/account/delegations/organise-v18.tsx');
    const html = render(OrganiseLive, { ...props, canInvite: false });
    expectNoForbidden(html, ['Create Invitation Code'], seen);
    expect(html).toContain('Open the Organiser Room');
  });
  it('shows the link, the date and the share links only from the page record, for an open page', () => {
    const live = source('app/account/delegations/organise-v18.tsx');
    // Only a published page has a public address, and the date is read from the record.
    expect(live).toContain("const open = view?.state === 'OPEN';");
    expect(live).toContain(
      "open && view?.address && origin ? `${origin}/delegations/${view.address}` : ''",
    );
    expect(live).toContain('open && view?.closesAt ? shortDay(view.closesAt)');
    expect(live).toContain('{url ? (');
    // The share links are plain links to the providers' public share addresses, in a new tab, said in words, and
    // carry nothing but the public address.
    expect(live).toContain('https://wa.me/?text=${encodeURIComponent(url)}');
    expect(live).toContain(
      'https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}',
    );
    expect(live.match(/target="_blank"/g)).toHaveLength(2);
    expect(live.match(/rel="noopener noreferrer"/g)).toHaveLength(2);
    expect(live.match(/\(opens in a new tab\)/g)).toHaveLength(2);
    expect(live).toContain('<CopyButton value={url}');
    expect(live).toContain('label="Copy Link"');
    expect(live).toContain('Share on WhatsApp');
    expect(live).toContain('Share on Facebook');
    // It writes nothing: one read of the page the editor already reads.
    expect(live).not.toMatch(/method:\s*'POST'/);
    expect(live).toContain('/api/customer-programme-pages?view=page');
  });
  it('hands over to the room: the Participants view for the invitation, the Overview for the room', () => {
    const live = source('app/account/delegations/organise-v18.tsx');
    expect(live).toContain("onOpenRoom('people')");
    expect(live).toContain("onOpenRoom('overview')");
    const list = source('app/account/delegations/customer-programmes.tsx');
    expect(list).toContain('onOpenRoom={openRoom}');
    expect(list).toContain('canInvite={participantsEnabled && roomEnabled}');
    expect(list).toContain('openLens={roomLens?.programmeId === p.id ? roomLens : null}');
    const run = source('app/account/delegations/first-run.tsx');
    expect(run).toContain('if (v18) setLive({ id: programmeId, name: page.title.trim() });');
  });
});

describe('the Organise room stage bar', () => {
  it('is the six programme stages as a row; a stage with no record says Not tracked yet', async () => {
    const { ProgrammeStageRow } = await load('app/account/delegations/programme-stage-v18.tsx');
    const none = render(ProgrammeStageRow, { counts: null });
    expect(none).toContain('data-variant="row"');
    for (const name of ['Set up', 'Invite', 'Register', 'Plan the days', 'Run', 'Report'])
      expect(none).toContain(name);
    // Set up is done because the programme exists; the others have no record behind them.
    expect(none).toContain('Set up, Done');
    expect(none.match(/Not tracked yet/g)?.length).toBeGreaterThanOrEqual(5);
    expectNoForbidden(none, ['skipped', 'not needed'], seenAnyCase);
    expect(none).not.toContain('aria-current="step"');
    const started = render(ProgrammeStageRow, {
      counts: { invitations: 0, used: 0, open: 0, registered: 0, complete: true },
    });
    expect(started).toContain('Invite, Now');
    expect(started).toContain('Register, Later');
    expect(started.match(/aria-current="step"/g)).toHaveLength(1);
    // Before the first read answers: no state is claimed, and the line says the room is checking.
    const checking = render(ProgrammeStageRow, { counts: null, checking: true });
    expect(checking).toContain('Checking where this programme stands');
    expectNoForbidden(checking, ['Not tracked yet', 'Done'], seen);
  });
  it('keeps the Invite stage a shortcut to Participants', async () => {
    const { ProgrammeStageRow } = await load('app/account/delegations/programme-stage-v18.tsx');
    const html = render(ProgrammeStageRow, { counts: null, onInvite: () => {} });
    expect(html).toContain('aria-label="Invite: Open Participants"');
  });
});

describe('the room and the page with the switch off', () => {
  const room = source('app/account/delegations/programme-room.tsx');
  const list = source('app/account/delegations/customer-programmes.tsx');
  const page = source('app/account/delegations/[workspaceId]/page.tsx');
  it('the room draws the earlier vertical stage and chip views unless v18 is passed', () => {
    expect(room).toContain('v18 = false,');
    expect(room).toContain("data-account={v18 ? 'v18' : undefined}");
    // The row bar is a branch at the top of Stage; the earlier markup below it is untouched.
    expect(room).toMatch(/if \(v18\)\s+return \(\s+<ProgrammeStageRow/);
    expect(room).toContain('<div className="mr-stage-wrap programme-stage" data-named="true">');
    expect(room).toContain('className="room-stage room-stage--timeline"');
    expect(room.match(/<Stage\s+counts=/g)).toHaveLength(1);
    // The row look and the underlined views are scoped to the v18 attribute.
    const css = source('app/account/delegations/programme-room-v18.css');
    for (const rule of css.match(/^[^\s/@}][^{]*\{/gm) ?? [])
      expect(rule, rule).toContain("[data-account='v18']");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(/);
  });
  it('the list takes v18 as a prop that defaults to off, and the earlier publish path is kept', () => {
    expect(list).toContain('v18 = false,');
    expect(list).toContain('if (!v18) url.hash = `${id}-page`;');
    expect(list).toContain("if (!v18) setMessage(pp('pp.first.published'));");
    expect(list).toContain('setNewChoice(v18);');
    expect(list).toContain('v18={v18}');
  });
  it('the page passes the switch, and with it off keeps the earlier tab, title and no context line', () => {
    expect(page).toContain("const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');");
    expect(page).toContain("tab={v18 ? 'delegations' : 'work'}");
    expect(page).toContain("eyebrow={v18 ? 'DELEGATIONS' : 'REQUESTS'}");
    expect(page).toContain("uxSwitchOn('CORRIDRA_UX_PROGRAMME') || v18 ? (");
    expect(page).toContain('quietTitle={v18 ? true : undefined}');
    expect(page).toContain('v18={v18}');
    expect(page).toContain("here={business ? `Organise · For ${business}` : 'Organise'}");
    // Off, the business is never read.
    expect(page).toContain('const business = v18 ? await businessName(id.data) : null;');
  });
  it('the wizard h1 stands in for the frame h1, and the page keeps exactly one h1', () => {
    expect(list).toContain(
      "{v18 && !(firstRun && status === 'ready' && (roomEnabled ? creating : true)) && (",
    );
    expect(list).toContain('<h1 className="sr-only">Plan delegations</h1>');
  });
  it('the new stylesheets use tokens only', () => {
    for (const file of [
      'app/account/delegations/organise-v18.css',
      'app/account/delegations/programme-room-v18.css',
      'app/account/delegations/[workspaceId]/organise-page-v18.css',
    ]) {
      const css = source(file);
      expect(css, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
      expect(css, file).not.toMatch(dashes);
    }
  });
});
