import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compareOffers } from '../../packages/domain/src/commercial-missions';
import { emblemFor, followAssignments, roadRecords, roomLinkFor } from '../../apps/web/lib/room';
import { factNameFor, quoteCardsFrom, reasonFor } from '../../apps/web/lib/quote-cards';
import { buildMoveModel } from '../../apps/web/lib/move-cards';

// The Room and the lenses (Lane 5 of the UX update). The comparison engine is untouched; these checks
// prove the cards only repeat what it says, the Room reads only a report that is really linked to the
// request, and every switch-off path is the page it was.
const read = (path: string) => readFileSync(resolve(path), 'utf8');

describe('the emblem', () => {
  it('is built from the words, the same every time, with one of four fixed tones', () => {
    expect(emblemFor('Automatic fabric cutting machine')).toEqual(
      emblemFor('Automatic fabric cutting machine'),
    );
    expect(emblemFor('Automatic fabric cutting machine').initials).toBe('AF');
    expect(emblemFor('Zippers').initials).toBe('ZI');
    expect(emblemFor('  ').initials).toBe('?');
    for (const name of ['a', 'Source LED lights', 'বাংলাদেশ থেকে চীন', '绿野机械有限公司', 'x y z'])
      expect([0, 1, 2, 3]).toContain(emblemFor(name).tone);
  });
  it('spreads different names across tones and handles other scripts', () => {
    const tones = new Set(
      ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'].map(
        (n) => emblemFor(n).tone,
      ),
    );
    expect(tones.size).toBeGreaterThan(1);
    expect(emblemFor('绿野 机械').initials).toBe('绿机');
  });
});

describe('which report belongs to a request', () => {
  const request = '11111111-1111-4111-8111-111111111111';
  const saved = '33333333-3333-4333-8333-333333333333';
  it('finds nothing when no assignment names this request', () => {
    expect(roomLinkFor(request, [])).toEqual({ reportAvailable: false, savedResourceId: null });
    expect(roomLinkFor(request, null)).toEqual({ reportAvailable: false, savedResourceId: null });
    expect(
      roomLinkFor(request, [
        { requestId: '22222222-2222-4222-8222-222222222222', available: true },
      ]),
    ).toEqual({ reportAvailable: false, savedResourceId: null });
  });
  it('ignores an assignment that is not available, and a saved id that is not an id', () => {
    expect(roomLinkFor(request, [{ requestId: request, available: false }])).toEqual({
      reportAvailable: false,
      savedResourceId: null,
    });
    expect(
      roomLinkFor(request, [{ requestId: request, available: true, savedResourceId: 'not-an-id' }]),
    ).toEqual({ reportAvailable: true, savedResourceId: null });
  });
  it('knows a delivered report, and its saved copy once there is one', () => {
    expect(
      roomLinkFor(request, [{ requestId: request, available: true, savedResourceId: null }]),
    ).toEqual({ reportAvailable: true, savedResourceId: null });
    expect(
      roomLinkFor(request, [{ requestId: request, available: true, savedResourceId: saved }]),
    ).toEqual({ reportAvailable: true, savedResourceId: saved });
  });
  it('lets the Road light Compare from a delivered report and never claims a decision', () => {
    expect(roadRecords({ reportAvailable: true, savedResourceId: null })).toEqual({
      compare: true,
      decide: false,
    });
    expect(roadRecords({ reportAvailable: false, savedResourceId: null })).toEqual({
      compare: false,
      decide: false,
    });
  });
});

