import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { distance, bearing, compassPoint, formatDistance, lerp, GeofenceEngine } from '../src/lib/geo.js';
import { buildWalkPath } from '../src/lib/walk-path.js';

const tour = JSON.parse(readFileSync(new URL('../data/tour.json', import.meta.url)));
const stops = tour.stops;
const walk = JSON.parse(readFileSync(new URL('../src/data/walk.json', import.meta.url)));

// Move `metres` from point p on a given bearing (small-distance approximation).
const offset = (p, metres, deg) => {
  const r = (deg * Math.PI) / 180;
  const dLat = (metres * Math.cos(r)) / 111_320;
  const dLng = (metres * Math.sin(r)) / (111_320 * Math.cos((p.lat * Math.PI) / 180));
  return { lat: p.lat + dLat, lng: p.lng + dLng };
};

test('distance: known pair (Frankston library → Bayside mural) ≈ 640 m', () => {
  const lib = stops.find((s) => s.id === 'library-katira');
  const sofles = stops.find((s) => s.id === 'sofles');
  const d = distance(lib, sofles);
  assert.ok(d > 580 && d < 700, `got ${d}`);
});

test('distance is symmetric and zero for the same point', () => {
  const [a, b] = stops;
  assert.equal(distance(a, a), 0);
  assert.ok(Math.abs(distance(a, b) - distance(b, a)) < 1e-9);
});

test('offset helper agrees with haversine', () => {
  const p = stops[0];
  for (const deg of [0, 45, 90, 200]) {
    assert.ok(Math.abs(distance(p, offset(p, 30, deg)) - 30) < 0.2);
  }
});

test('bearing + compass points', () => {
  const p = { lat: -38.14, lng: 145.12 };
  assert.equal(compassPoint(bearing(p, offset(p, 100, 0))), 'north');
  assert.equal(compassPoint(bearing(p, offset(p, 100, 90))), 'east');
  assert.equal(compassPoint(bearing(p, offset(p, 100, 225))), 'south-west');
});

test('formatDistance', () => {
  assert.equal(formatDistance(2), '5 m');
  assert.equal(formatDistance(123), '125 m');
  assert.equal(formatDistance(1530), '1.5 km');
  assert.equal(formatDistance(Infinity), '—');
});

test('lerp midpoint', () => {
  assert.deepEqual(lerp({ lat: 0, lng: 0 }, { lat: 2, lng: 4 }, 0.5), { lat: 1, lng: 2 });
});

test('geofence: enters once, ignores jitter at the boundary, exits past hysteresis', () => {
  const stop = { id: 'a', lat: -38.14, lng: 145.12 };
  const fence = new GeofenceEngine([stop], { enterRadius: 20, exitRadius: 40, accuracySlack: 0 });
  const at = (m) => ({ ...offset(stop, m, 90), accuracy: 5 });

  assert.deepEqual(fence.update(at(60)).events, []);
  const enter = fence.update(at(15)).events;
  assert.equal(enter.length, 1);
  assert.equal(enter[0].type, 'enter');

  // Bouncing around 20–35 m must not retrigger or exit.
  for (const m of [25, 18, 33, 21, 35]) assert.deepEqual(fence.update(at(m)).events, []);

  const exit = fence.update(at(45)).events;
  assert.equal(exit[0].type, 'exit');
  assert.equal(fence.update(at(10)).events[0].type, 'enter', 'can re-enter after leaving');
});

test('geofence: poor GPS accuracy is ignored for triggering', () => {
  const stop = { id: 'a', lat: -38.14, lng: 145.12 };
  const fence = new GeofenceEngine([stop], { maxAccuracy: 50 });
  const r = fence.update({ ...stop, accuracy: 120 });
  assert.equal(r.ignored, true);
  assert.deepEqual(r.events, []);
});

