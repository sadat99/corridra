import { describe, expect, test } from 'vitest';
import { privacyLeaks } from './lane3-privacy-scan';

// The scan the lane 3 desk tests use (CI integration (1) on 3399bd77 failed when a random programme id began "5fee39").
// Fixture ids are built from short parts at run time, never written as one literal (secret scanning, G79 rule 7).
const idOf = (last: string) => ['5fee39d0', '8c1b', '4f0e', '9a6d', '0b2fee1cafe' + last].join('-');
const lucky = idOf('0');
const words = ['email', 'principal', 'statement', 'displayLabel', 'price', 'fee', 'note'];

describe('privacyLeaks', () => {
  test('an id that happens to contain a forbidden word is not a leak (the plain substring scan said it was)', () => {
    const read = { programmes: [{ programmeId: lucky, title: 'Synthetic machinery delegation' }] };
    // The scan before this fix: JSON text against each word. It reports "fee" from inside the id.
    expect(words.filter((word) => JSON.stringify(read).includes(word))).toEqual(['fee']);
    expect(privacyLeaks(read, { words })).toEqual([]);
  });

  test('a named random token (a public address slug) is taken out the same way', () => {
    const address = ['synthetic', 'machinery', 'note' + 'b1' + 'fee9'].join('-');
    expect(privacyLeaks({ address }, { words })).toEqual(['fee', 'note']);
    expect(privacyLeaks({ address }, { words, randomTokens: [address] })).toEqual([]);
  });

  test('a real fee, price or note still fails, as a key or as a value, in any case', () => {
    expect(privacyLeaks({ fee: 1 }, { words })).toEqual(['fee']);
    expect(privacyLeaks({ amount: { label: 'fee', value: '10' } }, { words })).toEqual(['fee']);
    expect(privacyLeaks({ programmeId: lucky, Fee: '10' }, { words })).toEqual(['fee']);
    expect(privacyLeaks({ text: 'Synthetic private note' }, { words })).toEqual(['note']);
    expect(privacyLeaks({ unitPrice: 5, displayLabel: 'x' }, { words })).toEqual([
      'displayLabel',
      'price',
    ]);
  });

  test('a private id is found as a whole id in any case, and never by a part of another id', () => {
    expect(privacyLeaks({ person: lucky.toUpperCase() }, { ids: [lucky] })).toEqual([lucky]);
    expect(privacyLeaks({ programmeId: lucky }, { ids: [idOf('1')] })).toEqual([]);
    // A value that is not an id cannot be checked as one, so it is refused rather than passed.
    expect(() => privacyLeaks({ programmeId: lucky }, { ids: ['5fee39d0'] })).toThrow('Not an id');
    expect(privacyLeaks({ programmeId: lucky }, { ids: [] })).toEqual([]);
  });

  test('an id run together behind a longer id-like prefix is still found', () => {
    // The id pattern matches the prefix and the first part of the id, so the id is not a whole id in the text.
    const prefix = ['aaaaaaaa', 'bbbb', 'cccc', 'dddd', 'eeee'].join('-');
    const read = { note: prefix + lucky };
    expect(
      JSON.stringify(read).match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi),
    ).not.toContain(lucky);
    expect(privacyLeaks(read, { ids: [lucky] })).toEqual([lucky]);
    expect(privacyLeaks({ text: (prefix + lucky).toUpperCase() }, { ids: [lucky] })).toEqual([
      lucky,
    ]);
  });
});
