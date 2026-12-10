// AudioGuide: one <audio> element for the whole session.
//
// Mobile browsers only allow audio to start without a tap if the element has
// already been "unlocked" by a user gesture. We unlock a single element when
// the walker taps "Start the walk" and reuse it for every stop, which lets
// later location-triggered narration play automatically.

const SILENCE = `${import.meta.env?.BASE_URL ?? '/'}audio/silence.mp3`;

export class AudioGuide extends EventTarget {
  #audio = new Audio();
  #queue = [];
  #current = null;
  #unlocked = false;
  #hold = false;

  constructor({ resolveSrc }) {
    super();
    this.resolveSrc = resolveSrc;
    const a = this.#audio;
    a.preload = 'auto';
    a.addEventListener('ended', () => this.#onEnded());
    a.addEventListener('timeupdate', () => this.#emit('progress'));
    a.addEventListener('play', () => this.#emit('state'));
    a.addEventListener('pause', () => this.#emit('state'));
    a.addEventListener('error', () => {
      if (this.#current) this.#emit('error', { item: this.#current });
    });
    this.#setupMediaSession();
  }

  get current() { return this.#current; }
  get queue() { return [...this.#queue]; }
  get playing() { return !!this.#current && !this.#audio.paused; }
  get unlocked() { return this.#unlocked; }
  get currentTime() { return this.#audio.currentTime || 0; }
  get duration() { return Number.isFinite(this.#audio.duration) ? this.#audio.duration : 0; }

  /** Must be called from inside a user gesture (click/tap). */
  async unlock() {
    if (this.#unlocked) return true;
    try {
      this.#audio.src = SILENCE;
      await this.#audio.play();
      this.#audio.pause();
      this.#unlocked = true;
    } catch {
      this.#unlocked = false;
    }
    return this.#unlocked;
  }

  /**
   * Hold the audio session open between stories by looping silence while idle.
   * iOS deactivates an app's audio session once playback stops, and a locked,
   * backgrounded app may then be refused when the next story tries to start.
   * Holding is invisible to the rest of the app: `current` stays null and
   * `playing` stays false while only silence is looping.
   */
  setHold(on) {
    this.#hold = on;
    if (this.#current) return;
    if (on) this.#idle();
    else {
      this.#audio.loop = false;
      this.#audio.pause();
    }
  }

  /** Play an item now, interrupting whatever is playing. item: {id, title, artist, artwork} */
  async play(item) {
    this.#queue = this.#queue.filter((q) => q.id !== item.id);
    this.#current = item;
    this.#audio.loop = false;
    this.#audio.src = this.resolveSrc(item);
    this.#updateMediaMetadata(item);
    this.#emit('change', { item });
    try {
      await this.#audio.play();
      return true;
    } catch (err) {
      // Autoplay blocked (e.g. page reloaded without a fresh tap).
      this.#emit('blocked', { item, err });
      return false;
    }
  }

  /** Play now if idle, otherwise queue after the current narration. */
  enqueue(item) {
    if (this.#current?.id === item.id || this.#queue.some((q) => q.id === item.id)) return 'duplicate';
    if (!this.playing) {
      this.play(item);
      return 'playing';
    }
    this.#queue.push(item);
    this.#emit('queue');
    return 'queued';
  }

  /** Remove a queued item, e.g. when the walker has wandered off. */
  dequeue(id) {
    const before = this.#queue.length;
    this.#queue = this.#queue.filter((q) => q.id !== id);
    if (before !== this.#queue.length) this.#emit('queue');
  }

  toggle() {
    if (!this.#current) return;
    this.#audio.paused ? this.#audio.play().catch(() => {}) : this.#audio.pause();
  }

  pause() { this.#audio.pause(); }

  seekBy(seconds) {
    if (!this.#current) return;
    this.#audio.currentTime = Math.max(0, Math.min(this.duration, this.currentTime + seconds));
  }

  seekTo(seconds) {
    if (this.#current) this.#audio.currentTime = seconds;
  }

  stop() {
    this.#audio.pause();
    this.#current = null;
    this.#queue = [];
    this.#emit('change', { item: null });
    this.#idle();
  }

  #onEnded() {
    const finished = this.#current;
    this.#emit('ended', { item: finished });
    const next = this.#queue.shift();
    if (next) this.play(next);
    else {
      this.#current = null;
      this.#emit('change', { item: null });
      this.#idle();
    }
  }

  /** Nothing left to say. While holding, keep the session alive with silence. */
  #idle() {
    if (!this.#hold || !this.#unlocked) return;
    this.#audio.loop = true;
    this.#audio.src = SILENCE;
    this.#audio.play().catch(() => {});
    if ('mediaSession' in navigator && 'MediaMetadata' in window) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: 'Walk in progress', artist: 'The next story plays as you arrive', album: 'Frankston Street Art Walking Tours' });
    }
  }

  #emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  #setupMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const handlers = {
      play: () => this.#audio.play(),
      pause: () => this.#audio.pause(),
      seekbackward: () => this.seekBy(-10),
      seekforward: () => this.seekBy(10),
      stop: () => this.stop(),
    };
    for (const [action, fn] of Object.entries(handlers)) {
      try { ms.setActionHandler(action, fn); } catch { /* unsupported action */ }
    }
  }

  #updateMediaMetadata(item) {
    if (!('mediaSession' in navigator) || !('MediaMetadata' in window)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: item.title,
      artist: item.artist ?? '',
      album: 'Frankston Street Art Walking Tours',
      artwork: item.artwork ? [{ src: item.artwork, sizes: '640x640', type: 'image/webp' }] : [],
    });
  }
}
