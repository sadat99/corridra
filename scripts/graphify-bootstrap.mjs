// SessionStart hook (see .claude/settings.json). Gives every Claude Code session in this
// repository the code-structure graph without any per-person setup:
//   1. installs the pinned `graphify` tool once per machine when it is missing (uv, else pipx);
//   2. builds or refreshes graphify-out/ in the background (code only, no LLM, no API key);
//   3. prints the short usage note that the session reads as context.
// It never blocks a session and never fails one: every path exits 0. Opt out with
// CORRIDRA_GRAPHIFY=off. The graph is a navigation aid for code structure only. It does not
// replace the ledger, ADRs, the V3 contract or any release gate.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PIN = 'graphifyy[sql]==0.9.130';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const graph = join(root, 'graphify-out', 'graph.json');
const logFile = join(root, 'work', 'graphify.log');
const lockFile = join(root, 'work', 'graphify.lock');
const STALE_LOCK_MS = 15 * 60 * 1000;

const say = (text) => process.stdout.write(`${text}\n`);
const run = (cmd, args, options = {}) =>
  spawnSync(cmd, args, { cwd: root, encoding: 'utf8', timeout: 180_000, ...options });
const has = (cmd) => !run(cmd, ['--version'], { timeout: 15_000 }).error;

function ensureTool() {
  if (has('graphify')) return true;
  if (has('uv')) run('uv', ['tool', 'install', PIN]);
  else if (has('pipx')) run('pipx', ['install', PIN]);
  if (has('graphify')) return true;
  // uv and pipx put tools in ~/.local/bin, which a fresh shell may not have on PATH yet.
  const home = process.env.HOME || process.env.USERPROFILE || '';
  process.env.PATH = `${join(home, '.local', 'bin')}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH}`;
  return has('graphify');
}

function lockHeld() {
  try {
    if (Date.now() - statSync(lockFile).mtimeMs < STALE_LOCK_MS) return true;
    unlinkSync(lockFile);
  } catch {
    // no lock file
  }
  return false;
}

function buildInBackground() {
  mkdirSync(dirname(logFile), { recursive: true });
  writeFileSync(lockFile, String(process.pid));
  const out = openSync(logFile, 'w');
  const args = existsSync(graph) ? ['update', '.'] : ['extract', '.', '--code-only'];
  // A detached Node child (no shell, so no quoting differences on Windows) runs the build
  // and releases the lock when it ends, successful or not.
  const runner =
    "const {spawnSync}=require('node:child_process');const fs=require('node:fs');" +
    "try{spawnSync('graphify',JSON.parse(process.argv[1]),{stdio:'inherit',shell:process.platform==='win32'})}" +
    'finally{try{fs.unlinkSync(process.argv[2])}catch{}}';
  const child = spawn(process.execPath, ['-e', runner, JSON.stringify(args), lockFile], {
    cwd: root,
    detached: true,
    stdio: ['ignore', out, out],
    windowsHide: true,
  });
  child.unref();
}

function main() {
  if (process.env.CORRIDRA_GRAPHIFY === 'off') return;
  if (!ensureTool()) {
    say(
      'graphify is not installed and could not be installed automatically. Optional: install uv ' +
        '(https://docs.astral.sh/uv/) and start a new session. Use rg for code search until then.',
    );
    return;
  }
  const fresh = existsSync(graph);
  if (!lockHeld()) buildInBackground();
  say(
    [
      'Code graph (graphify): a local map of Corridra code structure, built from the AST with no LLM.',
      fresh
        ? 'It is refreshing in the background; the existing graph is usable now.'
        : 'The first build is running in the background (about a minute, log in work/graphify.log); until graphify-out/graph.json exists, use rg.',
      'For "where is X defined / who calls X / what imports this file / which tests cover X / what breaks if X changes", try the graph first, then read only the files it names:',
      '  graphify def NAME | callers NAME | callees NAME | importers FILE | tests NAME | outline FILE | affected NAME | chain A B | query "question" --budget 1500',
      'Run it from the repository root. After large edits or a branch switch run `graphify update .` (seconds, no LLM). It lists code only: authority still comes from docs/V3_LEDGER.md, ADRs and the V3 contract, never from the graph. Opt out with CORRIDRA_GRAPHIFY=off.',
    ].join('\n'),
  );
}

try {
  main();
} catch (error) {
  say(`graphify bootstrap skipped: ${error instanceof Error ? error.message : String(error)}`);
}
