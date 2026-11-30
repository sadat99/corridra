import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Customer account v18 Companies: the real list and the real company page, with their real stylesheets, on one small
// bundled page in the customer frame (WorkspaceShell with the page's own quiet title). Every read they make is answered by the
// test. `?view=list` draws the list; `?view=detail&id=<64 hex>` draws the company page. Component protocol fixture,
// not database acceptance. Shared by v18-company-detail.spec.ts and v18-company-widths.spec.ts.
export const fixturePath = '/__v18-company-fixture';
export const issuer = 'https://ep-ui-fixture.neonauth.c-5.eu-central-1.aws.neon.tech/corridra/auth';

export async function companyFixtureHtml(): Promise<string> {
  const bundle = await build({
    stdin: {
      contents: `import { createRoot } from 'react-dom/client';
        import { WorkspaceShell } from ${JSON.stringify(resolve('apps/web/components/workspace-shell.tsx'))};
        import { CompanyPortfolio } from ${JSON.stringify(resolve('apps/web/app/account/companies/company-portfolio.tsx'))};
        import { CompanyDetail } from ${JSON.stringify(resolve('apps/web/app/account/companies/company-detail.tsx'))};
        const q = new URLSearchParams(location.search);
        const detail = q.get('view') === 'detail';
        createRoot(document.getElementById('app')).render(
          detail
            ? <WorkspaceShell title={null} quietTitle customer>
                <CompanyDetail id={q.get('id')} subject="synthetic-alice" issuer=${JSON.stringify(issuer)} serviceRequestsEnabled={q.get('help') !== '0'} />
              </WorkspaceShell>
            : <WorkspaceShell title="Companies." customer>
                <CompanyPortfolio subject="synthetic-alice" issuer=${JSON.stringify(issuer)} serviceRequestsEnabled v18 />
              </WorkspaceShell>);`,
      loader: 'tsx',
      resolveDir: resolve('apps/web'),
    },
    nodePaths: [resolve('apps/web/node_modules')],
    bundle: true,
    external: ['/flags/*'],
    outdir: 'out',
    loader: { '.css': 'css' },
    write: false,
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
  });
  const js = bundle.outputFiles.find((file) => file.path.endsWith('.js'))!.text;
  const bundled = bundle.outputFiles.find((file) => file.path.endsWith('.css'))?.text ?? '';
  const css = [
    readFileSync(resolve('apps/web/app/globals.css'), 'utf8'),
    readFileSync(resolve('apps/web/components/ux/shells.css'), 'utf8'),
    bundled,
  ].join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Company fixture</title><style>${css}</style></head><body><div id="app"></div><script type="module">${js.replace(/<\/script/g, '<\\/script')}</script></body></html>`;
}

const uuid = (kind: number, n: number) =>
  `00000000-0000-4000-8000-${String(kind).padStart(4, '0')}${String(n).padStart(8, '0')}`;

/** The id of the nth sample company: 64 hex characters. */
export const companyId = (n: number) => n.toString(16).padStart(2, '0').repeat(32);

export function context(
  n: number,
  over: Record<string, string> = {},
  expiresInMs = 3_600_000,
): Record<string, string> {
  return {
    resourceId: uuid(1, n),
    targetId: uuid(2, n),
    missionTitle: `Sample mission ${n}`,
    objective: 'Source suppliers',
    company: `Sample Company ${n}`,
    country: 'China',
    fit: 'STRONG',
    rationale: 'Makes the product asked for',
    uncertainty: 'Capacity not confirmed',
    gaps: 'No audit seen',
    verification: 'Self-declared',
    expiresAt: new Date(Date.now() + expiresInMs).toISOString(),
    ...over,
  };
}

export const company = (n: number, contexts: Record<string, string>[] = [context(n)]) => ({
  id: companyId(n),
  contexts,
});

/** One page of the read, as the route sends it: it expires with its earliest context (a later page expiry is refused). */
export function companyPage(
  companies: { contexts: Record<string, string>[] }[],
  nextAfter: string | null,
  expiresInMs?: number,
) {
  const earliest = Math.min(
    ...companies.flatMap((c) => c.contexts.map((x) => Date.parse(x.expiresAt!))),
  );
  return {
    synthetic: true,
    companies,
    nextAfter,
    scopesRead: Math.max(1, companies.length),
    unavailableScopes: 0,
    expiresAt: companies.length
      ? new Date(
          expiresInMs === undefined ? earliest : Math.min(earliest, Date.now() + expiresInMs),
        ).toISOString()
      : null,
  };
}

/** The cursor that asks for page n (a UUID, as the read gives). */
export const cursor = (n: number) => uuid(9, n);
