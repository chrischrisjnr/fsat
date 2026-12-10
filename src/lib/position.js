// Position sources. Both emit the same shape: { lat, lng, accuracy, heading, simulated, timestamp }.
import { distance, lerp, bearing } from './geo.js';

/** Real device GPS via the Geolocation API. */
export class DevicePosition {
  #watchId = null;

  constructor({ onFix, onError }) {
    this.onFix = onFix;
    this.onError = onError;
  }

  static get supported() {
    return 'geolocation' in navigator;
  }

  start() {
    if (this.#watchId !== null) return;
    this.#watchId = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) =>
        this.onFix({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
          heading: Number.isFinite(coords.heading) ? coords.heading : null,
          simulated: false,
          timestamp,
        }),
      (err) => this.onError?.(err),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
  }

  stop() {
    if (this.#watchId !== null) navigator.geolocation.clearWatch(this.#watchId);
    this.#watchId = null;
  }
}

/**
 * Simulated walker for demos away from Frankston. Walks the route at a
 * configurable pace and (optionally) waits at each stop while its narration
 * plays, just like a real visitor would.
 */
export class SimulatedPosition {
  static WALKING_SPEED = 1.4; // m/s

  #timer = null;
  #legIndex = 0;
  #legProgress = 0; // metres along current leg

  constructor({ route, onFix, speed = 8, tickMs = 1000, shouldWait = () => false }) {
    this.route = route;
    this.onFix = onFix;
    this.speed = speed;
    this.tickMs = tickMs;
    this.shouldWait = shouldWait;
  }

  get finished() {
    return this.#legIndex >= this.route.length - 1;
  }

  get position() {
    if (this.finished) return this.route.at(-1);
    const a = this.route[this.#legIndex];
    const b = this.route[this.#legIndex + 1];
    const len = distance(a, b) || 1;
    return lerp(a, b, Math.min(1, this.#legProgress / len));
  }

  start() {
    if (this.#timer) return;
    this.#emit();
    this.#timer = setInterval(() => this.#tick(), this.tickMs);
  }

  stop() {
    clearInterval(this.#timer);
    this.#timer = null;
  }

  /** Jump straight to a point on the route (used for "teleport" in demo mode). */
  jumpTo(index) {
    this.#legIndex = Math.max(0, Math.min(index, this.route.length - 1));
    this.#legProgress = 0;
    this.#emit();
  }

  #tick() {
    if (this.finished) return this.stop();
    if (this.shouldWait()) return this.#emit();
    let step = SimulatedPosition.WALKING_SPEED * this.speed * (this.tickMs / 1000);
    while (step > 0 && !this.finished) {
      const len = distance(this.route[this.#legIndex], this.route[this.#legIndex + 1]);
      const remaining = len - this.#legProgress;
      if (step < remaining) {
        this.#legProgress += step;
        step = 0;
      } else {
        step -= remaining;
        this.#legIndex += 1;
        this.#legProgress = 0;
      }
    }
    this.#emit();
  }

  #emit() {
    const p = this.position;
    const next = this.route[Math.min(this.#legIndex + 1, this.route.length - 1)];
    // A touch of jitter so the demo exercises the geofence hysteresis.
    const jitter = () => (Math.random() - 0.5) * 0.00002;
    this.onFix({
      lat: p.lat + jitter(),
      lng: p.lng + jitter(),
      accuracy: 6,
      heading: bearing(p, next),
      simulated: true,
      timestamp: Date.now(),
    });
  }
}
