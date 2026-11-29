import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

// Option D Lane 2: one real component mounted on its own with the real stylesheets, served on a local port.
// The mission room and the Missions list are client components that read through /api; the test answers every
// read with page.route, so no database and no sign-in are needed. `team` is the team shell switch for the
// component (OperatorFlags teamDeskV41), on as in production.
export const tenant = '00000000-0000-4000-8000-0000000000a1';
export const missionId = '00000000-0000-4000-8000-0000000000b1';

const faces = [
  ['--font-newsreader', 'newsreader-latin-variable.woff2', '200 800'],
  ['--font-geist', 'geist-latin-variable.woff2', '100 900'],
  ['--font-geist-mono', 'geist-mono-latin-variable.woff2', '100 900'],
] as const;
const fontCss = faces
  .map(
    ([variable, file, weight]) =>
      `@font-face{font-family:'${file}';src:url(/fonts/${file}) format('woff2');font-weight:${weight};font-display:block}\n:root{${variable}:'${file}'}`,
  )
  .join('\n');

export async function startLane2Fixture(kind: 'room' | 'missions') {
  const source = (path: string) => JSON.stringify(resolve(path));
  const css = readFileSync(resolve('apps/web/app/globals.css'), 'utf8');
  const mount =
    kind === 'room'
      ? `import{MissionPage}from ${source('apps/web/app/operator/[section]/[missionId]/mission-page.tsx')};
         import ${source('apps/web/app/operator/[section]/[missionId]/mission-page.css')};
         const body = <MissionPage tenant="${tenant}" workspaceName="Synthetic request operations" missionId="${missionId}" moveRecords={false} sectionAddresses={false}/>;`
      : `import{Missions}from ${source('apps/web/app/operator/missions.tsx')};
         const body = <Missions tenant="${tenant}"/>;`;
  const result = await build({
    stdin: {
      contents: `import{createRoot}from'react-dom/client';
      import{LanguageProvider}from ${source('apps/web/components/language-provider.tsx')};
      import{WorkspaceShell}from ${source('apps/web/components/workspace-shell.tsx')};
      import{OperatorFlags}from ${source('apps/web/app/operator/operator-flags.tsx')};
      import ${source('apps/web/app/operator/operator-overview.css')};
      ${mount}
      createRoot(document.getElementById('fixture')).render(
        <LanguageProvider offered={[{code:'en',draft:false}]}>
          <div className="site-shell">
            <WorkspaceShell eyebrow="OPERATOR WORKSPACE" title="Missions" className="ux-operator-home">
              <OperatorFlags replyReview={false} teamDeskV41={true} sectionAddresses={false}>{body}</OperatorFlags>
            </WorkspaceShell>
          </div>
        </LanguageProvider>);`,
      loader: 'tsx',
      resolveDir: resolve('apps/web'),
    },
    nodePaths: [resolve('apps/web/node_modules')],
    bundle: true,
    external: ['/flags/*'],
    write: false,
    outdir: 'out',
    loader: { '.css': 'css', '.woff2': 'empty' },
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    plugins: [
      {
        name: 'next-fixture',
        setup(b) {
          b.onResolve({ filter: /^next\/(link|navigation)$/ }, (args) => ({
            path: args.path,
            namespace: 'fixture',
          }));
          b.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({
            loader: 'tsx',
            resolveDir: resolve('apps/web'),
            contents:
              args.path === 'next/link'
                ? 'export default function Link({prefetch,...props}){return <a {...props}/>}'
                : 'const router={replace:()=>{},push:()=>{},refresh:()=>{}};export function useRouter(){return router}export function usePathname(){return "/operator"}export function useSearchParams(){return new URLSearchParams(location.search)}',
          }));
        },
      },
    ],
  });
  const bundle = result.outputFiles.find((file) => file.path.endsWith('.js'))!.text;
  const componentCss = result.outputFiles.find((file) => file.path.endsWith('.css'))?.text ?? '';
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://fixture.invalid').pathname;
    if (path.startsWith('/flags/')) {
      res.setHeader('content-type', 'image/svg+xml');
      res.end(readFileSync(resolve('apps/web/public/flags', basename(path))));
    } else if (path.startsWith('/fonts/')) {
      res.setHeader('content-type', 'font/woff2');
      res.end(readFileSync(resolve('apps/web/app/fonts', basename(path))));
    } else if (path === '/fixture.js') {
      res.setHeader('content-type', 'text/javascript');
      res.end(bundle);
    } else if (path === '/app.css') {
      res.setHeader('content-type', 'text/css');
      res.end(`${fontCss}\n${css}\n${componentCss}`);
    } else {
      res.setHeader('content-type', 'text/html');
      res.end(
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lane 2</title><link rel="stylesheet" href="/app.css"></head><body><div id="fixture"></div><script type="module" src="/fixture.js"></script></body></html>',
      );
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Fixture address missing');
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}