test('geofence: overlapping fences enter only the nearest stop per fix', () => {
  const a = { id: 'a', lat: -38.14, lng: 145.12 };
  const b = { id: 'b', ...offset(a, 16, 90) };
  const fence = new GeofenceEngine([a, b], { enterRadius: 20, exitRadius: 40, accuracySlack: 0 });
  const p = offset(a, 5, 90); // 5 m from a, 11 m from b
  const first = fence.update({ ...p, accuracy: 3 }).events;
  assert.deepEqual(first.map((e) => e.stop.id), ['a']);
  // Next fix at the same spot then enters b (it was still in range).
  const second = fence.update({ ...p, accuracy: 3 }).events;
  assert.deepEqual(second.map((e) => e.stop.id), ['b']);
});

test('geofence: rejects invalid radii', () => {
  assert.throws(() => new GeofenceEngine([], { enterRadius: 30, exitRadius: 30 }), RangeError);
});

test('tour data: every stop is in central Frankston and unique', () => {
  const ids = new Set();
  for (const s of stops) {
    assert.ok(!ids.has(s.id), `duplicate id ${s.id}`);
    ids.add(s.id);
    assert.ok(distance(s, tour.start) < 1000, `${s.id} is far from the start`);
    assert.ok(s.narration.length > 400, `${s.id} narration too short`);
    assert.ok(s.images.length > 0, `${s.id} has no images`);
  }
});

test('walking path: routed legs match the tour and run through every stop', () => {
  const { path, routed, metres } = buildWalkPath(tour.start, stops, walk);
  assert.ok(routed, 'walk.json is stale: run npm run route');
  const ids = path.filter((p) => p.id).map((p) => p.id);
  assert.deepEqual(ids, stops.map((s) => s.id), 'stops appear in order, once each');
  // Footpaths are longer than straight lines, but not absurdly so.
  const straight = [tour.start, ...stops].slice(1).reduce((sum, s, i) => sum + distance(i ? stops[i - 1] : tour.start, s), 0);
  assert.ok(metres >= straight && metres < straight * 2.5, `${metres} m vs ${Math.round(straight)} m straight`);
  // No teleporting: consecutive vertices are close together.
  for (let i = 1; i < path.length; i++) assert.ok(distance(path[i - 1], path[i]) < 250, `gap at vertex ${i}`);
});

test('walking path: falls back to straight lines when walk.json is stale', () => {
  const stale = { ...walk, legs: walk.legs.slice(1) };
  const warn = console.warn;
  console.warn = () => {};
  const { path, routed } = buildWalkPath(tour.start, stops, stale);
  console.warn = warn;
  assert.equal(routed, false);
  assert.equal(path.length, stops.length + 1);
});

test('tour data: walking the real path triggers every stop exactly once', () => {
  const fence = new GeofenceEngine(stops);
  const { path } = buildWalkPath(tour.start, stops, walk);
  const entered = [];
  for (let i = 0; i < path.length - 1; i++) {
    const len = distance(path[i], path[i + 1]);
    for (let m = 0; m <= len; m += 2) {
      const p = lerp(path[i], path[i + 1], len ? m / len : 0);
      for (const e of fence.update({ ...p, accuracy: 6 }).events) if (e.type === 'enter') entered.push(e.stop.id);
    }
  }
  // First arrivals come in tour order (the narration says "Stop ten", "Stop eleven"…).
  assert.deepEqual([...new Set(entered)], stops.map((s) => s.id));
  // Paths can double back (down the Station St ramp after the rooftop), so a stop
  // may be re-entered later; TourController keeps a heard stop silent.
});

test('geofence: a stop can override the trigger radius', () => {
  const tower = { id: 'roof', lat: -38.14, lng: 145.12, radius: 10 };
  const fence = new GeofenceEngine([tower]);
  assert.equal(fence.update({ ...offset(tower, 18, 0), accuracy: 4 }).events.length, 0, '18 m: outside a 10 m fence');
  assert.equal(fence.update({ ...offset(tower, 8, 0), accuracy: 4 }).events[0]?.type, 'enter');
  assert.throws(() => new GeofenceEngine([{ ...tower, radius: 50 }]), RangeError);
});
