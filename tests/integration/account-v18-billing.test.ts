import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';

// Customer account v18 Plan and Invoices (gap spec 13; canvas artboard 10; owner, 29 Nov 2026): the canvas title, a helper
// that names the business when it is known, the tabs Invoices then Plan and Quotes (Your plan, Included and Plans as
// sections, Plans folded), and an invoice table above the documents with each invoice's number, what it is for, its exact
// amount in its own currency, its status in the record's words and a way to open it. No Download PDF, no declare-payment
// action and no Billing Details tab are drawn (they need server work), and no figure is converted or summed across
// currencies. With CORRIDRA_UX_ACCOUNT_V18 at "false" the page keeps its title, its tabs and its documents.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;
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
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
  notFound: () => {
    throw new Error('notFound');
  },
  redirect: () => {
    throw new Error('redirect');
  },
}));
const workspaceId = '22222222-2222-4222-8222-222222222222';
vi.mock('../../apps/web/lib/foundations', () => ({
  foundations: () => ({
    ready: Promise.resolve(),
    customerWorkspaces: {
      list: async () => [
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: 'Acme Textiles',
          role: 'owner',
          synthetic: false,
          organisationId: null,
          archived: false,
        },
      ],
    },
  }),
}));
vi.mock('../../apps/web/app/account/billing/session', () => ({
  billingSession: async () => ({ subject: 'user-1', issuer: 'https://auth.example' }),
  billingNotice: () => null,
}));
vi.mock('../../apps/web/components/workspace-chooser', () => ({
  WorkspaceChooser: () => createElement('p', null, 'chooser'),
}));
vi.mock('../../apps/web/components/customer-shell', () => ({
  CustomerShell: ({
    children,
    title,
    frame,
  }: {
    children: unknown;
    title: string;
    frame?: { helper?: unknown };
  }) =>
    createElement(
      'main',
      { 'data-title': title },
      createElement('h1', null, title),
      frame?.helper ? createElement('p', { 'data-helper': '' }, frame.helper as never) : null,
      children as never,
    ),
}));
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

const invoice = (over: Record<string, unknown> = {}) => ({
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  number: 'INV-1',
  planTitle: 'Growth plan',
  currency: 'BDT',
  totalMinor: '4500000',
  status: 'unpaid',
  overdue: false,
  ...over,
});

describe('the invoice table', () => {
  it('shows each invoice with its number, what it is for, its own currency, its status and a way to open it', async () => {
    const { InvoiceSummary } = await load('app/account/billing/invoice-summary-v18.tsx');
    const html = render(
      createElement(InvoiceSummary, {
        kind: 'real',
        invoices: [
          invoice(),
          invoice({
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            number: 'INV-2',
            planTitle: 'Starter plan',
            currency: 'USD',
            totalMinor: '12000',
            status: 'paid',
          }),
        ],
      }),
    );
    expect(html).toContain('INV-1');
    expect(html).toContain('Growth plan');
    expect(html).toContain('Starter plan');
    expect(html).toMatch(/>Unpaid</);
    expect(html).toMatch(/>Paid</);
    expect(html).toContain('href="#real-invoice-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"');
    expect(html).toContain('href="#real-invoice-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"');
    expect(html).toContain('Open Invoice<span class="sr-only"> INV-2</span>');
  });

  it('keeps every amount in its own currency and adds nothing together', async () => {
    const { InvoiceSummary } = await load('app/account/billing/invoice-summary-v18.tsx');
    const { money } = await load('app/account/billing/billing-client.ts');
    const html = render(
      createElement(InvoiceSummary, {
        kind: 'real',
        invoices: [
          invoice(),
          invoice({ id: 'b', number: 'INV-2', currency: 'USD', totalMinor: '12000' }),
        ],
      }),
    );
    expect(html).toContain(money('4500000', 'BDT'));
    expect(html).toContain(money('12000', 'USD'));
    expectNoForbidden(html, notAdded, { html: true, ignoreCase: true });
    expect((html.match(/<td data-label="Amount"/g) ?? []).length).toBe(2);
  });

  it('says Overdue as its own word, and Not stated when the record names nothing it is for', async () => {
    const { InvoiceSummary } = await load('app/account/billing/invoice-summary-v18.tsx');
    const html = render(
      createElement(InvoiceSummary, {
        kind: 'sample',
        invoices: [invoice({ overdue: true, planTitle: '' })],
      }),
    );
    expect(html).toContain('>Overdue<');
    expect(html).toContain('Not stated');
    expect(html).toContain('href="#invoice-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"');
    expect(html).toContain('Sample invoices, each in its own currency');
  });

  it('draws no Download PDF and no payment declaration, and keeps Print or Save As PDF where it was', () => {
    for (const path of [
      'app/account/billing/invoice-summary-v18.tsx',
      'app/account/billing/billing-overview.tsx',
    ])
      expectNoForbidden(source(path), notDrawn, {}, path);
    expect(source('app/account/billing/real-invoices-section.tsx')).toContain(
      'Print or Save As PDF',
    );
  });

  it('is drawn only on v18, above the documents, and the sample documents get their id only then', () => {
    const real = source('app/account/billing/real-invoices-section.tsx');
    expect(real).toContain('{v18 && <InvoiceSummary invoices={data.invoices} kind="real" />}');
    const sample = source('app/account/billing/invoices-section.tsx');
    expect(sample).toContain('{v18 && <InvoiceSummary invoices={data.invoices} kind="sample" />}');
    expect(sample).toContain("id={v18 ? invoiceDocumentId('sample', i.id) : undefined}");
  });
});

