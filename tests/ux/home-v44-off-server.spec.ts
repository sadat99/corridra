import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Kill-switch parity for the footer (owner, 28 Nov 2026: new designs ship live and keep an off switch). The shared UX
// server runs with the home v4.4 footer live, so tests/ux/home-v42-off.spec.ts compares only <main>. This spec builds the
// app with CORRIDRA_UX_HOME_V44 exactly "false" and nothing else set (`.next/home-v44-off`, through
// CORRIDRA_NEXT_DIST_DIR), the way tests/ux/home-v42-server.spec.ts builds its own, and compares <main> AND <footer> byte
// for byte with the copy captured from main a054c51c, so the switch off gives back the earlier footer exactly.
const web = resolve('apps/web');
const distDir = '.next/home-v44-off';
const port = 3194;
const origin = `http://127.0.0.1:${port}`;
const fixture = resolve('tests/ux/fixtures/home-off-a054c51c.html');
let server: ChildProcess | undefined;

async function run(args: string[], env: NodeJS.ProcessEnv) {
  const child = spawn('pnpm', ['exec', 'next', ...args], { cwd: web, env, stdio: 'inherit' });
  const [code] = (await once(child, 'exit')) as [number | null];
  if (code !== 0) throw new Error(`next ${args.join(' ')} exited ${code}`);
}

test.beforeAll(async () => {
  test.setTimeout(900_000);
  const env = {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: '1',
    CORRIDRA_UX_HOME_V44: 'false',
    CORRIDRA_NEXT_DIST_DIR: distDir,
  };
  delete env.CORRIDRA_UX_HOME_V42;
  delete env.CORRIDRA_UX_HOME_V43;
  // `next build` adds its output's type folder to the app's tsconfig.json; that file is tracked, so it is put back.
  const tsconfig = resolve(web, 'tsconfig.json');
  const kept = readFileSync(tsconfig, 'utf8');
  try {
    await run(['build'], env);
  } finally {
    writeFileSync(tsconfig, kept);
  }
  server = spawn(
    'pnpm',
    ['exec', 'next', 'start', '--hostname', '127.0.0.1', '--port', `${port}`],
    { cwd: web, env, stdio: 'ignore' },
  );
  const deadline = Date.now() + 60_000;
  for (;;) {
    try {
      if ((await fetch(origin + '/')).ok) break;
    } catch {
      // not listening yet
    }
    if (Date.now() > deadline) throw new Error('the switch-off server did not start');
    await new Promise((done) => setTimeout(done, 500));
  }
});
test.afterAll(() => {
  server?.kill();
});

function normalise(html: string): string {
  const part = (tag: string) => {
    const start = html.indexOf(`<${tag}`);
    const end = html.indexOf(`</${tag}>`, start);
    if (start < 0 || end < 0) throw new Error(`no <${tag}> in the home page`);
    return html.slice(start, end + tag.length + 3);
  };
  return [part('main'), part('footer')]
    .join('\n')
    .replace(/\/_next\/static\/[^"')\s]+/g, '/_next/static/HASH')
    .replace(/\?dpl=[^"'&\s]+/g, '');
}

test('with CORRIDRA_UX_HOME_V44 off the home page main and footer are exactly those of main a054c51c, with the pc-10 actions', async ({
  request,
}) => {
  const html = await (await request.get(origin + '/')).text();
  expect(html).not.toContain('data-footer="v44"');
  const now = normalise(html);
  // The one change made on purpose since that capture (audit row public-customer-10): the section actions are quiet
  // text links. Each edit must apply exactly once, so any other difference, footer included, still fails.
  let expected = readFileSync(fixture, 'utf8');
  for (const [before, after] of [
    [
      '<a class="primary-link" id="brief-start" href="/plan">',
      '<a data-start-action="true" class="ac1-quiet" id="brief-start" href="/plan">',
    ],
    [
      '<a class="primary-link" id="final-start" href="/plan">',
      '<a data-start-action="true" class="ac1-quiet tr-light-link" id="final-start" href="/plan">',
    ],
  ] as const) {
    expect(expected.split(before)).toHaveLength(2);
    expected = expected.replace(before, after);
  }
  expect(now + '\n').toBe(expected);
});
