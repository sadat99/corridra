import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  changeGoal,
  emptyAnswers,
  firstOpenStep,
  fromDraftDetails,
  stepAnswered,
  summaryRows,
  toDraftDetails,
  toggleOutcome,
  wizardGoalMap,
  type WizardAnswers,
} from '../../apps/web/lib/ux/wizard-v18-model';
import {
  wizardGoalCopy,
  wizardGoalOrder,
  wizardStepTitle,
  wizardWords,
} from '../../apps/web/lib/ux/account-v18-wizard-words';

// Customer account v18 New Request dialog (slice 6; canvas wizard; owner, 3 Dec 2026): six steps (Goal, Where, Type,
// Outcomes, Details, Review), the live summary, outcomes by goal, greyed reasons that stay focusable, the consent tick,
// Send Request, a draft kept on close, and the switch-off state: with CORRIDRA_UX_ACCOUNT_V18 at "false" (or for a sample
// business) the five-step form is drawn as before. Name, email and business come from the account and Acting for.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

const business = '11111111-1111-4111-8111-111111111111';
let synthetic = false;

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
vi.doMock(web.resolve('next/navigation'), () => ({
  redirect: (to: string) => {
    throw new Error('redirect:' + to);
  },
  notFound: () => {
    throw new Error('notFound');
  },
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => '/',
}));
vi.mock('../../packages/config/src/index.ts', () => ({
  readNeonAuthConfig: () => ({ NEON_AUTH_BASE_URL: 'https://auth.example' }),
}));
vi.mock('../../apps/web/lib/neon-auth', () => ({
  neonAuth: () => ({
    getSession: async () => ({
      data: {
        user: {
          id: 'user-1',
          emailVerified: true,
          name: 'Amina Rahman',
          email: 'amina@acme.example',
        },
      },
    }),
  }),
}));
vi.mock('../../apps/web/lib/foundations', () => ({
  foundations: () => ({
    ready: Promise.resolve(),
    customerRequests: { list: async () => ({ requests: [] }) },
    customerWorkspaces: {
      list: async () => [
        { id: business, name: 'Acme Textiles', role: 'owner', synthetic, archived: false },
      ],
    },
  }),
}));
vi.mock('server-only', () => ({}));
vi.mock('../../apps/web/components/workspace-shell', () => ({
  WorkspaceShell: ({ children }: { children: unknown }) => createElement('main', null, children),
}));
vi.mock('../../apps/web/components/customer-shell', () => ({
  CustomerShell: ({ title, children }: { title: string; children: unknown }) =>
    createElement('main', { 'data-title': title }, children as never),
}));
vi.mock('../../apps/web/app/account/request/private-request-intake', () => ({
  PrivateRequestIntake: ({ workspaceId }: { workspaceId: string }) =>
    createElement('form', { 'data-intake': workspaceId }),
}));

const names = [
  'DATA_ENVIRONMENT',
  'CORRIDRA_CUSTOMER_REQUESTS_ENABLED',
  'CORRIDRA_CUSTOMER_WORKSPACES_ENABLED',
  'CORRIDRA_UX_ACCOUNT_V18',
  'CORRIDRA_REAL_USE_ENABLED',
  'VERCEL_ENV',
] as const;
const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
beforeEach(() => {
  process.env.DATA_ENVIRONMENT = 'real';
  process.env.CORRIDRA_REAL_USE_ENABLED = 'true';
  process.env.CORRIDRA_CUSTOMER_REQUESTS_ENABLED = 'true';
  process.env.CORRIDRA_CUSTOMER_WORKSPACES_ENABLED = 'true';
  delete process.env.CORRIDRA_UX_ACCOUNT_V18;
  delete process.env.VERCEL_ENV;
  synthetic = false;
});
afterEach(() => {
  for (const name of names)
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
});

