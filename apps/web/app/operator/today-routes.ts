// Today's route map (ADR-099): the routes that appear in the mission reads the page already makes, each with how many
// of its missions need a decision. Pure: nothing is read here and nothing is invented. A route no loaded mission
// carries is not listed, and a count that rests on a read that stopped before its total is marked as a lower bound.
import type { MissionPage, TodayMission } from '../../lib/ux/team-today';
import { routePlaces } from './[section]/[missionId]/mission-labels';

export type TodayRoute = {
  /** The label as the read wrote it ("BD to CN"); also the key. */
  label: string;
  /** The two market codes of the label, or null when the label is not two codes. */
  places: [string, string] | null;
  /** The route's id for the Missions route filter, or null when the read did not carry it. */
  routeId: string | null;
  /** Missions of this route that need a decision (new requests and late missions, each once). */
  needs: number;
  /** Open missions of this route among the loaded rows. */
  open: number;
};

export type TodayRoutes = {
  routes: TodayRoute[];
  /** True when a read stopped before its total, so a count is the smallest number the loaded rows prove. */
  partial: boolean;
};

/**
 * Groups the loaded missions by route. Routes with something that needs a decision come first, then the routes
 * with the most open missions, then by label so the order is stable.
 */
export function todayRoutes(
  fresh: MissionPage,
  overdue: MissionPage,
  open: MissionPage,
): TodayRoutes {
  const needing = new Set([...fresh.missions, ...overdue.missions].map((mission) => mission.id));
  const seen = new Map<string, TodayMission>();
  for (const mission of [...fresh.missions, ...overdue.missions, ...open.missions])
    if (mission.route_label && !seen.has(mission.id)) seen.set(mission.id, mission);
  const byLabel = new Map<string, TodayRoute>();
  for (const mission of seen.values()) {
    const label = mission.route_label!;
    const route = byLabel.get(label) ?? {
      label,
      places: routePlaces(label),
      routeId: mission.route_id ?? null,
      needs: 0,
      open: 0,
    };
    route.open += 1;
    if (needing.has(mission.id)) route.needs += 1;
    byLabel.set(label, route);
  }
  const routes = [...byLabel.values()].sort(
    (a, b) =>
      b.needs - a.needs || b.open - a.open || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0),
  );
  const partial = [fresh, overdue, open].some((page) => page.missions.length < page.total);
  return { routes, partial };
}
