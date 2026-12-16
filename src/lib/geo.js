// Pure geometry + geofencing. No DOM, no browser APIs: unit-tested in test/geo.test.js.

const EARTH_RADIUS_M = 6_371_008.8;
const toRad = (d) => (d * Math.PI) / 180;
const toDeg = (r) => (r * 180) / Math.PI;

/** Great-circle distance in metres between two {lat, lng} points (haversine). */
export function distance(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial compass bearing from a to b, in degrees 0–360 (0 = north). */
export function bearing(a, b) {
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const Δλ = toRad(b.lng - a.lng);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const compassPoint = (deg) => COMPASS[Math.round(deg / 45) % 8];

/** Linear interpolation between two points (fine at walking-tour scale). */
export const lerp = (a, b, t) => ({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });

/** Human-friendly distance: "35 m", "1.2 km". */
export function formatDistance(m) {
  if (!Number.isFinite(m)) return '—';
  if (m < 1000) return `${Math.max(5, Math.round(m / 5) * 5)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

/** Rough walking time at 1.3 m/s, rounded up to whole minutes. */
export const walkingMinutes = (m) => Math.max(1, Math.ceil(m / 1.3 / 60));

/** Total length in metres of a path of points. */
export const pathLength = (points) =>
  points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0);

/**
 * Geofence engine with hysteresis.
 *
 * - A stop is *entered* when the walker comes within `enterRadius` metres,
 *   widened a little by GPS uncertainty (half the reported accuracy, capped).
 * - It is only *exited* once the walker is beyond `exitRadius`, so GPS jitter
 *   at the boundary can't retrigger the audio over and over.
 * - Fixes with accuracy worse than `maxAccuracy` are ignored for triggering
 *   (still reported, so the UI can show "waiting for GPS").
 * - When several fences overlap (Thompson Lane is dense!), only the nearest
 *   stop is entered on any given fix.
 * - A stop may set its own `radius` (metres) where the default doesn't fit,
 *   e.g. a rooftop mural that shouldn't fire from the street below.
 */
export class GeofenceEngine {
  constructor(stops, { enterRadius = 22, exitRadius = 40, maxAccuracy = 60, accuracySlack = 12 } = {}) {
    if (exitRadius <= enterRadius) throw new RangeError('exitRadius must exceed enterRadius');
    for (const s of stops) {
      if (s.radius != null && !(s.radius > 0 && s.radius < exitRadius)) throw new RangeError(`${s.id}: radius must be between 0 and exitRadius`);
    }
    this.stops = stops;
    this.opts = { enterRadius, exitRadius, maxAccuracy, accuracySlack };
    this.inside = new Set();
  }

  /**
   * Feed a position fix. Returns:
   *  { events: [{type: 'enter'|'exit', stop, distance}], distances: Map<id, m>, nearest, ignored }
   */
  update(fix) {
    const { enterRadius, exitRadius, maxAccuracy, accuracySlack } = this.opts;
    const distances = new Map();
    let nearest = null;
    for (const stop of this.stops) {
      const d = distance(fix, stop);
      distances.set(stop.id, d);
      if (!nearest || d < nearest.distance) nearest = { stop, distance: d };
    }

    const accuracy = Number.isFinite(fix.accuracy) ? fix.accuracy : 0;
    if (accuracy > maxAccuracy) return { events: [], distances, nearest, ignored: true };

    const events = [];
    for (const id of [...this.inside]) {
      if (distances.get(id) > exitRadius) {
        this.inside.delete(id);
        events.push({ type: 'exit', stop: this.stops.find((s) => s.id === id), distance: distances.get(id) });
      }
    }

    const slack = Math.min(accuracy / 2, accuracySlack);
    const candidate = this.stops
      .filter((s) => !this.inside.has(s.id) && distances.get(s.id) <= (s.radius ?? enterRadius) + slack)
      .sort((a, b) => distances.get(a.id) - distances.get(b.id))[0];
    if (candidate) {
      this.inside.add(candidate.id);
      events.push({ type: 'enter', stop: candidate, distance: distances.get(candidate.id) });
    }

    return { events, distances, nearest, ignored: false };
  }

  reset() {
    this.inside.clear();
  }
}