describe('quote cards repeat the engine and add nothing', () => {
  const when = '2099-01-01T00:00:00.000Z';
  const full = {
    specification: 'Auto cutter 2.5 m bed',
    quantity: '2',
    unit: 'unit',
    unitPriceMinor: '1840000',
    totalPriceMinor: '3680000',
    leadTime: '45 days',
    validUntil: when,
    incoterm: 'FOB' as const,
    shipping: 'EXCLUDED' as const,
    paymentTerms: '30% deposit, 70% before shipping',
    toolingMinor: '0',
    setupMinor: '0',
    packagingMinor: '0',
  };
  const offer = (id: string, terms: Record<string, unknown>, extra = {}) => ({
    id,
    targetId: id === 'b' ? 't2' : 't1',
    currency: 'USD',
    terms,
    revision: 1,
    uncertainties: 'None stated',
    sourceKind: 'self_declaration',
    claimStatus: 'self_declared',
    superseded: false,
    assignmentCurrent: true,
    ...extra,
  });
  const shortlist = [
    {
      id: 't1',
      company: 'Lantern Cutting Works',
      country: 'China',
      fit: 'HIGH',
      rationale: '',
      uncertainty: '',
      gaps: '',
      verification: '',
    },
    {
      id: 't2',
      company: '绿野机械有限公司',
      country: 'China',
      fit: 'MEDIUM',
      rationale: '',
      uncertainty: '',
      gaps: '',
      verification: '',
    },
  ];
  const offers = [
    offer('a', full),
    offer('b', { ...full, leadTime: undefined, paymentTerms: undefined }),
  ] as never[];
  const verdicts = compareOffers(
    (offers as { id: string; currency: string; terms: never }[]).map((o) => ({
      id: o.id,
      currency: o.currency,
      terms: o.terms,
      requirementId: '1',
      uncertainties: '',
      evidenceCurrent: true,
    })),
  );

  it('says comparable only where the engine says so, and gives the engine reason otherwise', () => {
    const cards = quoteCardsFrom({ offers, verdicts, shortlist: shortlist as never });
    expect(verdicts.map((v) => v.status)).toEqual([
      'COMPARABLE ON SUPPLIED TERMS',
      'NOT COMPARABLE',
    ]);
    expect(cards.map((c) => c.comparable)).toEqual([true, false]);
    expect(cards[0].reason).toBeUndefined();
    expect(cards[1].reason).toBe('Missing: Lead time, Payment terms.');
  });

  it('keeps the original currency with its code, exact amounts, and shows a missing term as not stated', () => {
    const [first, second] = quoteCardsFrom({ offers, verdicts, shortlist: shortlist as never });
    const plain = (value: string | null) => value?.replace(/\u00a0/g, ' ');
    expect(plain(first.unitPrice)).toBe('USD 18,400.00');
    expect(plain(first.total)).toBe('USD 36,800.00');
    expect(first.currency).toBe('USD');
    const lead = second.terms.find((t) => t.label === 'Lead time');
    expect(lead?.value).toBeNull();
    expect(first.terms.find((t) => t.label === 'Lead time')?.value).toBe('45 days');
    expect(first.terms.find((t) => t.label === 'Quantity')?.value).toBe('2 unit');
  });

  it('marks a Chinese supplier name so it is read as Chinese, and keeps names as written', () => {
    const cards = quoteCardsFrom({ offers, verdicts, shortlist: shortlist as never });
    expect(cards[1]).toMatchObject({ supplier: '绿野机械有限公司', supplierLang: 'zh' });
    expect(cards[0]).toMatchObject({ supplier: 'Lantern Cutting Works', supplierLang: undefined });
  });

  it('never invents a verdict: no card is comparable when the engine says every offer is not', () => {
    const none = offers.map((o) => ({
      ...(o as object),
      terms: { unitPriceMinor: '100' },
    })) as never[];
    const v = compareOffers(
      (none as { id: string; currency: string; terms: never }[]).map((o) => ({
        id: o.id,
        currency: o.currency,
        terms: o.terms,
        requirementId: '1',
        uncertainties: '',
        evidenceCurrent: true,
      })),
    );
    expect(
      quoteCardsFrom({ offers: none, verdicts: v, shortlist: shortlist as never }).every(
        (c) => !c.comparable,
      ),
    ).toBe(true);
  });

  it('explains every reason in the engine terms', () => {
    expect(reasonFor({ status: 'NOT COMPARABLE', missing: [], expired: true })).toBe(
      'The offer has expired.',
    );
    expect(reasonFor({ status: 'NOT COMPARABLE', missing: [], inconsistentTotal: true })).toBe(
      'The total does not match unit price times quantity.',
    );
    expect(reasonFor({ status: 'NOT COMPARABLE', missing: [], evidenceCurrent: false })).toBe(
      'It does not match the current request.',
    );
    expect(reasonFor({ status: 'NOT COMPARABLE', missing: [] })).toBe(
      'Its terms differ from the other offers.',
    );
    expect(reasonFor({ status: 'COMPARABLE ON SUPPLIED TERMS', missing: [] })).toBe('');
  });

  it('shows a fact label only for the five names, and never a weaker word than the claim states', () => {
    expect(factNameFor('self_declared')).toBe('Self-declared');
    expect(factNameFor('Self-declared')).toBe('Self-declared');
    expect(factNameFor('VERIFIED')).toBe('Verified');
    expect(factNameFor('evidence available')).toBe('Evidence available');
    expect(factNameFor('something_new')).toBeNull();
    const cards = quoteCardsFrom({
      offers: [offer('a', full, { claimStatus: 'something_new' })] as never[],
      verdicts: verdicts.slice(0, 1),
      shortlist: shortlist as never,
    });
    expect(cards[0].trust).toBeNull();
    expect(cards[0].provenance).toBe('self_declaration · something_new');
  });
});

