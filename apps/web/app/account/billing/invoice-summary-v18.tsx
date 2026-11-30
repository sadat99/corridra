'use client';
// The invoice table of Plan and Invoices in customer account v18 (canvas artboard 10): one row per invoice with its number,
// what it is for, its exact amount in its own currency, its status in the words of the record and a way to open the
// document below it. Every figure is the record's own: nothing is converted, summed across currencies or turned into a
// payment action (payment happens outside Corridra, and the team records it).
import { StatusPill } from '../move/status-pill';
import { invoiceStatusLabel, money, type Invoice, type RealInvoice } from './billing-client';
import './billing-v18.css';

type Summarised = Pick<
  Invoice | RealInvoice,
  'id' | 'number' | 'planTitle' | 'currency' | 'totalMinor' | 'status' | 'overdue'
>;

const pillTone = {
  neutral: 'unknown',
  unknown: 'unknown',
  info: 'info',
  positive: 'positive',
  caution: 'caution',
  critical: 'caution',
} as const;

/** The id the invoice document carries on this page, so a row can open it. */
export const invoiceDocumentId = (kind: 'real' | 'sample', id: string) =>
  (kind === 'real' ? 'real-invoice-' : 'invoice-') + id;

export function InvoiceSummary({
  invoices,
  kind,
}: {
  invoices: readonly Summarised[];
  kind: 'real' | 'sample';
}) {
  return (
    <table className="bill18-table">
      <caption className="sr-only" lang="en">
        {kind === 'sample'
          ? 'Sample invoices, each in its own currency'
          : 'Your invoices, each in its own currency'}
      </caption>
      <thead>
        <tr>
          <th scope="col" lang="en">
            Invoice
          </th>
          <th scope="col" lang="en">
            For
          </th>
          <th scope="col" lang="en">
            Amount
          </th>
          <th scope="col" lang="en">
            Status
          </th>
          <th scope="col">
            <span className="sr-only" lang="en">
              Open
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        {invoices.map((invoice) => {
          const label = invoiceStatusLabel[invoice.status];
          return (
            <tr key={invoice.id}>
              <th scope="row">{invoice.number}</th>
              <td data-label="For" lang="en">
                {invoice.planTitle ? <span dir="auto">{invoice.planTitle}</span> : 'Not stated'}
              </td>
              <td data-label="Amount" className="bill18-amount">
                {money(invoice.totalMinor, invoice.currency)}
              </td>
              <td data-label="Status">
                <span className="bill18-status">
                  <StatusPill words={label.text} tone={pillTone[label.tone]} />
                  {invoice.overdue ? <StatusPill words="Overdue" tone="caution" /> : null}
                </span>
              </td>
              <td className="bill18-open" lang="en">
                <a className="text-link" href={'#' + invoiceDocumentId(kind, invoice.id)}>
                  Open Invoice<span className="sr-only"> {invoice.number}</span>
                </a>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