const who = {
  name: 'Amina Rahman',
  email: 'Amina@Acme.example',
  business: 'Acme Textiles',
  timezone: 'Asia/Dhaka',
};
const complete = (goal: 'source' | 'sell' | 'delegation'): WizardAnswers => {
  const map = wizardGoalMap[goal];
  return {
    goal,
    country: 'China',
    type: map.types[0]!.key,
    outcomes: [map.outcomes[0]!.key, map.outcomes[2]!.key],
    details: 'Denim, 5000 metres a month, ready by March.',
    consent: true,
  };
};

describe('the answers and the steps', () => {
  it('opens each step only when it is answered, and the goal changes what the later steps offer', () => {
    let a = emptyAnswers;
    expect(stepAnswered(a, 0)).toBe(false);
    a = changeGoal(a, 'sell').answers;
    expect(stepAnswered(a, 0)).toBe(true);
    expect(stepAnswered(a, 1)).toBe(false);
    a = { ...a, country: 'India' };
    expect(stepAnswered(a, 1)).toBe(true);
    // A type of another goal does not answer this goal's step.
    expect(stepAnswered({ ...a, type: 'fabric' }, 2)).toBe(false);
    expect(stepAnswered({ ...a, type: 'home' }, 2)).toBe(true);
    expect(stepAnswered(a, 3)).toBe(false);
    expect(stepAnswered({ ...a, details: 'short' }, 4)).toBe(false);
    expect(stepAnswered({ ...a, details: 'A few words about it.' }, 4)).toBe(true);
    expect(stepAnswered(a, 5)).toBe(false);
    expect(firstOpenStep(a)).toBe(2);
    expect(firstOpenStep(complete('sell'))).toBe(5);
  });

  it('changing the goal clears the type and outcomes and says so; the first pick and the same pick say nothing', () => {
    const first = changeGoal(emptyAnswers, 'source');
    expect(first.cleared).toBe(false);
    const filled = { ...complete('source'), consent: false };
    expect(changeGoal(filled, 'source')).toEqual({ answers: filled, cleared: false });
    const moved = changeGoal(filled, 'delegation');
    expect(moved.cleared).toBe(true);
    expect(moved.answers.type).toBe('');
    expect(moved.answers.outcomes).toEqual([]);
    // Where and the details are about the person's request, not the goal, so they stay.
    expect(moved.answers.country).toBe('China');
    expect(moved.answers.details).toBe(filled.details);
    expect(wizardWords.goalChanged).toBe('Your choices were updated for the new goal.');
  });

  it('keeps the outcomes in the order of the cards and lets a tick be taken back', () => {
    let a = changeGoal(emptyAnswers, 'source').answers;
    a = toggleOutcome(toggleOutcome(a, 'quotes'), 'intros');
    expect(a.outcomes).toEqual(['intros', 'quotes']);
    expect(toggleOutcome(a, 'intros').outcomes).toEqual(['quotes']);
    expect(stepAnswered(toggleOutcome(toggleOutcome(a, 'intros'), 'quotes'), 3)).toBe(false);
  });

  it('the summary shows only the rows answered, in step order, and never echoes the details', () => {
    expect(summaryRows(emptyAnswers)).toEqual([]);
    const rows = summaryRows({ ...complete('source'), details: 'Private words here' });
    expect(rows.map((row) => row.key)).toEqual(['goal', 'where', 'type', 'outcomes', 'details']);
    expect(rows[0]!.values).toEqual(['Source suppliers']);
    expect(rows[3]!.values).toEqual(['Relevant supplier introductions', 'Price quotes']);
    expect(JSON.stringify(rows)).not.toContain('Private words here');
    expect(wizardWords.summary.empty).toBe('Your answers appear here as you go.');
  });
});

