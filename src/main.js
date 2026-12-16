import './styles/main.css';

import { stops, route, meta, stopById, nextStop, imageSet, audioSrc } from './data/tour.js';
import { AudioGuide } from './lib/audio-guide.js';
import { Store } from './lib/store.js';
import { TourController } from './lib/tour-controller.js';
import { bearing, compassPoint } from './lib/geo.js';
import { toString } from './lib/html.js';
import * as V from './ui/views.js';
import { icons } from './ui/icons.js';
import { logotype, LOGO_NAME } from './ui/logotype.js';
import { isNative, initShell, openAppSettings } from './native/bridge.js';

const $ = (sel, root = document) => root.querySelector(sel);
const main = $('#main');
const playerEl = $('#player');
const toastsEl = $('#toasts');
$('#tabbar').innerHTML = toString(V.tabBar());
$('.wordmark').innerHTML = toString(logotype());

/** App layout: always inside the native app; in the browser, on phone-width screens. */
const phone = matchMedia('(max-width: 759px)');
const setLayout = () => document.documentElement.classList.toggle('is-app', isNative || phone.matches);
setLayout();
phone.addEventListener('change', setLayout);

/* ---------------------------------------------------------------- services */

const store = new Store();
const guide = new AudioGuide({ resolveSrc: (item) => audioSrc(item.id) });

/** Map a stop (or intro/outro) to what the audio player + lock screen need. */
const toAudioItem = (item) => {
  const stop = stopById(item.id);
  return stop
    ? { id: stop.id, title: stop.title, artist: stop.artist, thumb: stop.photos[0].thumb, artwork: stop.photos[0].thumb, href: `#/stop/${stop.id}` }
    : { id: item.id, title: item.title, artist: LOGO_NAME, thumb: null, artwork: null, href: null };
};

const tour = new TourController({ stops, route, intro: meta.intro, outro: meta.outro, guide, store, toAudioItem });

/** Shared view context: what's playing, what's next, live distances. */
const ctx = () => ({
  isVisited: (id) => store.isVisited(id),
  playingId: guide.current?.id ?? null,
  nextId: nextStop((id) => store.isVisited(id), lastArrivedId)?.id ?? null,
  distances: tour.lastResult?.distances ?? null,
  fix: tour.fix,
  ignored: tour.lastResult?.ignored,
  gpsError: tour.gpsError,
  mode: tour.mode,
  start: meta.start,
});
let lastArrivedId = null;

/* ---------------------------------------------------------------- router */

let current = { name: null, cleanup: null };

const routes = {
  '': () => mount('home', V.homeView({ meta, stops, hero: imageSet('hard-thirteen-0'), heroStop: stopById('hard-thirteen') })),
  murals: () => mount('murals', V.muralsView({ stops, ctx: ctx(), meta })),
  about: () => mount('about', V.aboutView({ settings: store.state.settings, offline: '', native: isNative, narratedBy: meta.narratedBy })),
  stop: (id) => {
    const stop = stopById(id);
    if (!stop) return navigate('#/murals');
    const i = stops.indexOf(stop);
    mount('stop', V.stopView({ stop, prev: stops[i - 1], next: stops[i + 1], total: stops.length, ctx: ctx() }));
    updateLiveDistance();
  },
  tour: (_, params) => {
    mount('tour', V.tourView({ stops, ctx: ctx(), mode: tour.mode, settings: store.state.settings }));
    return mountMap(params.get('focus'));
  },
};

function parseHash() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [name = '', arg] = path.split('/');
  return { name, arg, params: new URLSearchParams(query) };
}

