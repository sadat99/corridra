import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { mergeById } from '../../apps/web/app/operator/delegations/delegations-read';

// Option D lane 3, PR 2 (S06): the Delegations lists add the rows of each further read. A keyset page read after the
// list moved (a programme published again) can repeat a programme already shown; it must never be drawn twice, and the
// copy just read is the current one.
type Row = { programmeId: string; title: string };
const row = (programmeId: string, title: string): Row => ({ programmeId, title });

describe('mergeById', () => {
  test('a repeated row is not added twice and its fresh copy replaces the old one in place', () => {
    const current = [row('a', 'First title'), row('b', 'Second')];
    const merged = mergeById(
      current,
      [row('a', 'First title, republished'), row('c', 'Third')],
      'programmeId',
    );
    expect(merged).toEqual([
      row('a', 'First title, republished'),
      row('b', 'Second'),
      row('c', 'Third'),
    ]);
    // The list read before is left as it was.
    expect(current).toEqual([row('a', 'First title'), row('b', 'Second')]);
  });

  test('rows not seen before are added at the end in the order first read, a row repeated within one read once, as its last copy', () => {
    expect(
      mergeById(
        [row('a', 'A')],
        [row('b', 'B'), row('b', 'B again'), row('c', 'C')],
        'programmeId',
      ),
    ).toEqual([row('a', 'A'), row('b', 'B again'), row('c', 'C')]);
    expect(mergeById([], [row('a', 'A')], 'programmeId')).toEqual([row('a', 'A')]);
    expect(mergeById([row('a', 'A')], [], 'programmeId')).toEqual([row('a', 'A')]);
  });

  test('both Delegations lists add further reads through it, never by joining the two lists', () => {
    const lists = readFileSync('apps/web/app/operator/delegations/delegations-lists.tsx', 'utf8');
    expect(lists).toContain("mergeById(current, page.programmes, 'id')");
    expect(lists).toContain("mergeById(current, fresh.programmes, 'programmeId')");
    expect(lists).not.toMatch(/\[\.\.\.current, \.\.\./);
  });
});
