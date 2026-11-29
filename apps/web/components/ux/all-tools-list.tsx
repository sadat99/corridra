import './all-tools.css';
import type { AllToolsSection } from '../../lib/ux/team-map';

/**
 * The body of the All Tools page: sections of links, each with its plain line under the link (never inside the link
 * name). Drawn by the page on the server and by the browser fixture, so both show the same markup.
 */
export function AllToolsList({ sections }: { sections: readonly AllToolsSection[] }) {
  return (
    <div className="ux-all-tools">
      {sections.map((section) => (
        <section key={section.key} aria-labelledby={'all-tools-' + section.key}>
          <h2 id={'all-tools-' + section.key}>{section.label}</h2>
          <ul>
            {section.items.map((row) => (
              <li key={row.id}>
                <a href={row.href}>{row.label}</a>
                <p>{row.line}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