describe('Your Move opens the Room only when the Road is on', () => {
  const owner = { id: '11111111-1111-4111-8111-111111111111', name: 'A', role: 'owner' as const };
  const input = {
    workspaces: [owner],
    drafts: [],
    quotes: [],
    companyLinks: [],
    requests: [
      {
        id: 'r1',
        workspaceId: owner.id,
        createdAt: '2026-10-02T00:00:00Z',
        progress: { status: 'OUTREACH', receivedAt: '2026-10-02T09:00:00Z', replies: [] },
      },
    ],
  };
  it('links to the saved request page by default and to the Room with the switch', () => {
    expect(buildMoveModel(input).waiting[0].href).toBe('/account/requests/r1');
    expect(buildMoveModel(input, { rooms: true }).waiting[0].href).toBe('/account/rooms/r1');
    expect(buildMoveModel(input, { rooms: true }).latest?.href).toBe('/account/rooms/r1');
  });
});

describe('the switches and the pages', () => {
  it('the Room does not exist unless the Road switch is on, and checks the sign-in first', () => {
    const page = read('apps/web/app/account/rooms/[requestId]/page.tsx');
    expect(page).toContain("uxSwitchOn('CORRIDRA_UX_ROAD')");
    expect(page).toMatch(/notFound\(\)/);
    expect(page).toContain('customerPageSession');
    expect(page).toContain("lenses={uxSwitchOn('CORRIDRA_UX_LENSES')}");
  });
  it('the saved request page only gains a link behind the Road switch, and (account v18) a redirect to Details behind both switches', () => {
    const page = read('apps/web/app/account/requests/[requestId]/page.tsx');
    expect(page).toContain("uxSwitchOn('CORRIDRA_UX_ROAD')");
    // The import, the Room link, and the redirect that retires the page into the Room's Details on customer account v18.
    expect((page.match(/uxSwitchOn/g) ?? []).length).toBe(4);
    expect(page).toContain("redirect(roomTabHref(parsed.data, 'details'))");
  });
  it('the saved mission page passes the lens switch and the report defaults to the whole page', () => {
    expect(read('apps/web/app/account/missions/[resourceId]/page.tsx')).toContain(
      "lenses={uxSwitchOn('CORRIDRA_UX_LENSES')}",
    );
    const report = read('apps/web/app/account/missions/saved-commercial-report.tsx');
    expect(report).toContain("section = 'all'");
    expect(report).toContain('lenses = false');
  });
  it('the experience view keeps the matrix as it was when the lenses are off', () => {
    const view = read('apps/web/app/mission-experience-view.tsx');
    expect(view).toContain('lenses = false');
    expect(view).toMatch(
      /\) : \(\s*<ComparisonMatrix\s+offers=\{e\.quotations\.filter\(inLens\)\}\s+shortlist=\{e\.shortlist\}\s+language=\{language\}\s+machinery=\{machinery\}\s+\/>/,
    );
  });
  it('the comparison matrix file is not touched', () => {
    expect(read('apps/web/components/comparison-matrix.tsx')).not.toContain('QuoteCard');
  });
});

