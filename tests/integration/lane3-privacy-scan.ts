// The privacy scan of the lane 3 desk tests (ADR-095 section 1): which private values and words appear in a read.
// Random values the read is allowed to carry (every id, and any other random token the caller names, such as a public
// address slug) are taken out before the words are looked for, so a word made of hex letters ("fee", "bad") is never
// found inside an id by chance. A private id is found as a whole id, and also anywhere in the text before anything is
// masked, so text run together with an id (an id behind a longer id-like prefix) never hides it.
const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Every private id and word found in `value`, in the order asked for. Empty when nothing private is there. */
export function privacyLeaks(
  value: unknown,
  forbidden: {
    ids?: readonly string[];
    words?: readonly string[];
    randomTokens?: readonly string[];
  },
): string[] {
  for (const id of forbidden.ids ?? [])
    if (!new RegExp(`^${uuid.source}$`, 'i').test(id)) throw new Error(`Not an id: ${id}`);
  const text = JSON.stringify(value);
  const lowerText = text.toLowerCase();
  const idsInText = new Set((text.match(uuid) ?? []).map((id) => id.toLowerCase()));
  const leaks = (forbidden.ids ?? []).filter(
    (id) => idsInText.has(id.toLowerCase()) || lowerText.includes(id.toLowerCase()),
  );
  let masked = text.replace(uuid, '<id>');
  for (const token of forbidden.randomTokens ?? []) masked = masked.split(token).join('<random>');
  const lower = masked.toLowerCase();
  for (const word of forbidden.words ?? [])
    if (lower.includes(word.toLowerCase())) leaks.push(word);
  return leaks;
}
