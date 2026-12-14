import { describe, expect, it } from 'vitest';
import { todayRoutes } from '../../apps/web/app/operator/today-routes';
import type { TodayMission } from '../../apps/web/lib/ux/team-today';

// ADR-099, Today route map: the routes come only from the loaded mission reads, each counted once, and a read that
// stopped before its total is marked as a lower bound. Nothing is invented for a route no loaded mission carries.
const mission = (
  id: string,
  label: string | null,
  routeId: string | null = null,
): TodayMission => ({
  id,
  status: 'OUTREACH',
  due_at: '2026-12-20T00:00:00.000Z',
  brief: { company: 'Sample Co', objective: 'Source suppliers', market: 'China' },
  route_label: label,
  route_id: routeId,
});
const page = (missions: TodayMission[], total = missions.length) => ({ missions, total });

describe('todayRoutes', () => {
  it('counts each mission once, puts routes that need you first, and keeps the route id for the Missions filter', () => {
    const a = mission('a', 'BD to CN', 'route-cn');
    const b = mission('b', 'BD to ES', 'route-es');
    const c = mission('c', 'BD to GB', 'route-gb');
    const result = todayRoutes(page([a]), page([a, b]), page([a, b, c]));
    expect(result.partial).toBe(false);
    expect(result.routes.map((r) => [r.label, r.needs, r.open, r.routeId])).toEqual([
      ['BD to CN', 1, 1, 'route-cn'],
      ['BD to ES', 1, 1, 'route-es'],
      ['BD to GB', 0, 1, 'route-gb'],
    ]);
    expect(result.routes[0]!.places).toEqual(['BD', 'CN']);
  });
  it('lists no route for a mission without one, and marks a read that stopped before its total', () => {
    const none = todayRoutes(page([mission('a', null)]), page([]), page([], 3));
    expect(none.routes).toEqual([]);
    expect(none.partial).toBe(true);
  });
  it('keeps a label that is not two codes as written, with no places', () => {
    const [route] = todayRoutes(page([]), page([]), page([mission('a', 'Custom lane')])).routes;
    expect(route!.places).toBeNull();
    expect(route!.label).toBe('Custom lane');
  });
});
