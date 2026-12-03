// The pieces every My Work list of customer account v18 shares (canvas artboards 2, 22 and 23): the second line of a row
// (journey tag, reference, request, business) and a row of title, middle column, status capsule. Plain parts with no
// state, so the server pages and the client lists draw them alike.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { contentLang } from '../../lib/work-items/view';
import { JourneyTag } from './move/move-v18';
import type { Journey } from './move/journeys';
import './my-work-v18.css';

/** The second line of a row. Words are written as given by the record; the business is named for assistive technology too. */
export function RowLine({
  journey,
  parts = [],
  business,
  route,
}: {
  journey: Journey | null;
  /** Plain pieces such as a reference or a request title, in reading order. */
  parts?: readonly { text: string; lang?: string }[];
  business?: string;
  /** A request's route as words with flags ("Bangladesh to China"), drawn after the reference. */
  route?: ReactNode;
}) {
  return (
    <p className="work18-line">
      {journey ? <JourneyTag journey={journey} /> : null}
      {parts.map((part, index) => (
        <span key={index} dir="auto" lang={part.lang ?? contentLang(part.text)}>
          {part.text}
        </span>
      ))}
      {route ? <span>{route}</span> : null}
      {business ? (
        <span dir="auto" lang={contentLang(business)}>
          <span className="sr-only">Business: </span>
          {business}
        </span>
      ) : null}
    </p>
  );
}

/** One row of a list that is not the request list: the title is the link, and it stretches over the whole row. */
export function MyWorkRow({
  kind,
  title,
  href,
  line,
  middle,
  pill,
}: {
  kind: 'meeting' | 'report';
  title: string;
  href: string;
  line: ReactNode;
  middle: ReactNode;
  pill: ReactNode;
}) {
  return (
    <li className="work18-row" data-kind={kind}>
      <div className="work18-words">
        <Link prefetch={false} href={href} className="work18-title">
          <span lang={contentLang(title)} dir="auto">
            {title}
          </span>
        </Link>
        {line}
      </div>
      <div className="work18-when">{middle}</div>
      {pill}
    </li>
  );
}
