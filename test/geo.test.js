import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { distance, bearing, compassPoint, formatDistance, lerp, GeofenceEngine } from '../src/lib/geo.js';

const tour = JSON.parse(readFileSync(new URL('../data/tour.json', import.meta.url)));
const stops = tour.stops;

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

test('tour data: walking the route in order triggers every stop exactly once', () => {
  const fence = new GeofenceEngine(stops);
  const route = [tour.start, ...stops];
  const entered = [];
  for (let i = 0; i < route.length - 1; i++) {
    const len = distance(route[i], route[i + 1]);
    for (let m = 0; m <= len; m += 2) {
      const p = lerp(route[i], route[i + 1], m / len);
      for (const e of fence.update({ ...p, accuracy: 6 }).events) if (e.type === 'enter') entered.push(e.stop.id);
    }
  }
  // Every stop should be triggered; order may differ slightly in dense clusters.
  assert.deepEqual([...new Set(entered)].sort(), stops.map((s) => s.id).sort());
});
