'use client';
// The rows of My Work's Requests tab on customer account v18 (canvas artboard 2): the first rows, then one button for
// more, so a long list stays within the page length. The count on each filter is the whole list for that filter; the
// button shows the rest.
import { Children, useState, type ReactNode } from 'react';
import './my-work-v18.css';

/** The first rows, then Show More: a long list stays within the scroll budget. */
export const workRowsV18First = 10;

export function WorkRowsV18({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children);
  const [shown, setShown] = useState(workRowsV18First);
  return (
    <div className="work18-rows">
      <ul aria-label="Your work">{rows.slice(0, shown)}</ul>
      {rows.length > shown && (
        <button
          type="button"
          className="work18-more"
          lang="en"
          onClick={() => setShown((count) => count + workRowsV18First)}
        >
          {`Show ${Math.min(workRowsV18First, rows.length - shown)} More`}
        </button>
      )}
    </div>
  );
}
