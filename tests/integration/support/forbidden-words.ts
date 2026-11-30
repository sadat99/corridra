// A forbidden word in rendered output is a check on what a person can read, not on the ids around it. A generated
// id (a UUID such as "5fee39aa-...", a hash, a timestamp, a token, a React useId value) is random, so a plain
// `expect(text).not.toContain('fee')` can fail by chance on text nobody wrote. This helper takes the generated
// parts out first and then looks for the word, so the check stays as strict as before on visible content:
//
//  - `html: true` reduces markup to the text a person reads plus the words a screen reader announces (aria-label,
//    title, alt, placeholder), so ids, hrefs, class names and data attributes are not searched for words;
//  - UUIDs, long hex runs, ISO dates and times, long tokens and React useId values are removed from whatever is left;
//  - a string word is matched as written (case sensitive unless `ignoreCase`); `wholeWord: true` asks for word
//    boundaries as well; a regular expression is matched as given.
//
// Use it for words, phrases and patterns that are forbidden in text. Structural markers that no generated id can
// spell (`<table`, `aria-current="step"`, a class such as `move18`, a dash character) stay plain `not.toContain` /
// `not.toMatch` checks, and the reason is written beside them.
import { expect } from 'vitest';

export type Forbidden = string | RegExp;
export type ForbiddenOptions = {
  /** The text is rendered HTML: look at what is read, not at the markup. */
  html?: boolean;
  ignoreCase?: boolean;
  wholeWord?: boolean;
};
export type ForbiddenHit = { word: string; hit: string };

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
// A hyphen-joined run of hex groups with at least one digit: a UUID that was cut short or reshaped ("5fee39aa-1c2d-").
const HEX_CHAIN = /(?<![\w-])(?=[0-9a-f-]{7})(?=[0-9a-f-]*\d)[0-9a-f]+(?:-[0-9a-f]+)+-?(?![\w-])/gi;
// A hash or id written as one long hex run (eight or more), or a shorter one that carries a digit.
const HEX_RUN = /\b(?:[0-9a-f]{8,}|(?=[a-f]*\d)[0-9a-f]{6,7})\b/gi;
const ISO_DATE =
  /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?/g;
const USE_ID = /:r[0-9a-z]*:|«[^»]*»|\b_R_[0-9a-z_]*_/gi;
// A token or opaque id: 24 or more of letters, digits, underscore and hyphen. No word of a screen is that long.
const LONG_TOKEN = /\b[A-Za-z0-9_-]{24,}\b/g;

/** Text with the generated parts (ids, hashes, timestamps, tokens) taken out. Never removes a word. */
export function stripGenerated(text: string): string {
  return text
    .replace(UUID, ' ')
    .replace(HEX_CHAIN, ' ')
    .replace(ISO_DATE, ' ')
    .replace(USE_ID, ' ')
    .replace(HEX_RUN, ' ')
    .replace(LONG_TOKEN, ' ');
}

const entities: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** What a person reads from rendered HTML, plus what a screen reader announces from aria-label, title, alt, placeholder. */
export function visibleText(html: string): string {
  const announced: string[] = [];
  const withoutScripts = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  for (const m of withoutScripts.matchAll(/\s(?:aria-label|title|alt|placeholder)="([^"]*)"/gi))
    announced.push(m[1]!);
  const text = withoutScripts
    .replace(/<[^>]*>/g, ' ')
    .concat(' ', announced.join(' '))
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
      if (name[0] === '#') {
        const code =
          name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
        return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
      }
      return entities[name.toLowerCase()] ?? whole;
    });
  return text.replace(/\s+/g, ' ').trim();
}

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function patternOf(word: Forbidden, { ignoreCase, wholeWord }: ForbiddenOptions): RegExp {
  if (word instanceof RegExp) {
    const flags = new Set(word.flags.split(''));
    flags.add('g');
    if (ignoreCase) flags.add('i');
    return new RegExp(word.source, [...flags].join(''));
  }
  const body = wholeWord ? `(?<![\\p{L}\\p{N}_])${escape(word)}(?![\\p{L}\\p{N}_])` : escape(word);
  return new RegExp(body, `g${ignoreCase ? 'i' : ''}${wholeWord ? 'u' : ''}`);
}

/** Every forbidden word that appears in the text once generated ids are out; an empty list means clean. */
export function findForbidden(
  text: string,
  words: readonly Forbidden[],
  options: ForbiddenOptions = {},
): ForbiddenHit[] {
  const searched = stripGenerated(options.html ? visibleText(text) : text);
  const hits: ForbiddenHit[] = [];
  for (const word of words)
    for (const m of searched.matchAll(patternOf(word, options)))
      hits.push({ word: String(word), hit: m[0] });
  return hits;
}

/** The test form: fails with the words found, or passes when none is. */
export function expectNoForbidden(
  text: string,
  words: readonly Forbidden[],
  options: ForbiddenOptions = {},
  label?: string,
): void {
  expect(findForbidden(text, words, options), label ?? 'forbidden words found').toEqual([]);
}
