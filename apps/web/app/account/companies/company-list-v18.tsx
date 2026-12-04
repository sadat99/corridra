'use client';
// Companies in customer account v18 (canvas, 3 Dec 2026): one card of rows. Each row is the company's name, the report it
// came from and its evidence label, and opens the read-only company page. The label is one of the five fixed fact labels
// (never a new word) or "Not stated"; "What the labels mean" says what each means, once, under the list. Nothing here reads:
// the portfolio hands in the companies it already loaded.
import Link from 'next/link';
import { CorridraIcon } from '../../../components/corridra-icon';
import { factLabels } from '../../../components/fact-label';
import type { Company } from '../../../lib/ux/company-page';
import { companyTrustLabel } from '../../../lib/ux/company-roles';
import { v18CompanyWords as words } from '../../../lib/ux/account-v18-words';
import { StatusPill } from '../move/status-pill';
import './company-list-v18.css';

/** The capsule of one company: the fact label of its first report's verification, in the tone the label carries. */
export function EvidencePill({ verification }: { verification: string }) {
  const label = companyTrustLabel(verification);
  const tone = factLabels.find((fact) => fact.label === label)?.tone;
  return <StatusPill words={label ?? words.evidenceNone} tone={tone ?? 'unknown'} />;
}

export function CompanyListV18({ companies }: { companies: readonly Company[] }) {
  return (
    <ul className="co18-rows" aria-label="Companies">
      {companies.map((company) => {
        const first = company.contexts[0]!;
        const reports = new Set(company.contexts.map((context) => context.missionTitle)).size;
        return (
          <li key={company.id} className="co18-row">
            <Link prefetch={false} className="co18-link" href={'/account/companies/' + company.id}>
              <span className="co18-words">
                <strong className="co18-name" dir="auto">
                  {first.company}
                </strong>
                <span className="co18-from">
                  <span lang="en">{words.from} </span>
                  <span dir="auto">{first.missionTitle}</span>
                  {reports > 1 ? (
                    <span lang="en">{` ${words.moreReports(reports - 1)}`}</span>
                  ) : null}
                </span>
              </span>
              <EvidencePill verification={first.verification} />
              <CorridraIcon name="chevron" className="co18-chev" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The five fixed labels and what each means (the same lines as How We Label Facts), behind one disclosure. */
export function LabelKey() {
  return (
    <details className="co18-key">
      <summary lang="en">{words.labelsSummary}</summary>
      <dl lang="en">
        {factLabels.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.line}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
