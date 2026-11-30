import Link from 'next/link';
import { SubTabs } from '../../../components/ux/sub-tabs';
import { supplyBase, withWorkspace } from '../../../lib/supply-screens';
import { MissionsView } from './missions-view';
import { RouteKinds } from './route-kinds';
import { SourcesView } from './sources-view';

/** The hub body: one line of intro, then the three sections and Do Not Contact as the fourth entry of the tab row. The page and the layout fixture share it. */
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
      className="text-link supply-tablink"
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
  // The link follows the tabs in the page's order and the grid in supply.css places it on the tab row's own line, so
  // Do Not Contact reads as the fourth entry of one row. Team desk v4.1 says the intro line under the page title already.
  return (
    <>
      {desk ? null : (
        <div className="supply-head">
          <p className="supply-quiet">
            Where candidate companies come from, and the rules each source follows.
          </p>
        </div>
      )}
      <div className="supply-hub-desk">
        {tabs}
        <p className="supply-hub-link">{doNotContact}</p>
      </div>
    </>
  );
}