describe('the words', () => {
  it('say what the spec says for each goal, in the order of the canvas', () => {
    expect(wizardGoalOrder).toEqual(['source', 'sell', 'delegation']);
    expect(wizardStepTitle(1, 'source')).toBe('Where do you want to source from?');
    expect(wizardStepTitle(1, 'sell')).toBe('Where do you want to sell?');
    expect(wizardStepTitle(1, 'delegation')).toBe('Where is the delegation going?');
    expect(wizardStepTitle(2, 'source')).toBe('What do you need?');
    expect(wizardStepTitle(2, 'sell')).toBe('What do you sell?');
    expect(wizardStepTitle(2, 'delegation')).toBe('What kind of delegation?');
    expect(wizardStepTitle(3, 'sell')).toBe('What would help most?');
    expect(wizardStepTitle(4, 'source')).toBe('Tell us what you need');
    expect(wizardStepTitle(4, 'sell')).toBe('Tell us what you sell');
    expect(wizardStepTitle(4, 'delegation')).toBe('Tell us about the group');
    expect(wizardStepTitle(5, null)).toBe('Check and send');
    expect(wizardGoalCopy.delegation.label).toBe('Run a delegation');
    expect(wizardGoalCopy.source.types.fabric).toEqual({
      label: 'Fabric and materials',
      hint: 'Yarn, denim, trims',
    });
  });

  it('use no em dash, and the greyed reasons are the ones written for the steps', () => {
    expect(JSON.stringify(wizardWords)).not.toMatch(/—|–/);
    expect(JSON.stringify(wizardGoalCopy)).not.toMatch(/—|–/);
    expect(wizardWords.reasons.details).toBe('Add a few words');
    expect(wizardWords.reasons.consent).toBe('Tick to send');
    expect(wizardWords.errors.send).toBe(
      'We could not send your request. Your answers are kept. Try again.',
    );
    expect(wizardWords.errors.denied).toBe('Pick a business in Acting for, then try again.');
    expect(wizardWords.errors.conflict).toBe('This request was already sent. Open it in My Work.');
    expect(wizardWords.draftSaved).toBe('Draft saved in My Work.');
  });
});

describe('the mapping to the records that already exist', () => {
  it.each(['source', 'sell', 'delegation'] as const)(
    'a finished %s request becomes a valid request brief with the contact from the account',
    async (goal) => {
      const { composeBrief, draftProblems } =
        await import('../../packages/domain/src/mission-drafts');
      const details = toDraftDetails(complete(goal), who);
      expect(draftProblems(details)).toEqual([]);
      const brief = composeBrief(details);
      expect(brief).not.toBeNull();
      // Account-sourced contact is accepted as it is: the name, the lower-cased address and the business.
      expect(brief).toMatchObject({
        name: 'Amina Rahman',
        email: 'amina@acme.example',
        company: 'Acme Textiles',
        acknowledged: true,
        attendance: 'Not decided',
        market: 'China',
        objective: wizardGoalMap[goal].objective,
      });
      // The words the person chose are kept in the original, not only the value they map to.
      expect(brief!.offer).toContain(
        'Type: ' + wizardGoalCopy[goal].types[complete(goal).type]!.label,
      );
      expect(brief!.offer).toContain('Outcomes wanted: ');
    },
  );

  it('maps each goal outcome to a different existing outcome, and the goal to a family that accepts its objective', async () => {
    const { missionDraftObjectives } = await import('../../packages/domain/src/mission-drafts');
    for (const goal of wizardGoalOrder) {
      const map = wizardGoalMap[goal];
      expect(new Set(map.outcomes.map((o) => o.domain)).size).toBe(map.outcomes.length);
      expect(missionDraftObjectives[map.family]).toContain(map.objective);
      // Every card of the copy has a key in the map, and the other way round.
      expect(Object.keys(wizardGoalCopy[goal].outcomes).sort()).toEqual(
        map.outcomes.map((o) => o.key).sort(),
      );
      expect(Object.keys(wizardGoalCopy[goal].types).sort()).toEqual(
        map.types.map((t) => t.key).sort(),
      );
    }
  });

  it('a draft reopens as the answers it was saved from, and a lone character is kept out of the offer', () => {
    const a = { ...complete('sell'), consent: false };
    expect(fromDraftDetails(toDraftDetails(a, who))).toEqual(a);
    expect(toDraftDetails({ ...a, details: 'x' }, who).offer).toBe('');
    // A draft with no goal yet is still a draft: it has a title and reopens at the first step.
    const started = toDraftDetails({ ...emptyAnswers, goal: 'delegation' }, who);
    expect(started.title).toBe('Run a delegation');
    expect(fromDraftDetails(started)).toEqual({ ...emptyAnswers, goal: 'delegation' });
  });

  it('a person with no display name is named by the address, and a lone letter business is left out of the draft', () => {
    const named = toDraftDetails(complete('sell'), { ...who, name: ' ', business: 'A' });
    expect(named.contactName).toBe('Amina@Acme.example');
    expect(named.companyName).toBe('');
  });
});

