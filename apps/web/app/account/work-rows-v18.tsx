'use client';
// The rows of My Work's Requests tab on customer account v18 (canvas artboard 2): a search over the rows already read, the
// first rows, then one button for more, so a long list stays within the page length. The search is in this browser only: it
// matches the words a row shows (its title, its reference and its business) and sends nothing anywhere. The count is
// announced, so a person who cannot see the list hears what the search left.
import { Children, isValidElement, useState, type ReactNode } from 'react';
import { v18ListWords } from '../../lib/ux/account-v18-words';
import { useRecordRows } from './my-work-requests';
import './my-work-v18.css';

/** The first rows, then Show More: a long list stays within the scroll budget. */
export const workRowsV18First = 10;

/** The words a row can be found by, written on the row's own element by the server (`data-search`). */
function searchWords(child: ReactNode): string {
  if (!isValidElement<{ 'data-search'?: string }>(child)) return '';
  return child.props['data-search'] ?? '';
}

export function WorkRowsV18({
  children,
  records = false,
}: {
  children: ReactNode;
  /** The saved records no row stands for are rows too (under All and Other); drawn only inside the My Work requests island. */
  records?: boolean;
}) {
  const rows = [...Children.toArray(children), ...useRecordRows(records)];
  const [shown, setShown] = useState(workRowsV18First);
  const [query, setQuery] = useState('');
  const words = query.trim().toLowerCase();
  const found = words ? rows.filter((row) => searchWords(row).toLowerCase().includes(words)) : rows;
  return (
    <div className="work18-rows">
      <div className="work18-search" lang="en">
        <input
          type="search"
          className="work18-search-field"
          aria-label={v18ListWords.searchLabel}
          placeholder={v18ListWords.searchLabel}
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setShown(workRowsV18First);
          }}
        />
      </div>
      <p role="status" className="sr-only" lang="en">
        {`${found.length} ${found.length === 1 ? 'request' : 'requests'} shown`}
      </p>
      {found.length > 0 ? (
        <ul aria-label="Your work">{found.slice(0, shown)}</ul>
      ) : (
        <p className="work18-quiet" lang="en">
          {v18ListWords.filterEmpty}
        </p>
      )}
      {found.length > shown && (
        <button
          type="button"
          className="work18-more"
          lang="en"
          onClick={() => setShown((count) => count + workRowsV18First)}
        >
          {`Show ${Math.min(workRowsV18First, found.length - shown)} More`}
        </button>
      )}
    </div>
  );
}
