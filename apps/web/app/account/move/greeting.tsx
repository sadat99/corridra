'use client';
import { useSyncExternalStore } from 'react';

// Your Move's greeting line. The server cannot know the person's local time, so it says "Hello" and the browser
// changes it to the part of the day on the person's own clock. The first name comes from the account's display
// name; an email address is never shown here.
const noop = () => () => undefined;
function partOfDay(): string {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

export function Greeting({
  name,
  business,
  accountV18 = false,
}: {
  name: string | null;
  business?: string;
  /** Customer account v18 (canvas): with no name the line is "Welcome back", and the same everywhere else says "Hello". */
  accountV18?: boolean;
}) {
  const first = name && !name.includes('@') ? name.split(/\s+/)[0] : null;
  const opening = useSyncExternalStore(noop, partOfDay, () => 'Hello');
  return (
    <>
      {first ? `${opening}, ${first}` : accountV18 ? 'Welcome back' : opening}
      {/* Customer account v18 (canvas artboard 1): the business Acting for shows, only when one is chosen. */}
      {business ? (
        <>
          {' · acting for '}
          <b className="move-greeting-business" dir="auto">
            {business}
          </b>
        </>
      ) : null}
    </>
  );
}
