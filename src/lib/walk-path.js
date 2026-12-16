// Turns the routed legs in src/data/walk.json into one walkable path.
import { pathLength } from './geo.js';

/**
 * Joins the legs into a single list of points from the start to the last stop.
 * The stops themselves sit at the leg boundaries (with their `id`), so the demo
 * walker can still jump straight to any stop.
 *
 * If walk.json no longer matches the tour (a stop was moved, added or
 * reordered without re-running `npm run route`), it falls back to straight
 * lines rather than drawing a wrong path.
 */
export function buildWalkPath(start, stops, walk) {
  const waypoints = [start, ...stops];
  const legs = walk?.legs ?? [];
  const matches =
    legs.length === stops.length &&
    legs.every((leg, i) => leg.to === stops[i].id && (i === 0 || leg.from === stops[i - 1].id));

  if (!matches) {
    if (walk) console.warn('walk.json is out of date with tour.json: run `npm run route`. Using straight lines.');
    return { path: waypoints, metres: pathLength(waypoints), routed: false };
  }

  const path = [start];
  legs.forEach((leg, i) => {
    for (const [lat, lng] of leg.path.slice(1, -1)) path.push({ lat, lng });
    path.push(stops[i]);
  });
  return { path, metres: walk.metres ?? pathLength(path), routed: true };
}
