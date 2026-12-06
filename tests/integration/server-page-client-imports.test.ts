import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from 'vitest';

// A server page may draw a client component, but it may not CALL a function exported by a "use client" module: the server
// only gets a reference to it and the page throws "a server error occurred" when it renders. This is how the Taking part
// release broke the Delegations page on 6 Dec 2026 (the page called `registrationIdOf` from a client file).
const root = join(process.cwd(), 'apps/web/app/account/delegation-hub');
const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
const isClient = (path: string) =>
  /^\s*(?:\/\/[^\n]*\n\s*)*['"]use client['"]/.test(readFileSync(path, 'utf8'));
const resolveImport = (from: string, spec: string) => {
  const base = normalize(join(dirname(from), spec));
  return ['.tsx', '.ts', '/index.tsx', '/index.ts'].map((ext) => base + ext).find(existsSync);
};

describe('server pages of the Delegations hub', () => {
  it('only draw components from client files, never call their functions', () => {
    const problems: string[] = [];
    for (const file of sourceFiles(root)) {
      if (isClient(file)) continue;
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(
        /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'(\.[^']*)'/g,
      )) {
        const target = resolveImport(file, match[2]!);
        if (!target || !isClient(target)) continue;
        const lower = match[1]!
          .split(',')
          .map((name) => name.trim())
          .filter((name) => name && !name.startsWith('type ') && /^[a-z]/.test(name));
        if (lower.length) problems.push(`${file} imports ${lower.join(', ')} from a client file`);
      }
    }
    expect(problems).toEqual([]);
  });
});
