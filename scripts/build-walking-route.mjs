// Walking paths between stops, along real footpaths, laneways and crossings.
//
//   npm run route
//
// Asks the OpenStreetMap foot router (FOSSGIS, routing.openstreetmap.de) for
// one route through the start and every stop in order, then writes
// src/data/walk.json. The app ships this file, so it needs no routing service
// at runtime and works offline. Re-run it after moving or reordering stops.
//
// The router snaps each stop to the nearest path, but murals sit on walls, a
// few metres off the path. Each leg is therefore drawn from the mural itself,
// along the path, to the next mural.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const tour = JSON.parse(readFileSync(root + 'data/tour.json', 'utf8'));
const points = [tour.start, ...tour.stops];

const ROUTER = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/';
const coords = points.map((p) => `${p.lng},${p.lat}`).join(';');
const url = `${ROUTER}${coords}?overview=false&steps=true&geometries=geojson&continue_straight=false`;

const res = await fetch(url, { headers: { 'User-Agent': 'frankston-street-art-walk/0.1 (route build script)' } });
if (!res.ok) throw new Error(`router: HTTP ${res.status}`);
const body = await res.json();
if (body.code !== 'Ok') throw new Error(`router: ${body.code} ${body.message ?? ''}`);
const [route] = body.routes;

// --- geometry helpers ------------------------------------------------------
const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
const dist = ([lat1, lng1], [lat2, lng2]) => {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};
/** Douglas-Peucker in a local metric frame; drops vertices within `tol` metres of the line. */
function simplify(pts, tol = 1.5) {
  if (pts.length < 3) return pts;
  const k = Math.cos(rad(pts[0][0]));
  const xy = pts.map(([lat, lng]) => [rad(lng) * k * R, rad(lat) * R]);
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let worst = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - xy[i][1]) - (ax - xy[i][0]) * (by - ay)) / len;
      if (d > worst) [worst, at] = [d, i];
    }
    if (worst > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
const round = ([lat, lng]) => [Number(lat.toFixed(6)), Number(lng.toFixed(6))];

// --- legs --------------------------------------------------------------------
const legs = route.legs.map((leg, i) => {
  const from = points[i];
  const to = points[i + 1];
  const line = [];
  for (const step of leg.steps) {
    for (const [lng, lat] of step.geometry.coordinates) {
      const p = [lat, lng];
      if (!line.length || dist(line.at(-1), p) > 0.05) line.push(p);
    }
  }
  // From the mural to the path, along it, and off it to the next mural.
  const path = simplify([[from.lat, from.lng], ...line, [to.lat, to.lng]]).map(round);
  const metres = path.slice(1).reduce((sum, p, j) => sum + dist(path[j], p), 0);
  return { from: from.id ?? 'start', to: to.id, metres: Math.round(metres), path };
});

const total = legs.reduce((s, l) => s + l.metres, 0);
writeFileSync(
  root + 'src/data/walk.json',
  JSON.stringify(
    {
      source: 'OpenStreetMap foot routing (routing.openstreetmap.de). Map data © OpenStreetMap contributors, ODbL.',
      metres: total,
      legs,
    },
    null,
    0,
  ).replace(/,\{"from"/g, ',\n{"from"') + '\n',
);

for (const l of legs) console.log(`${l.from.padEnd(26)} → ${l.to.padEnd(26)} ${String(l.metres).padStart(5)} m  ${l.path.length} pts`);
console.log(`total ${total} m (straight lines: ${Math.round(points.slice(1).reduce((s, p, i) => s + dist([points[i].lat, points[i].lng], [p.lat, p.lng]), 0))} m)`);