describe('following every page of assignments', () => {
  const request = '11111111-1111-4111-8111-111111111111';
  const other = '22222222-2222-4222-8222-222222222222';
  const saved = '33333333-3333-4333-8333-333333333333';
  /** Pages of 25 assignments, ordered by id and not by request: the request's report can be anywhere. */
  const pages = (count: number, at: number | null) => {
    const calls: (string | undefined)[] = [];
    const page = async (after?: string) => {
      calls.push(after);
      const n = after ? Number(after) : 0;
      return {
        assignments:
          at === n
            ? [{ requestId: request, available: true, savedResourceId: saved }]
            : Array.from({ length: 25 }, () => ({ requestId: other, available: true })),
        nextAfter: n + 1 < count ? String(n + 1) : null,
      };
    };
    return { page, calls };
  };
  it('finds a report on a late page, past the first hundred assignments', async () => {
    const { page, calls } = pages(12, 9);
    expect(await followAssignments(request, page)).toEqual({
      reportAvailable: true,
      savedResourceId: saved,
    });
    expect(calls).toHaveLength(10);
  });
  it('declares a report absent only after the last page', async () => {
    const { page, calls } = pages(12, null);
    expect(await followAssignments(request, page)).toEqual({
      reportAvailable: false,
      savedResourceId: null,
    });
    expect(calls).toHaveLength(12);
  });
  it('stops at the bound for a provider that never ends', async () => {
    const { page, calls } = pages(1000, null);
    await followAssignments(request, page, 5);
    expect(calls).toHaveLength(5);
  });
  it('an unavailable assignment on an early page does not stop the search', async () => {
    let n = 0;
    const link = await followAssignments(request, async () => {
      n += 1;
      return n === 1
        ? { assignments: [{ requestId: request, available: false }], nextAfter: 'next' }
        : { assignments: [{ requestId: request, available: true }], nextAfter: null };
    });
    expect(link.reportAvailable).toBe(true);
  });
});

