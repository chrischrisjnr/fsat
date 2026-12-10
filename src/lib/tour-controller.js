// TourController: the "docent". Glues position → geofence → audio together.
import { GeofenceEngine } from './geo.js';
import { DevicePosition, SimulatedPosition } from './position.js';

export class TourController extends EventTarget {
  #source = null;
  #wakeLock = null;
  #introPlayed = false;
  #outroPlayed = false;

  constructor({ stops, route, intro, outro, guide, store, toAudioItem }) {
    super();
    this.stops = stops;
    this.route = route;
    this.intro = intro;
    this.outro = outro;
    this.guide = guide;
    this.store = store;
    this.toAudioItem = toAudioItem;
    this.fences = new GeofenceEngine(stops);

    this.mode = 'idle'; // idle | gps | demo
    this.fix = null;
    this.lastResult = null;
    this.gpsError = null;

    guide.addEventListener('ended', (e) => this.#onNarrationEnded(e.detail.item));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.active) this.#requestWakeLock();
    });
  }

  get active() {
    return this.mode !== 'idle';
  }

  /**
   * Start the walk. MUST be called from a click handler: it unlocks audio
   * playback so that later stops can start on their own.
   */
  async start({ demo = false } = {}) {
    this.stop();
    await this.guide.unlock();
    this.fences.reset();
    this.gpsError = null;
    this.mode = demo ? 'demo' : 'gps';

    if (demo) {
      this.#source = new SimulatedPosition({
        route: this.route,
        speed: this.store.state.settings.demoSpeed,
        onFix: (fix) => this.#onFix(fix),
        // Like a real visitor, the demo walker lingers while a story plays.
        shouldWait: () => this.guide.playing,
      });
    } else {
      this.#source = new DevicePosition({
        onFix: (fix) => this.#onFix(fix),
        onError: (err) => {
          this.gpsError = err;
          this.#emit('gps-error', { err });
        },
      });
    }

    if (!this.#introPlayed) {
      this.#introPlayed = true;
      this.guide.play(this.toAudioItem(this.intro));
    }
    this.#source.start();
    this.#requestWakeLock();
    this.#emit('mode');
  }

  stop() {
    this.#source?.stop();
    this.#source = null;
    this.mode = 'idle';
    this.fix = null;
    this.lastResult = null;
    this.#releaseWakeLock();
    this.#emit('mode');
  }

  /**
   * Demo only: teleport the simulated walker onto a stop. Clears the current
   * narration and the geofence memory so the arrival fires fresh.
   */
  jumpTo(stopId) {
    if (!(this.#source instanceof SimulatedPosition)) return;
    const idx = this.route.findIndex((p) => p.id === stopId);
    if (idx < 1) return;
    this.guide.stop();
    this.fences.reset();
    this.#source.jumpTo(idx);
  }

  setDemoSpeed(speed) {
    if (this.#source instanceof SimulatedPosition) this.#source.speed = speed;
  }

  #onFix(fix) {
    this.fix = fix;
    this.gpsError = null;
    const result = this.fences.update(fix);
    this.lastResult = result;

    for (const ev of result.events) {
      if (ev.type === 'enter') this.#onArrive(ev.stop, ev.distance);
      if (ev.type === 'exit') {
        this.guide.dequeue(ev.stop.id); // walked away before it got its turn
        this.#emit('leave', { stop: ev.stop });
      }
    }
    this.#emit('position', { fix, result });
  }

  #onArrive(stop, distance) {
    const { autoplay, vibrate } = this.store.state.settings;
    let outcome = 'manual';
    // Stories never interrupt each other: if the guide is mid-sentence (including
    // the welcome, which ends by pointing at stop 1), the new story waits its turn.
    if (autoplay) outcome = this.guide.enqueue(this.toAudioItem(stop));
    if (vibrate && navigator.vibrate) navigator.vibrate([120, 60, 120]);
    this.#emit('arrive', { stop, distance, outcome });
  }

  #onNarrationEnded(item) {
    if (!item) return;
    if (this.stops.some((s) => s.id === item.id)) {
      this.store.markVisited(item.id);
      const allDone = this.stops.every((s) => this.store.isVisited(s.id));
      if (allDone && !this.#outroPlayed && this.active) {
        this.#outroPlayed = true;
        this.guide.enqueue(this.toAudioItem(this.outro));
      }
    }
    this.#emit('progress');
  }

  async #requestWakeLock() {
    if (!this.store.state.settings.keepAwake || !('wakeLock' in navigator) || this.#wakeLock) return;
    try {
      this.#wakeLock = await navigator.wakeLock.request('screen');
      this.#wakeLock.addEventListener('release', () => (this.#wakeLock = null));
    } catch {
      /* denied / low battery: not critical */
    }
  }

  #releaseWakeLock() {
    this.#wakeLock?.release().catch(() => {});
    this.#wakeLock = null;
  }

  #emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}
