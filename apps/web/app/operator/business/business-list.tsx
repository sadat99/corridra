import './business.css';
import { OperatorIcon } from '../../../components/operator-icon';
import type { BusinessRow } from '../../../lib/ux/team-map';

/**
 * The body of the Business landing (OV3-04): one flat list of the pages under Business a role may open. Each row is one
 * link whose name is the page's title only; its plain line sits under the link, not inside it. An icon leads each row
 * and a chevron ends it, both decoration. No heading above the list (the page title says Business), no card per row,
 * no count. Drawn by the page on the server and by the browser fixture, so both show the same markup.
 */
export function BusinessList({ rows }: { rows: readonly BusinessRow[] }) {
  return (
    <ul className="ux-business-list" aria-label="Business pages">
      {rows.map((row) => (
        <li key={row.id}>
          <a href={row.href}>
            <OperatorIcon name={row.icon} />
            <span>{row.label}</span>
            <OperatorIcon name="chevron" />
          </a>
          <p>{row.line}</p>
        </li>
      ))}
    </ul>
  );
}