// UI/UX.v4 row "Compare" (20 Nov 2026): the comparison's one action is the existing service request link, relabelled,
// with the same address and the same switch; no new way to send anything.
describe('the comparison action in the Room', () => {
  const view = read('apps/web/app/account/rooms/[requestId]/room-view.tsx');
  const notice = view.slice(
    view.indexOf('<SourceLedger'),
    view.indexOf("{lenses && lens === 'evidence'"),
  );
  it('says Ask About Missing Terms, goes to the existing service request address, and is cobalt', () => {
    expect(notice).toContain("say('compare.ask')");
    expect(notice).toContain('href={helpHref}');
    expect(notice).toContain('className="button button-primary compare-grid-action"');
    expect(view).toContain(
      'const helpHref = `/account/service-requests/new?kind=request&ref=${encodeURIComponent(requestId)}`;',
    );
    expect(notice).not.toContain('Ask a Question');
  });
  it('is drawn only while the service request switch is on, which is off by default', () => {
    expect(notice).toMatch(/action=\{\s*serviceRequestsEnabled\s*\?/);
    expect(notice).toMatch(/:\s*null\s*\}/);
    expect(view).toContain('serviceRequestsEnabled = false,');
    // The notice now sits under the table, inside the comparison, not above it.
    expect(view.indexOf('<SourceLedger')).toBeLessThan(view.indexOf('<MissingTermNotice'));
  });
  it('the other Ask a Question links in the Room keep their words', () => {
    expect((view.match(/Ask a Question/g) ?? []).length).toBeGreaterThan(0);
  });
  it('says the person asks the Corridra team, who can then ask the supplier, naming one supplier or saying those suppliers', async () => {
    const { MissingTermNotice } = await import(
      /* @vite-ignore */ `../../apps/web/${'components/missing-term-notice'}`
    );
    const web = createRequire(resolve('apps/web/package.json'));
    const ce = web('react').createElement as (t: unknown, p?: unknown) => unknown;
    const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (
      e: unknown,
    ) => string;
    const { missingTermNotice } = await import('../../apps/web/lib/room');
    const terms = {
      specification: 'Auto cutter',
      quantity: '2',
      unit: 'unit',
      unitPriceMinor: '1840000',
      totalPriceMinor: '3680000',
      leadTime: '45 days',
      validUntil: '2099-01-01T00:00:00Z',
      incoterm: 'FOB',
      shipping: 'EXCLUDED',
      paymentTerms: '30% deposit',
      toolingMinor: '0',
      setupMinor: '0',
      packagingMinor: '0',
    };
    const quote = (id: string, targetId: string, over: Record<string, unknown> = {}) => ({
      id,
      targetId,
      currency: 'USD',
      terms: { ...terms, ...over },
      revision: 1,
      uncertainties: 'None',
      sourceKind: 'self_declaration',
      claimStatus: 'self_declared',
      superseded: false,
      assignmentCurrent: true,
    });
    const target = (id: string, company: string) => ({
      id,
      company,
      country: 'China',
      fit: 'HIGH',
      rationale: '',
      uncertainty: '',
      gaps: '',
      verification: '',
    });
    const experience = (quotations: unknown[]) =>
      ({
        schemaVersion: 1,
        requirements: {
          version: 1,
          fields: { objective: 'Source', role: 'BUYER', product: 'Cutter' },
          sourceKind: 'customer',
          claimStatus: 'self_declared',
          current: true,
        },
        shortlist: [
          target('t1', 'Supplier A'),
          target('t2', 'Supplier B'),
          target('t3', 'Supplier C'),
        ],
        quotations,
        agenda: [],
        documentAccess: 'None',
      }) as never;
    const one = experience([quote('a', 't1'), quote('b', 't2', { leadTime: undefined })]);
    expect(missingTermNotice(one)!.missingFrom).toEqual([{ supplier: 'Supplier B' }]);
    const html = renderToStaticMarkup(
      ce(MissingTermNotice, {
        experience: one,
        action: (v: { missingFrom: { supplier: string }[] }) => v.missingFrom[0]!.supplier,
      }),
    );
    expect(html).toContain('<div class="missing-term-notice-action">Supplier B</div>');
    const two = experience([
      quote('a', 't1'),
      quote('b', 't2', { leadTime: undefined }),
      quote('c', 't3', { paymentTerms: undefined }),
    ]);
    expect(missingTermNotice(two)!.missingFrom.map((m) => m.supplier)).toEqual([
      'Supplier B',
      'Supplier C',
    ]);
    // Two suppliers not on the shortlist are still two, never collapsed into one "One supplier".
    const unnamed = experience([
      quote('a', 't1'),
      quote('b', 'gone-1', { leadTime: undefined }),
      quote('c', 'gone-2', { paymentTerms: undefined }),
    ]);
    expect(missingTermNotice(unnamed)!.missingFrom).toEqual([
      { supplier: 'One supplier' },
      { supplier: 'One supplier' },
    ]);
    // The single supplier is wrapped in its own direction and language in the sentence.
    expect(notice).toContain("fillNodes(say('compare.askOne')");
    expect(notice).toMatch(/<span\s+dir="auto"\s+lang=\{view\.missingFrom\[0\]!\.lang\}/);
    expect(notice).toContain('view.missingFrom.length === 1');
    expect(notice).toContain("say('compare.askOne')");
    expect(notice).toContain("say('compare.askMany')");
  });
});
