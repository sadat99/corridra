import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const script = 'scripts/graphify-bootstrap.mjs';

test('the SessionStart hook points at the bootstrap script', () => {
  const settings = JSON.parse(readFileSync('.claude/settings.json', 'utf8'));
  const commands = settings.hooks.SessionStart.flatMap((entry) =>
    entry.hooks.map((hook) => hook.command),
  );
  assert.ok(commands.some((command) => command.includes(script)));
  assert.ok(existsSync(script));
  assert.ok(readFileSync('.gitignore', 'utf8').split('\n').includes('graphify-out/'));
});

test('the bootstrap never fails a session and honours its opt-out', () => {
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: { ...process.env, CORRIDRA_GRAPHIFY: 'off' },
  });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
});
