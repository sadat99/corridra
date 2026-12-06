'use client';
// The panels shared across a workspace's programmes that the workspace page draws while the Library is off: Templates, and
// Pricing, Series and Exports. Moved out of customer-programmes.tsx unchanged; with the Library on they live on the
// Library page instead (delegation-hub/library).
import { lazy, Suspense } from 'react';
import { realCustomerInput } from '@corridra/domain/customer-input-mode';

const ProgrammeTemplates = lazy(() =>
  import('./programme-templates').then((module) => ({ default: module.ProgrammeTemplates })),
);
const ProgrammePricing = lazy(() =>
  import('./programme-pricing').then((module) => ({ default: module.ProgrammePricing })),
);

type Shared = {
  subject: string;
  issuer: string;
  workspaceId: string;
  /** The programmes that are not archived. */
  programmes: { id: string; name: string }[];
  onChanged: () => void;
};

export function TemplatesPanel({
  enabled,
  buyingTrip,
  captureRequest,
  ...shared
}: Shared & {
  enabled: boolean;
  buyingTrip: boolean;
  captureRequest: { programmeId: string; turn: number } | null;
}) {
  if (!enabled) return null;
  return (
    <Suspense
      fallback={
        <p role="status">
          {' '}
          {realCustomerInput() ? 'Loading templates…' : 'Loading sample templates…'}{' '}
        </p>
      }
    >
      <ProgrammeTemplates {...shared} buyingTrip={buyingTrip} captureRequest={captureRequest} />
    </Suspense>
  );
}

export function PricingPanel({ enabled, ...shared }: Shared & { enabled: boolean }) {
  if (!enabled) return null;
  return (
    <Suspense fallback={<p role="status">Loading pricing and series…</p>}>
      <ProgrammePricing {...shared} />
    </Suspense>
  );
}
