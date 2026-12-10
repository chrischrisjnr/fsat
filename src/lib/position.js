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
 * Native GPS (iOS/Android app). Same contract as DevicePosition, but fixes keep
 * arriving with the screen off, so stories still start with the phone pocketed.
 * Errors are normalised to GeolocationPositionError-like codes (1 = denied).
 */
export class NativePosition {
  #watcherId = null;
  #starting = null;

  constructor({ onFix, onError }) {
    this.onFix = onFix;
    this.onError = onError;
  }

  start() {
    if (this.#watcherId || this.#starting) return;
    this.#starting = (async () => {
      const { BackgroundGeolocation } = await import('../native/geolocation.js');
      const id = await BackgroundGeolocation.addWatcher(
        {
          backgroundTitle: 'Art Walk is guiding you',
          backgroundMessage: 'Each mural’s story plays as you arrive. End the walk to stop.',
          requestPermissions: true,
          stale: false,
          distanceFilter: 3, // metres: fine enough for 22 m fences, kind to the battery
        },
        (location, error) => {
          if (error) {
            const code = error.code === 'NOT_AUTHORIZED' ? 1 : 2;
            return this.onError?.({ code, message: error.message ?? String(error) });
          }
          if (!location) return;
          this.onFix({
            lat: location.latitude,
            lng: location.longitude,
            accuracy: location.accuracy,
            heading: Number.isFinite(location.bearing) ? location.bearing : null,
            simulated: !!location.simulated,
            timestamp: location.time ?? Date.now(),
          });
        },
      );
      this.#watcherId = id;
      // stop() may have been called while the watcher was being added.
      if (!this.#starting) this.#remove();
    })().finally(() => (this.#starting = null));
  }

  stop() {
    this.#starting = null;
    this.#remove();
  }

  async #remove() {
    const id = this.#watcherId;
    if (!id) return;
    this.#watcherId = null;
    const { BackgroundGeolocation } = await import('../native/geolocation.js');
    BackgroundGeolocation.removeWatcher({ id }).catch(() => {});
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