describe('the dialog', () => {
  const dialog = async (presetGoal: 'source' | 'sell' | 'delegation' | null = null) => {
    const { NewRequestWizard } = await import('../../apps/web/app/plan/wizard-v18');
    return render(
      createElement(NewRequestWizard, {
        scope: { issuer: 'https://auth.example', subject: 'user-1', workspaceId: business },
        person: { name: 'Amina Rahman', email: 'amina@acme.example' },
        business: 'Acme Textiles',
        draftsEnabled: true,
        resume: false,
        presetGoal,
      }),
    );
  };

  it('opens on the goal with three cards, a greyed Continue that says why, and the summary empty', async () => {
    const html = await dialog();
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Step 1 of 6');
    expect(html).toContain('What do you want to do?');
    expect(html).toContain('Pick one. You can change it before you send.');
    for (const goal of wizardGoalOrder) expect(html).toContain(wizardGoalCopy[goal].label);
    expect(html).toContain('role="radiogroup"');
    // Greyed, not disabled: the button stays in the tab order and carries its reason.
    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Continue<\/button>/);
    expect(html).not.toMatch(/<button[^>]*\sdisabled[\s=>]/);
    expect(html).toContain('Pick one to continue');
    expect(html).toContain('Your answers appear here as you go.');
    // The one help line says why Continue is greyed while nothing is picked, and is the canvas hint ("Closing keeps a draft
    // in My Work") from then on; the canvas hint is never dropped, only taken over by the reason.
    expect(html).toContain('data-kind="reason"');
    expect(readFileSync(resolve('apps/web/app/plan/wizard-v18.tsx'), 'utf8')).toContain(
      '{reason || wizardWords.draftHelp}',
    );
    expect(wizardWords.draftHelp).toBe('Closing keeps a draft in My Work');
    // Announcements are off on the first render, so opening the dialog does not read the summary out.
    expect(html).toContain('aria-live="off"');
    expect(html).toContain('Acting for');
    expect(html).toContain('Acme Textiles');
    expect(html).not.toMatch(/—/);
    // The contact step is gone: nothing asks for a name, company or email.
    expect(html).not.toMatch(/<input[^>]*type="(?:text|email)"/);
  });

  it('starts at step 2 when the address names a goal', async () => {
    const html = await dialog('sell');
    expect(html).toContain('Step 2 of 6');
    expect(html).toContain('Where do you want to sell?');
    expect(html).toContain('Pick one country. More can be added later.');
    expect(html).toContain('Another country');
    expect(html).toContain('Sell abroad');
  });
});

