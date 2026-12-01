import Link from 'next/link';
import { SubTabs } from '../../../components/ux/sub-tabs';
import { supplyBase, withWorkspace } from '../../../lib/supply-screens';
import { MissionsView } from './missions-view';
import { RouteKinds } from './route-kinds';
import { SourcesView } from './sources-view';
import './supply-tabrow.css';

/** The hub body: one line of intro with the way to Do Not Contact, then the three sections. The page and the layout fixture share it. */
export function SupplyHub({
  tenant,
  role,
  desk = false,
}: {
  tenant: string;
  role: string;
  /** Team desk v4.1 (unit D19): the intro line is the purpose line under the page title, so it is not said twice. */
  desk?: boolean;
}) {
  const doNotContact = (
    <Link
      prefetch={false}
      className={desk ? 'supply-tablink' : 'text-link'}
      href={withWorkspace(`${supplyBase}/do-not-contact`, tenant)}
    >
      Do Not Contact
    </Link>
  );
  const tabs = (
    <SubTabs
      label="Supply sections"
      tabs={[
        { id: 'sources', label: 'Sources', panel: <SourcesView tenant={tenant} role={role} /> },
        { id: 'missions', label: 'Missions', panel: <MissionsView tenant={tenant} /> },
        { id: 'route-kinds', label: 'Route Kinds', panel: <RouteKinds tenant={tenant} /> },
      ]}
    />
  );
  // Team desk v4.1: the link is the fourth entry of the tab row (OV3-26), directly after the last tab on the row's own line, so
  // the page has one row under its title. It follows the tabs in the page's order and the grid in supply.css places it.
  if (desk)
    return (
      <div className="supply-hub-desk supply-hub-tabs">
        {tabs}
        <p className="supply-hub-link">{doNotContact}</p>
      </div>
    );
  return (
    <>
      <div className="supply-head">
        <p className="supply-quiet">
          Where candidate companies come from, and the rules each source follows.
        </p>
        <p className="supply-head-end">{doNotContact}</p>
      </div>
      {tabs}
    </>
  );
}