describe('the tabs', () => {
  const tab = (id: string, label: string) => ({
    id,
    label,
    panel: createElement('p', null, label),
  });
  const legacy = () => [
    tab('plan', 'Your plan'),
    tab('includes', 'Included'),
    tab('plans', 'Plans'),
    tab('invoices', 'Invoices'),
    tab('payments', 'Payments'),
  ];

  it('puts Invoices first, then Plan and Quotes with the three sections, then the rest', async () => {
    const { arrangeTabs } = await load('app/account/billing/billing-overview.tsx');
    const tabs = arrangeTabs(true, legacy());
    expect(tabs.map((t: { id: string }) => t.id)).toEqual(['invoices', 'plan', 'payments']);
    const combined = tabs[1];
    expect(combined.label).toBe('Plan and Quotes');
    // The earlier addresses still land on it.
    expect(combined.aliases).toEqual(['includes', 'plans']);
    const html = render(combined.panel);
    expect(html.indexOf('Your plan')).toBeLessThan(html.indexOf('Included'));
    expect(html).toMatch(
      /<details class="account-fold"><summary lang="en">See the plans on offer<\/summary><p>Plans<\/p>/,
    );
  });

  it('starts with Plan and Quotes when no invoices exist, and draws no Billing Details tab', async () => {
    const { arrangeTabs } = await load('app/account/billing/billing-overview.tsx');
    const tabs = arrangeTabs(
      true,
      legacy().filter((t) => t.id !== 'invoices' && t.id !== 'payments'),
    );
    expect(tabs.map((t: { id: string }) => t.id)).toEqual(['plan']);
    expect(JSON.stringify(tabs.map((t: { label: string }) => t.label))).not.toContain('Billing');
  });

  it('off, the tabs are exactly the ones given, in their order', async () => {
    const { arrangeTabs } = await load('app/account/billing/billing-overview.tsx');
    const tabs = legacy();
    expect(arrangeTabs(false, tabs)).toBe(tabs);
  });

  it('sample plans keep the word sample', () => {
    const overview = source('app/account/billing/billing-overview.tsx');
    expect(overview).toContain('Plans here are samples.');
  });
});

// The words these pages must not show. Checked on what is read, with generated ids (an invoice id such as
// "5fee39aa-...") taken out first, so a random id can never fail a case and a leaked word still does.
const notAdded = ['Total', 'Sum', 'Converted'];
const notDrawn = ['Download PDF', 'Declare Payment', 'Payment declared'];

describe('the forbidden-word checks of this file', () => {
  it('catches a leaked word (mutant) and ignores a generated id', () => {
    const leak = '<td data-label="Amount">Total owed</td><button>Download PDF</button>';
    expect(findForbidden(leak, notAdded, { html: true, ignoreCase: true })).not.toEqual([]);
    expect(findForbidden(leak, notDrawn)).not.toEqual([]);
    const id = '<a href="#invoice-5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37">INV-1</a>';
    expect(findForbidden(id, [...notAdded, 'fee'], { html: true, ignoreCase: true })).toEqual([]);
    expect(findForbidden('5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37', ['fee'])).toEqual([]);
  });
});

describe('the pages', () => {
  const restore = () => {
    delete process.env.CORRIDRA_UX_ACCOUNT_V18;
  };

  it('Plan and Invoices names the business in the helper line and has the canvas title', async () => {
    restore();
    const { default: page } = await load('app/account/billing/[workspaceId]/page.tsx');
    const html = render(await page({ params: Promise.resolve({ workspaceId }) }));
    expect(html).toContain('data-title="Plan, invoices and billing."');
    expect(html).toContain('<p data-helper="">Acme Textiles · invoices for owners and admins.</p>');
    expect(html).not.toMatch(/[–—]/);
  });

  it('the chooser has the same title and a helper without a business name', async () => {
    restore();
    const { default: page } = await load('app/account/billing/page.tsx');
    const html = render(page());
    expect(html).toContain('data-title="Plan, invoices and billing."');
    expect(html).toContain('<p data-helper="">Invoices for owners and admins.</p>');
  });

  it('with the switch "false" both pages keep the earlier title and have no helper line', async () => {
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    try {
      const { default: detail } = await load('app/account/billing/[workspaceId]/page.tsx');
      const off = render(await detail({ params: Promise.resolve({ workspaceId }) }));
      expect(off).toContain('data-title="Plan and billing"');
      expect(off).not.toContain('data-helper');
      const { default: chooser } = await load('app/account/billing/page.tsx');
      const offChooser = render(chooser());
      expect(offChooser).toContain('data-title="Plan and billing"');
      expect(offChooser).not.toContain('data-helper');
    } finally {
      restore();
    }
  });

  it('the helper line says only who the page is for when the business name could not be read', async () => {
    const { billingHelper } = await load('app/account/frame-copy.ts');
    expect(billingHelper(null)).toBe('Invoices for owners and admins.');
    expect(billingHelper('Acme Textiles')).toBe('Acme Textiles · invoices for owners and admins.');
    // The plan is readable by members, so the line must not limit the whole page to owners and admins (mutant).
    expect(findForbidden(billingHelper('Acme Textiles'), [/· owners and admins/i], {})).toEqual([]);
    expect(
      findForbidden('Acme Textiles · owners and admins.', [/· owners and admins/i], {}),
    ).toHaveLength(1);
  });
});

describe('writing', () => {
  it('has no em or en dash in the new files', () => {
    for (const path of [
      'app/account/billing/invoice-summary-v18.tsx',
      'app/account/billing/business-name.ts',
      'app/account/billing/billing-v18.css',
    ])
      expect(source(path), path).not.toMatch(/[–—]/);
  });
});