describe('the pages and the switch-off state', () => {
  const open = async () => {
    const { default: page } = await import('../../apps/web/app/account/request/[workspaceId]/page');
    return render(await page({ params: Promise.resolve({ workspaceId: business }) }));
  };

  it('a real business opens the six-step dialog on the request page, with the question kept as the page title', async () => {
    const html = await open();
    expect(html).toContain('Step 1 of 6');
    expect(html).not.toContain('data-intake');
    expect(html).toContain('data-title="What do you want to achieve?"');
    expect(html).toContain('Sending for');
  });

  it('with the switch at "false" the request page draws the five-step form as before', async () => {
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    const html = await open();
    expect(html).toContain('data-intake="' + business + '"');
    expect(html).not.toContain('Step 1 of 6');
    expect(html).not.toContain('Sending for');
  });

  it('a sample business keeps the five-step form, which asks for the test address a sample request needs', async () => {
    synthetic = true;
    process.env.DATA_ENVIRONMENT = 'synthetic';
    delete process.env.CORRIDRA_REAL_USE_ENABLED;
    const html = await open();
    expect(html).toContain('data-intake="' + business + '"');
    expect(html).not.toContain('Step 1 of 6');
  });

  it('the draft page reopens the dialog for a real business and keeps the guided form when the switch is off', () => {
    const page = source('app/account/drafts/[workspaceId]/page.tsx');
    expect(page).toContain("uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') && realMode");
    expect(page).toContain('resume');
    expect(page).toContain('<GuidedRequest');
    const request = source('app/account/request/[workspaceId]/page.tsx');
    expect(request).toContain('v18 && realMode ? (');
    expect(request).toContain('<PrivateRequestIntake');
  });

  it('leaves the five-step form and its segment bar untouched: it neither imports nor draws the dialog', () => {
    const intake = source('app/plan/intake.tsx');
    expect(intake).not.toMatch(/wizard-v18/);
    expect(source('app/plan/plan-stepper.tsx')).toContain('data-testid="plan-segments"');
    expect(source('app/plan/plan-stepper.tsx')).not.toMatch(/wizard/);
  });
});

describe('the dialog source keeps the rules of the spec', () => {
  const dialogSource = source('app/plan/wizard-v18.tsx');
  const partsSource = source('app/plan/wizard-v18-parts.tsx');
  const apiSource = source('app/plan/wizard-v18-api.ts');

  it('lands in the room with the sent mark, and sends with the existing commands only', () => {
    expect(dialogSource).toContain(
      '/account/rooms/${encodeURIComponent(outcome.requestId)}?sent=1',
    );
    expect(apiSource).toContain("'/api/customer-requests'");
    expect(apiSource).toContain("'/api/customer-mission-drafts'");
    expect(apiSource).toMatch(/draftCommandId\('send'/);
    expect(apiSource).toMatch(/draftCommandId\('close'/);
  });

  it('closing by the button, Escape or the dimmed area keeps a draft, and a busy dialog ignores them', () => {
    expect(dialogSource).toContain('onCancel={(event) => {');
    expect(dialogSource).toContain('event.target === event.currentTarget');
    expect(dialogSource).toContain('if (busy || flight.current) return;');
    expect(dialogSource).toContain('finishClose(');
  });

  it('greyed buttons stay focusable and a press moves focus to the first empty field', () => {
    expect(dialogSource).toContain('aria-disabled={busy || (last ? !answers.consent : !answered)}');
    expect(dialogSource).not.toMatch(/<button[^>]*\sdisabled[\s=>]/);
    expect(dialogSource).toContain("querySelector<HTMLElement>('[data-wizard-field]')");
    expect(partsSource).toContain('data-wizard-field=""');
  });

  it('changing an answer takes the consent tick back, so Send agrees to what is on screen', () => {
    expect(dialogSource).toContain('consent: false');
    expect(dialogSource).toContain('{ ...next.answers, consent: false }');
  });

  it('uses tokens only: no raw colour, no inline size, no text-transform on an action', () => {
    const css = source('app/plan/wizard-v18.css');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(css).not.toMatch(/font-size:\s*[\d.]+(px|rem)/);
    for (const [, selector] of css.matchAll(/([^{}]+)\{[^}]*text-transform/g))
      expect(selector).not.toMatch(/button|primary|back|close/);
    expect(dialogSource + partsSource).not.toMatch(/style=\{/);
    const tokens = readFileSync(resolve('apps/web/app/globals.css'), 'utf8');
    for (const token of [
      '--wizard-w-v18',
      '--wizard-h-v18',
      '--wizard-side-w-v18',
      '--radius-sheet-v18',
      '--stage-seg-h-v18',
      '--check-box-v18',
    ])
      expect(tokens).toContain(token + ':');
  });
});
