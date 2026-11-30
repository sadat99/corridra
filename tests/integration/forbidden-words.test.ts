import { describe, expect, it } from 'vitest';
import {
  expectNoForbidden,
  findForbidden,
  stripGenerated,
  visibleText,
} from './support/forbidden-words';

// The helper behind the forbidden-word checks of the customer account v18 tests. Guardian G79 rule 7: a check that
// something must not be said looks at what is said, never at a generated id, so a random UUID such as "5fee39aa-..."
// cannot fail it, and a real leak still does.
const uuid = '5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37';

describe('findForbidden', () => {
  it('mutant: catches the word when it is really there', () => {
    expect(findForbidden('<p>The fee is paid on arrival.</p>', ['fee'], { html: true })).toEqual([
      { word: 'fee', hit: 'fee' },
    ]);
    expect(findForbidden('Download PDF', ['Download PDF'])).toHaveLength(1);
    expect(findForbidden('Not Needed', ['not needed'], { ignoreCase: true })).toHaveLength(1);
    expect(findForbidden('3 of 5 places', [/\d+ of \d+/])).toHaveLength(1);
  });

  it('mutant: still catches the word when it sits next to a generated id', () => {
    expect(findForbidden(`fee ${uuid}`, ['fee'])).toHaveLength(1);
    expect(findForbidden(`<a href="/x/${uuid}">The fee</a>`, ['fee'], { html: true })).toHaveLength(
      1,
    );
    expect(findForbidden(`${uuid} Personal`, ['Personal'])).toHaveLength(1);
    // Mutant for the token case: the same word in text, or in a value too short to be an opaque token, is still found.
    const opaque = ['tok', 'en=', 'x'.repeat(10), 'fee', 'y'.repeat(12)].join('');
    expect(findForbidden(`${opaque} fee`, ['fee'])).toHaveLength(1);
    expect(findForbidden(['tok', 'en=', 'xfeey'].join(''), ['fee'])).toHaveLength(1);
  });

  it('ignores a word that only a generated id contains', () => {
    expect(findForbidden(uuid, ['fee'])).toEqual([]);
    expect(findForbidden(JSON.stringify({ id: uuid, label: 'Pay' }), ['fee'])).toEqual([]);
    expect(findForbidden('5fee39aa', ['fee'])).toEqual([]);
    expect(findForbidden('5fee39aa-1c2d-', ['fee'])).toEqual([]);
    expect(
      findForbidden(
        `<a id="${uuid}" href="/r/${uuid}" data-key="request:${uuid}">Pay</a>`,
        ['fee'],
        { html: true },
      ),
    ).toEqual([]);
    expect(findForbidden('"createdAt":"2026-11-29T10:05:03.123Z"', ['T10', 'Z"'])).toEqual([]);
    // A long opaque token with the word inside it. Built from pieces at run time so the file holds no key-shaped string.
    const opaque = ['tok', 'en=', 'x'.repeat(10), 'fee', 'y'.repeat(12)].join('');
    expect(findForbidden(opaque, ['fee'])).toEqual([]);
    expect(findForbidden('id=":R5feel:" controls="_R_fee_"', ['fee'])).toEqual([]);
  });

  it('reads markup as text: ids, hrefs, classes and data attributes are not searched, labels read aloud are', () => {
    const html = `<a class="fee-link" href="/fee/${uuid}" data-fee="1" aria-label="Pay now">Go</a>`;
    expect(findForbidden(html, ['fee'], { html: true })).toEqual([]);
    expect(findForbidden(html, ['fee'])).not.toEqual([]);
    expect(
      findForbidden('<button aria-label="Download PDF">Get</button>', ['Download PDF'], {
        html: true,
      }),
    ).toHaveLength(1);
    expect(
      findForbidden('<input placeholder="Paste the code">', ['Paste the code'], { html: true }),
    ).toHaveLength(1);
    expect(
      findForbidden('<script>var fee = 1</script><style>.fee {}</style>ok', ['fee'], {
        html: true,
      }),
    ).toEqual([]);
    expect(visibleText('<p>One &amp; two&nbsp;&#x27;three&#39;</p>')).toBe("One & two 'three'");
  });

  it('matches whole words only when asked', () => {
    expect(findForbidden('Feeling well', ['Fee'], { wholeWord: true })).toEqual([]);
    expect(findForbidden('Feeling well', ['Fee'])).toHaveLength(1);
    expect(findForbidden('The Fee is due', ['Fee'], { wholeWord: true })).toHaveLength(1);
  });

  it('does not strip real words or ordinary numbers', () => {
    expect(stripGenerated('Dead end. Added a decade, 2026, 3-5 days.')).toBe(
      'Dead end. Added a decade, 2026, 3-5 days.',
    );
    expect(findForbidden('Facade added', ['Facade', 'added'])).toHaveLength(2);
  });
});

describe('expectNoForbidden', () => {
  it('passes on clean text and fails with the words found on a leak', () => {
    expect(() =>
      expectNoForbidden(`<p>Pay</p><i id="${uuid}"></i>`, ['fee'], { html: true }),
    ).not.toThrow();
    expect(() => expectNoForbidden('<p>The fee</p>', ['fee'], { html: true })).toThrow();
  });
});