async function render() {
  const { name, arg, params } = parseHash();
  current.cleanup?.();
  const route = { name, cleanup: null };
  current = route;
  const handler = routes[name] ?? routes[''];
  const cleanup = (await handler(arg, params)) ?? null;
  // Another render may have started while this one awaited (e.g. lazy map).
  if (current === route) route.cleanup = cleanup;
  else cleanup?.();
  const section = name === 'stop' ? 'murals' : routes[name] ? name || 'home' : 'home';
  document.querySelectorAll('[data-nav]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.nav === section));
}

function mount(name, view) {
  main.innerHTML = toString(view);
  main.dataset.view = name;
  window.scrollTo({ top: 0 });
  // Move focus for screen-reader users on navigation (not on first load).
  if (render.count++) main.focus({ preventScroll: true });
}
render.count = 0;

const navigate = (hash) => {
  if (location.hash === hash) render();
  else location.hash = hash;
};

window.addEventListener('hashchange', render);

/* ---------------------------------------------------------------- map (lazy) */

let map = null;
async function mountMap(focusId) {
  const el = $('#map');
  const { TourMap } = await import('./lib/tour-map.js'); // keep Leaflet out of the first load
  if (!el?.isConnected) return null; // view was replaced while loading
  map = new TourMap(el, { stops, route, onSelect: (stop) => navigate(`#/stop/${stop.id}`) });
  refreshMapStates();
  if (tour.fix) map.setPosition(tour.fix);
  const focus = focusId && stopById(focusId);
  if (focus) map.focus(focus);
  refreshTourPanel();
  const instance = map;
  return () => {
    instance.destroy();
    if (map === instance) map = null;
  };
}

function refreshMapStates() {
  if (!map) return;
  const c = ctx();
  for (const s of stops) {
    map.setStopState(s.id, c.playingId === s.id ? 'playing' : c.isVisited(s.id) ? 'visited' : c.nextId === s.id ? 'next' : 'idle');
  }
}

/* ---------------------------------------------------------------- live updates */

function refreshTourPanel() {
  if (current.name !== 'tour') return;
  const c = ctx();
  const region = (r) => main.querySelector(`[data-region="${r}"]`);
  region('status').innerHTML = toString(V.statusBlock({ mode: tour.mode, ctx: c, native: isNative }));
  region('progress').innerHTML = toString(V.progressBlock(stops, c));
  region('list').innerHTML = toString(V.stopList(stops, c));

  const inside = [...tour.fences.inside].map(stopById).find(Boolean);
  const target = inside ?? stopById(c.nextId);
  const d = target && c.fix ? c.distances?.get(target.id) : NaN;
  const brg = target && c.fix ? bearing(c.fix, target) : 0;
  region('next').innerHTML = toString(
    V.nextBlock({ stop: target, distanceM: d, bearingDeg: brg, compass: compassPoint(brg), inside: !!inside }),
  );
  refreshMapStates();
}

function updateLiveDistance() {
  const el = main.querySelector('[data-distance-for]');
  if (!el) return;
  const d = tour.lastResult?.distances.get(el.dataset.distanceFor);
  el.hidden = !Number.isFinite(d);
  if (Number.isFinite(d)) {
    const s = stopById(el.dataset.distanceFor);
    el.textContent = d < 25 ? '● YOU ARE HERE' : `${Math.round(d)} M ▸ ${compassPoint(bearing(tour.fix, s)).toUpperCase()}`;
  }
}

function refreshPlayer() {
  const item = guide.current;
  playerEl.hidden = !item;
  document.body.classList.toggle('has-player', !!item);
  if (!item) return (playerEl.innerHTML = '');
  playerEl.innerHTML = toString(V.playerView({ item, playing: guide.playing, queue: guide.queue }));
  refreshProgress();
}

function refreshProgress() {
  const tc = playerEl.querySelector('[data-timecode]');
  if (tc) tc.textContent = V.formatTimecode(guide.currentTime, guide.duration);
  const scrub = playerEl.querySelector('.scrub');
  if (!scrub || scrub.matches(':active')) return;
  const pct = guide.duration ? (guide.currentTime / guide.duration) * 100 : 0;
  scrub.value = pct;
  scrub.style.setProperty('--pct', `${pct}%`);
}

/** Keep the stop page's play button in sync with the player. */
function refreshStopButton() {
  const btn = main.querySelector('[data-action="play-stop"]');
  if (!btn) return;
  const on = guide.current?.id === btn.dataset.id && guide.playing;
  btn.setAttribute('aria-pressed', on);
  btn.querySelector('[data-label]').textContent = on ? 'Pause' : 'Play';
  btn.querySelector('svg').outerHTML = toString(on ? icons.pause() : icons.play());
}

/* ---------------------------------------------------------------- toasts */

function toast(opts, ms = 6000) {
  const wrap = document.createElement('div');
  wrap.innerHTML = toString(V.toastView(opts));
  const el = wrap.firstElementChild;
  toastsEl.prepend(el);
  while (toastsEl.children.length > 1) toastsEl.lastElementChild.remove();
  const timer = setTimeout(() => el.remove(), ms);
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-action="dismiss"]')) {
      clearTimeout(timer);
      el.remove();
    }
  });
}

/* ---------------------------------------------------------------- events: engine → UI */

tour.addEventListener('position', ({ detail }) => {
  map?.setPosition(detail.fix);
  refreshTourPanel();
  updateLiveDistance();
});
tour.addEventListener('mode', () => current.name === 'tour' && render());
tour.addEventListener('gps-error', refreshTourPanel);
tour.addEventListener('progress', () => {
  refreshTourPanel();
  if (current.name === 'murals') render();
});
tour.addEventListener('arrive', ({ detail: { stop, outcome } }) => {
  if (outcome === 'revisit') return; // walking back past a heard mural: not progress
  lastArrivedId = stop.id;
  const messages = {
    playing: ['Arrived', `${stop.title}, by ${stop.artist}. Your guide is speaking.`],
    queued: ['Up next', `${stop.title}. It plays when the current story finishes.`],
    duplicate: null,
    revisit: null, // already heard: no toast, no replay
    manual: ['Arrived', `${stop.title}, by ${stop.artist}.`],
  };
  const m = messages[outcome];
  if (m) {
    toast({
      title: m[0],
      edge: `STOP ${String(stop.number).padStart(2, '0')}`,
      body: m[1],
      actions: [
        { label: 'View mural', href: `#/stop/${stop.id}` },
        ...(outcome === 'manual' ? [{ label: 'Play', action: 'play-stop', id: stop.id }] : []),
      ],
    });
  }
  refreshTourPanel();
});

