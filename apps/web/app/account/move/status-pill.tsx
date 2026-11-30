// A status capsule shared by the customer account v18 lists. It sits in its own module so a list that only needs the
// capsule does not load the whole Home page code (the stage bar, the route flags and the language provider).
import './move-v18.css';

/** A status as a capsule with its word; the dot is decoration, the word is the meaning (colour never alone). */
export function StatusPill({
  words,
  tone: given,
}: {
  words: string;
  /** A status the record itself calls good or needing care (a meeting's); left out, the capsule is blue or grey as on Home. */
  tone?: 'positive' | 'caution' | 'info' | 'unknown';
}) {
  const tone = given ?? (!words || words === 'No status yet' ? 'unknown' : 'info');
  return (
    <span className="move18-pill" data-tone={tone} lang="en">
      <i aria-hidden="true" />
      {words || 'No status yet'}
    </span>
  );
}
