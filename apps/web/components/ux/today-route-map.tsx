import { useState } from 'react';
import { worldPath } from '../../lib/home-v7-world';
import { RouteLine, type RoutePlace } from './flag';

// The route map card of Today (ADR-099, operator account): the world outline of the home page maps on the same 720 by
// 276 plane, a dashed arc for each route the loaded missions carry, and one row per route that opens the Missions
// list on that route. Decorative: every route is also written in its row. Colours come from CSS classes (tokens). The
// places are the markets the home maps already place; a route whose market has no place here is listed without an arc.
const places: Record<string, readonly [number, number]> = {
  bd: [541, 113],
  cn: [568, 90],
  ae: [468, 112],
  eu: [386, 62],
  es: [352, 80],
  gb: [350, 50],
  uk: [350, 50],
  us: [164, 82],
  au: [628, 210],
  sg: [607, 157],
};

export type MapRoute = {
  key: string;
  /** The route in words ("Bangladesh to China"). */
  name: string;
  /** The two market codes, or null when the label is not two codes. */
  codes: [string, string] | null;
  /** The two places with their marks, to write the route as a route line; null when the label is not two codes. */
  line: { from: RoutePlace; to: RoutePlace } | null;
  /** Where the row opens: Missions on this route. */
  href: string;
  /** "2 need you", "All clear" and so on, written by the page from the loaded rows. */
  words: string;
  /** Whether something on this route needs a decision. */
  needs: boolean;
};

/** Where an end of a route sits on the plane: by its mark (a code or a written name of one of the nine) or its code. */
function placeAt(route: MapRoute, end: 'from' | 'to') {
  const mark = route.line?.[end].mark;
  const code = route.codes?.[end === 'from' ? 0 : 1];
  const key = mark && mark !== 'region' ? mark : code?.toLowerCase();
  return key ? places[key] : undefined;
}

function arc(from: readonly [number, number], to: readonly [number, number]) {
  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  let nx = -dy / length;
  let ny = dx / length;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  const lift = length * 0.4;
  return `M${from[0]} ${from[1]}Q${Math.round(mx + nx * lift)} ${Math.round(my + ny * lift)} ${to[0]} ${to[1]}`;
}

/** The frame of the map: the box of the drawn places with room around it, in the shape of the card. */
function frame(points: (readonly [number, number])[]) {
  const aspect = 290 / 80;
  if (points.length === 0) return '330 50 290 80';
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  let width = Math.max(Math.max(...xs) - Math.min(...xs) + 70, 150);
  let height = Math.max(Math.max(...ys) - Math.min(...ys) + 60, 60);
  if (width / height > aspect) height = width / aspect;
  else width = height * aspect;
  const x = (Math.min(...xs) + Math.max(...xs)) / 2 - width / 2;
  const y = (Math.min(...ys) + Math.max(...ys)) / 2 - height / 2;
  return `${Math.round(x)} ${Math.round(y)} ${Math.round(width)} ${Math.round(height)}`;
}

export function TodayRouteMap({
  routes,
  title,
  note,
}: {
  routes: MapRoute[];
  title: string;
  /** One quiet line under the rows (a lower bound, for example). */
  note?: string | null;
}) {
  const [all, setAll] = useState(false);
  const drawn = routes.flatMap((route) => {
    const from = placeAt(route, 'from');
    const to = placeAt(route, 'to');
    return from && to ? [{ route, from, to }] : [];
  });
  const points = drawn.flatMap(({ from, to }) => [from, to]);
  return (
    <section className="oa-map" aria-labelledby="today-routes-title">
      <h2 id="today-routes-title" className="sr-only">
        {title}
      </h2>
      <svg
        viewBox={frame(points)}
        aria-hidden="true"
        focusable="false"
        preserveAspectRatio="xMidYMid slice"
      >
        <path className="oa-map-land" d={worldPath} />
        {drawn.map(({ route, from, to }) => (
          <path
            key={route.key}
            className="oa-map-arc"
            data-needs={route.needs ? 'true' : undefined}
            d={arc(from, to)}
          />
        ))}
        {[...new Set(drawn.flatMap(({ from, to }) => [from, to]))].map((point) => (
          <circle
            key={`${point[0]}-${point[1]}`}
            className="oa-map-pin"
            cx={point[0]}
            cy={point[1]}
            r={4}
          />
        ))}
      </svg>
      {routes.length === 0 ? (
        <p className="oa-map-empty">No route is recorded on the missions listed here.</p>
      ) : (
        <ul className="oa-map-routes">
          {routes.map((route, index) => (
            <li key={route.key} hidden={!all && index >= 2}>
              <a className="oa-route" href={route.href}>
                <i className="oa-route-dot" data-needs={route.needs ? 'true' : undefined} />
                <span>
                  {route.line ? (
                    <RouteLine from={route.line.from} to={[route.line.to]} word="to" />
                  ) : (
                    route.name
                  )}
                </span>
                <span className="oa-route-count">{route.words}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {routes.length > 2 ? (
        <div className="oa-map-more">
          <button
            type="button"
            className="text-link ux-desk-toggle oa-map-toggle"
            aria-expanded={all}
            onClick={() => setAll((value) => !value)}
          >
            {all ? 'Show Top 2' : `See All ${routes.length}`}
          </button>
        </div>
      ) : null}
      {note ? <p className="oa-map-note">{note}</p> : null}
    </section>
  );
}
