import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

// ADR-095 install wiring (Option D lane 3, PR 2). The Delegations desk module is reached only through
// field_modules_action=operator_delegations, never by a base run, and installing it exposes nothing until the
// Delegations page reads it. The module's own behaviour on a database is proven in lane3-staff-programme-desk.test.ts.
describe('the Delegations desk install wiring', () => {
  const script = readFileSync(resolve('scripts/install-customer-modules.ts'), 'utf8');
  const workflow = readFileSync(resolve('.github/workflows/install-customer-modules.yml'), 'utf8');
  const local = readFileSync(resolve('scripts/qa/local-install.ts'), 'utf8');

  test('the script takes a two-valued action that needs apply, and lists the registry', () => {
    expect(script).toContain(
      "OPERATOR_DELEGATIONS_ACTION: z.enum(['unchanged', 'install']).default('unchanged')",
    );
    expect(script).toMatch(/OPERATOR_DELEGATIONS_ACTION !== 'unchanged' && !apply/);
    expect(script).toContain('Delegations desk installation requires INSTALL_APPLY=yes');
    expect(script).toContain("'operator_delegations_migrations'");
  });

  test('the script calls the installer once, only inside its own install block, and never in a base run', () => {
    const call = 'migrateOperatorDelegations(pool)';
    expect(script.split(call).length - 1).toBe(1);
    const at = script.indexOf(call + ';');
    expect(at).toBeGreaterThan(-1);
    expect(script.slice(at - 80, at)).toContain("v.OPERATOR_DELEGATIONS_ACTION === 'install'");
    const installers = script.slice(
      script.indexOf('const installers'),
      script.indexOf('const pool = databasePool'),
    );
    expect(installers).not.toMatch(/delegations/i);
    expect(at).toBeGreaterThan(script.indexOf("await report(apply ? 'Before install'"));
    expect(at).toBeLessThan(script.indexOf("await report('After install');"));
  });

  test('the workflow derives the line from field_modules_action alone and adds no input', () => {
    expect(workflow).toMatch(/^\s{12}operator_delegations,$/m);
    expect(workflow).not.toMatch(/^\s{6}operator_delegations[a-z_]*:/m);
    const lines = workflow.split('\n').filter((line) => /OPERATOR_DELEGATIONS_ACTION/.test(line));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(
      "inputs.field_modules_action == 'operator_delegations' && 'install'",
    );
    expect(lines[0]!.replace(/inputs\.field_modules_action/g, '')).not.toMatch(/inputs\./);
    expect(workflow).toContain('or operator_delegations (ADR-095');
  });

  test('the local install runs the desk after programme publication, which it needs', () => {
    const desk = local.indexOf("['Delegations desk read', migrateOperatorDelegations]");
    const pages = local.indexOf("['programme publication', migrateCustomerProgrammePublication]");
    expect(pages).toBeGreaterThan(-1);
    expect(desk).toBeGreaterThan(pages);
  });
});