guide.addEventListener('change', () => {
  refreshPlayer();
  refreshTourPanel();
  refreshStopButton();
});
for (const ev of ['state', 'queue']) {
  guide.addEventListener(ev, () => {
    refreshPlayer();
    refreshStopButton();
  });
}
guide.addEventListener('progress', refreshProgress);
guide.addEventListener('blocked', ({ detail }) =>
  toast({ tone: 'alert', title: 'Tap to listen', edge: 'PAUSED', body: `Your browser paused “${detail.item.title}”.`, actions: [{ label: 'Play', action: 'toggle' }] }),
);
guide.addEventListener('error', ({ detail }) =>
  toast({ tone: 'alert', title: 'Audio unavailable', edge: 'ERROR', body: `We couldn't load the story for “${detail.item.title}”. Check your connection.` }),
);
store.addEventListener('change', refreshTourPanel);

/* ---------------------------------------------------------------- events: UI → engine */

const actions = {
  'start-gps': async () => {
    if (!isNative && !('geolocation' in navigator)) {
      return toast({ tone: 'alert', title: 'No location support', edge: 'GPS ○ OFF', body: 'This browser can’t share your location. Try the demo walk instead.' });
    }
    await tour.start({ demo: false });
    navigate('#/tour');
  },
  'start-demo': async () => {
    await tour.start({ demo: true });
    navigate('#/tour');
  },
  'end-tour': () => {
    tour.stop();
    guide.stop();
  },
  'demo-speed': (el) => {
    const speed = Number(el.value);
    store.setSetting('demoSpeed', speed);
    tour.setDemoSpeed(speed);
  },
  'demo-skip': () => {
    // A story is already waiting (dense cluster)? Play it. Otherwise walk on.
    if (guide.queue.length) return guide.play(guide.queue[0]);
    const after = guide.current && stopById(guide.current.id) ? guide.current.id : lastArrivedId;
    const next = nextStop((id) => store.isVisited(id) || id === after, after);
    if (next) tour.jumpTo(next.id);
  },
  'demo-jump': (el) => tour.jumpTo(el.dataset.id),
  'play-stop': async (el) => {
    const id = el.dataset.id;
    await guide.unlock();
    if (guide.current?.id === id) guide.toggle();
    else guide.play(toAudioItem(stopById(id)));
  },
  'open-settings': () => openAppSettings(),
  toggle: () => guide.toggle(),
  back10: () => guide.seekBy(-10),
  skip: () => guide.play(guide.queue[0]),
  recenter: () => map?.recenter(),
  'reset-progress': () => {
    if (confirm('Reset your progress? Murals you have heard will be marked as unheard.')) store.resetProgress();
  },
  precache: async (el) => {
    const status = main.querySelector('[data-region="offline"]');
    el.disabled = true;
    try {
      status.textContent = 'DEVELOPING…';
      const res = await precacheAll((done, total) => (status.textContent = `DEVELOPING ▸ ${done} / ${total}`));
      status.textContent = `● SAVED ▸ ${res} FILES ▸ READY OFFLINE`;
    } catch (err) {
      status.textContent = `○ NOT SAVED ▸ ${err.message.toUpperCase()}`;
    } finally {
      el.disabled = false;
    }
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'SELECT' || el.dataset.action === 'seek' || el.dataset.action === 'dismiss') return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  e.preventDefault();
  fn(el);
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.action === 'demo-speed') actions['demo-speed'](el);
  if (el.closest('[data-region="settings"]')) store.setSetting(el.name, el.checked);
});

playerEl.addEventListener('input', (e) => {
  if (e.target.dataset.action !== 'seek') return;
  guide.seekTo((Number(e.target.value) / 100) * guide.duration);
  e.target.style.setProperty('--pct', `${e.target.value}%`);
});

/* ---------------------------------------------------------------- offline */

async function precacheAll(onProgress) {
  if (!('caches' in window)) throw new Error('not supported by this browser');
  const res = await fetch('/precache-manifest.json');
  if (!res.ok) throw new Error('offline manifest not found; run a production build');
  const { version, files } = await res.json();
  const cache = await caches.open(`fsaw-${version}`);
  let done = 0;
  for (const file of files) {
    await cache.add(file).catch(() => {});
    onProgress(++done, files.length);
  }
  return done;
}

// The app ships every file inside the bundle; only the website needs a service worker.
if (!isNative && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

render();

initShell({
  // Android back button: walk back through screens; at the root, send the app to
  // the background (the walk keeps guiding) instead of closing it.
  onBack: (canGoBack) => {
    if (!location.hash || location.hash === '#/') return false;
    if (canGoBack) history.back();
    else navigate('#/');
    return true;
  },
});
