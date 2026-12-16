// View templates in the Automono design language: paper & ink, hairline rules,
// condensed uppercase labels, serif body, and monospace "film edge" codes.
import { html } from '../lib/html.js';
import { formatDistance, walkingMinutes } from '../lib/geo.js';
import { icons } from './icons.js';
import { logotype } from './logotype.js';

export const formatDuration = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const pad2 = (n) => String(n).padStart(2, '0');
const timecode = (s) => `${pad2(Math.floor(s / 60))}:${pad2(Math.floor(s % 60))}`;
const shortPlace = (address) => address.split(',')[0].replace(/\b(Street|Lane)\b/g, (m) => (m === 'Street' ? 'St' : 'Ln')).toUpperCase();
const PHOTO_CREDIT = 'PHOTO · WORLD STREET ART HUNTER / STREET ART CITIES';

/** Responsive <img> with a blurred inline placeholder while it loads. */
export const picture = (img, { alt, sizes = '100vw', eager = false, cls = '', style = '' } = {}) => html`
  <img class="${cls}" src="${img.thumb}" srcset="${img.srcset}" sizes="${sizes}" alt="${alt}"
    width="${img.width}" height="${img.height}" loading="${eager ? 'eager' : 'lazy'}" decoding="async"
    style="background-image:url('${img.lqip}');${style}" />`;

const stopState = (stop, ctx) => {
  if (ctx.playingId === stop.id) return { key: 'playing', label: 'Playing' };
  if (ctx.isVisited(stop.id)) return { key: 'visited', label: 'Heard ✓' };
  if (ctx.nextId === stop.id) return { key: 'next', label: 'Next stop' };
  return { key: 'idle', label: '' };
};

const sectionLabel = (label, edge) => html`
  <div class="section-label"><span class="label">${label}</span><span class="edge">${edge}</span></div>`;

/* ------------------------------------------------------------------ Home */

export const homeView = ({ meta, stops, hero, heroStop }) => {
  const minutes = walkingMinutes(meta.lengthMetres) + stops.length * 2;
  return html`
  <section class="hero">
    <div class="wrap hero-grid">
      <div>
        <p class="label">Self-guided audio tour</p>
        <!-- Lockup after the festival posters: stacked title | rule | solid figures. -->
        <h1 class="lockup">
          ${logotype({ cls: 'lockup-logo' })}
          <span class="visually-hidden">Frankston Street Art Walking Tours</span>
          <span class="lockup-rule" aria-hidden="true"></span>
          <span class="lockup-meta"><span>${stops.length}</span><span>Murals</span><span>${formatDistance(meta.lengthMetres)}</span></span>
        </h1>
        <p class="lede">Walk. Listen. Look up. As you reach each mural in Frankston's laneways, its story starts to play, like an audio guide in a&nbsp;gallery.</p>
        <div class="cta">
          <button type="button" class="btn" data-action="start-gps"><span><small>Begin at the library</small>Start the walk</span></button>
          <button type="button" class="btn btn--ghost" data-action="start-demo">Try a demo walk</button>
        </div>
        <p class="edge">≈ ${minutes} MIN ▸ FREE ▸ FROM THE LIBRARY</p>
      </div>

      <figure class="frame-figure">
        <a class="frame" href="#/stop/${heroStop.id}">
          ${picture(hero, { alt: `${heroStop.title} by ${heroStop.artist}`, eager: true, sizes: '(min-width: 900px) 50vw, 100vw' })}
          <span class="tag tag--left label">Stop ${pad2(heroStop.number)}</span>
          <span class="tag tag--right label">${heroStop.artist}</span>
        </a>
        <figcaption class="caption"><span class="edge">${shortPlace(heroStop.address)} ▸ ${heroStop.year}</span><span class="edge">${PHOTO_CREDIT}</span></figcaption>
      </figure>
    </div>
  </section>

  <div class="strip">
    <div class="wrap">
      <p class="h3">No guide to follow. No buttons to press.</p>
      <p class="edge">AUTO PLAY ● ON</p>
    </div>
  </div>

  <section class="section">
    <div class="wrap">
      ${sectionLabel('Process', '3 STEPS')}
      <h2 class="h2">Walk. Arrive. Listen.</h2>
      <div class="box steps">
        <div>
          <span class="num">01</span>
          <h3 class="h3">Walk</h3>
          <p>Start at the ${meta.start.name}, ${meta.start.address.split(',')[0]}. Tap Start and allow location access.</p>
        </div>
        <div>
          <span class="num">02</span>
          <h3 class="h3">Arrive</h3>
          <p>Come within about twenty metres of a mural and its story begins. Arrive mid-story? The next one waits its turn.</p>
        </div>
        <div>
          <span class="num">03</span>
          <h3 class="h3">Listen</h3>
          <p>Pocket the phone, headphones in. Every story has a transcript, and the walk works offline.</p>
        </div>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap">
      ${sectionLabel('The murals', `${stops.length} ON THE ROLL`)}
      <h2 class="h2">On the wall.</h2>
      <p class="lede">Fifteen walls from five festivals, painted by local, interstate and international&nbsp;artists.</p>
      ${stockGrid(stops.slice(0, 8), { isVisited: () => false })}
      <p class="more"><a class="btn btn--ghost" href="#/murals">All ${stops.length} murals</a></p>
    </div>
  </section>

  <section class="ink-band">
    <div class="wrap">
      <p class="label">The house rule</p>
      <p class="h-display">Eyes up. Phone&nbsp;down.</p>
      <p>The guide speaks when you arrive, so you can keep your eyes on the art. Some walls are in working car parks and laneways: mind the traffic.</p>
    </div>
  </section>

  ${footer()}`;
};

/* ------------------------------------------------------------------ Mural cards ("film stocks") */

export const stockGrid = (stops, ctx) => html`
  <div class="stocks">
    ${stops.map((stop) => {
      const state = stopState(stop, ctx);
      return html`
        <article class="stock stock--${state.key}">
          <a href="#/stop/${stop.id}" aria-label="Stop ${stop.number}: ${stop.title} by ${stop.artist}">
            <header><span class="stock-name">No.&nbsp;${pad2(stop.number)}</span><span class="stock-speed">${stop.year}</span></header>
            <div class="stock-media">
              ${picture(stop.photos[0], { alt: '', sizes: '(min-width: 960px) 25vw, 50vw' })}
              ${state.label ? html`<span class="tag tag--left label">${state.label}</span>` : ''}
            </div>
            <div class="body">
              <h3 class="h3">${stop.title}</h3>
              <p>${stop.artist}</p>
              <span class="edge">${shortPlace(stop.address)}${stop.duration ? ` ▸ ${formatDuration(stop.duration)}` : ''}</span>
            </div>
          </a>
        </article>`;
    })}
  </div>`;

export const muralsView = ({ stops, ctx, meta }) => html`
  <section class="page">
    <div class="wrap">
      ${sectionLabel('The murals', `ROLL 01 ▸ ${stops.length} EXP`)}
      <h1 class="h1">On the wall.</h1>
      <p class="lede">${stops.length} stops, about ${formatDistance(meta.lengthMetres)} on foot, and around ${walkingMinutes(meta.lengthMetres) + stops.length * 2} minutes with every story.</p>
      ${stockGrid(stops, ctx)}
    </div>
  </section>
  ${footer()}`;

/* ------------------------------------------------------------------ Stop detail */

export const stopView = ({ stop, prev, next, total, ctx }) => {
  const playing = ctx.playingId === stop.id;
  return html`
  <article class="stop" data-stop="${stop.id}">
    <div class="band band--sub">
      <a class="label" href="#/murals">${icons.chevronLeft()} All murals</a>
      <span class="edge">STOP ${pad2(stop.number)} / ${pad2(total)}</span>
    </div>

    <figure class="gallery-figure">
      <div class="gallery" role="region" aria-label="Photos of ${stop.title}" tabindex="0">
        ${stop.photos.map(
          (img, i) => html`
            <div class="gallery-item">
              ${picture(img, { alt: i === 0 ? `${stop.title} by ${stop.artist}` : `${stop.title}, view ${i + 1}`, eager: i === 0 })}
              <span class="frame-no">▸ ${stop.number}${String.fromCharCode(65 + i)}</span>
            </div>`,
        )}
      </div>
      <figcaption class="wrap caption">
        <span class="edge">${stop.photos.length > 1 ? `${stop.photos.length} FRAMES ◂ SWIPE ▸` : '1 FRAME'}</span>
        <span class="edge">${PHOTO_CREDIT}</span>
      </figcaption>
    </figure>

    <div class="wrap stop-grid">
      <div>
        <p class="label">${stop.festival}</p>
        <h1 class="h1">${stop.title}</h1>
        <p class="lede">${stop.artist}${stop.artistHandle ? html` <span class="handle">${stop.artistHandle}</span>` : ''}</p>
        <p class="edge live-distance" data-distance-for="${stop.id}" hidden></p>

        <div class="cta">
          <button type="button" class="btn" data-action="play-stop" data-id="${stop.id}" aria-pressed="${playing}">
            ${playing ? icons.pause() : icons.play()}
            <span class="btn-text"><small>${stop.duration ? `Story · ${formatDuration(stop.duration)}` : 'Story'}</small><span data-label>${playing ? 'Pause' : 'Play'}</span></span>
          </button>
          <a class="btn btn--ghost" href="#/tour?focus=${stop.id}">${icons.pin()} On the map</a>
        </div>

        <div class="faq">
          <details open>
            <summary>Transcript</summary>
            <p class="transcript">${stop.narration}</p>
          </details>
        </div>
      </div>

      <aside>
        <div class="box">
          <div class="band"><span class="label">In brief</span><span class="edge">No. ${pad2(stop.number)}</span></div>
          <p class="box-body">${stop.blurb}</p>
        </div>
        <table class="facts">
          <tr><th scope="row">Where</th><td>${stop.address}, Frankston</td></tr>
          <tr><th scope="row">Painted</th><td>${stop.year}, ${stop.festival}</td></tr>
          <tr><th scope="row">Artist</th><td>${stop.artist}</td></tr>
          <tr><th scope="row">Source</th><td><a href="${stop.sourceUrl}" rel="noopener" target="_blank">Street Art Cities</a></td></tr>
        </table>
      </aside>
    </div>

    <nav class="wrap pager" aria-label="Other stops">
      ${prev ? html`<a href="#/stop/${prev.id}"><span class="edge">◂ STOP ${pad2(prev.number)}</span><span class="h3">${prev.title}</span></a>` : html`<span></span>`}
      ${next ? html`<a class="pager-next" href="#/stop/${next.id}"><span class="edge">STOP ${pad2(next.number)} ▸</span><span class="h3">${next.title}</span></a>` : ''}
    </nav>
  </article>
  ${footer()}`;
};

/* ------------------------------------------------------------------ Tour / map */

export const tourView = ({ stops, ctx, mode, settings }) => html`
  <div class="tour">
    <div class="map-wrap">
      <div id="map" class="map" role="application" aria-label="Map of the walking route and murals"></div>
      <button type="button" class="map-btn" data-action="recenter" aria-label="Centre map on my position">${icons.crosshair()}</button>
    </div>

    <div class="panel">
      <div data-region="status">${statusBlock({ mode, ctx })}</div>
      <div data-region="next"></div>

      ${mode === 'idle'
        ? html`<div class="cta">
            <button type="button" class="btn" data-action="start-gps"><span><small>Begin at the library</small>Start the walk</span></button>
            <button type="button" class="btn btn--ghost" data-action="start-demo">Demo walk</button>
          </div>`
        : html`<div class="controls">
            ${mode === 'demo'
              ? html`<label class="select-field"><span class="label">Pace</span>
                  <select data-action="demo-speed">
                    ${[[1, '1× real time'], [4, '4×'], [8, '8×'], [16, '16×']].map(
                      ([v, l]) => html`<option value="${v}" ${settings.demoSpeed === v ? 'selected' : ''}>${l}</option>`,
                    )}
                  </select></label>
                <button type="button" class="btn btn--sm" data-action="demo-skip">${icons.skip()} Next mural</button>`
              : ''}
            <button type="button" class="btn btn--sm btn--ghost" data-action="end-tour">${icons.stop()} End walk</button>
          </div>`}

      <div data-region="progress">${progressBlock(stops, ctx)}</div>
      <ol class="stop-list" data-region="list">${stopList(stops, ctx)}</ol>
    </div>
  </div>`;

export const statusBlock = ({ mode, ctx, native = false }) => {
  if (mode === 'idle') {
    return html`<div class="status"><span class="label">Not started</span><span class="edge">START ▸ ${ctx.start.name.toUpperCase()}</span></div>`;
  }
  if (ctx.gpsError) {
    const denied = ctx.gpsError.code === 1;
    return html`<div class="notice" role="status">
      <div class="band"><span class="label">${denied ? 'Location blocked' : 'No signal'}</span><span class="edge">GPS ○ OFF</span></div>
      <p>${
        denied
          ? native
            ? html`The tour needs your location to play each story as you arrive. Choose <b>Always</b> or <b>While using</b>. <button type="button" class="text-btn" data-action="open-settings">OPEN SETTINGS ▸</button>`
            : 'Allow location access in your browser settings so stories play as you arrive, or try the demo walk.'
          : 'Still looking for a GPS signal. Open sky helps.'
      }</p>
    </div>`;
  }
  if (!ctx.fix) return html`<div class="status"><span class="label">Finding you…</span><span class="edge blink">GPS ◐ SEARCHING</span></div>`;
  return html`<div class="status">
    <span class="label">${mode === 'demo' ? 'Demo walk' : 'Live'}</span>
    <span class="edge">${mode === 'gps' ? `GPS ● ±${Math.round(ctx.fix.accuracy)} M` : 'SIMULATED ● ON'}${ctx.ignored ? ' ▸ WEAK SIGNAL' : ''}</span>
  </div>`;
};

export const nextBlock = ({ stop, distanceM, bearingDeg, compass, inside }) =>
  !stop
    ? html`<div class="box next"><div class="band"><span class="label">Roll complete</span><span class="edge">15 / 15</span></div>
        <p class="box-body">You've heard every mural. Thanks for walking.</p></div>`
    : html`
  <a class="box next" href="#/stop/${stop.id}">
    <div class="band">
      <span class="label">${inside ? 'You are here' : 'Next stop'} · No. ${pad2(stop.number)}</span>
      <span class="edge">${Number.isFinite(distanceM) ? `${formatDistance(distanceM).toUpperCase()} ▸ ${compass.toUpperCase()}` : '—'}</span>
    </div>
    <div class="next-body">
      ${picture(stop.photos[0], { alt: '', sizes: '96px', cls: 'next-thumb' })}
      <span class="next-text">
        <span class="h3">${stop.title}</span>
        <span class="muted">${stop.artist}</span>
      </span>
      ${Number.isFinite(distanceM)
        ? html`<span class="compass" style="--bearing:${Math.round(bearingDeg)}deg" aria-label="Direction: ${compass}">${icons.arrow()}</span>`
        : ''}
    </div>
  </a>`;

/** Progress as a strip of film frames: one per mural. */
export const progressBlock = (stops, ctx) => {
  const heard = stops.filter((s) => ctx.isVisited(s.id)).length;
  return html`
    <div class="progress">
      <div class="progress-head">
        <span class="label">Heard</span>
        <span class="edge">${pad2(heard)} / ${pad2(stops.length)} EXP
          ${heard ? html` ▸ <button type="button" class="text-btn" data-action="reset-progress">RESET</button>` : ''}</span>
      </div>
      <ol class="frames" role="progressbar" aria-valuemin="0" aria-valuemax="${stops.length}" aria-valuenow="${heard}" aria-label="Murals heard">
        ${stops.map((s) => html`<li class="${ctx.isVisited(s.id) ? 'is-on' : ''} ${ctx.playingId === s.id ? 'is-playing' : ''}"></li>`)}
      </ol>
    </div>`;
};

export const stopList = (stops, ctx) =>
  stops.map((stop) => {
    const state = stopState(stop, ctx);
    const d = ctx.distances?.get(stop.id);
    return html`
      <li class="stop-row stop-row--${state.key}">
        <span class="fsaw-pin fsaw-pin--${state.key}" aria-hidden="true">${state.key === 'visited' ? '✓' : pad2(stop.number)}</span>
        <a href="#/stop/${stop.id}">
          <span class="stop-row-title">${stop.title}</span>
          <span class="muted">${stop.artist}</span>
        </a>
        <span class="stop-row-meta edge">
          ${state.label ? html`<b>${state.label.toUpperCase()}</b>` : ''}
          ${Number.isFinite(d) ? formatDistance(d).toUpperCase() : ''}
        </span>
        ${ctx.mode === 'demo' ? html`<button type="button" class="text-btn" data-action="demo-jump" data-id="${stop.id}" aria-label="Walk to ${stop.title}">GO ▸</button>` : ''}
      </li>`;
  });

/* ------------------------------------------------------------------ About */

export const aboutView = ({ settings, offline, native = false, narratedBy = 'a text-to-speech voice' }) => html`
  <section class="page">
    <div class="wrap">
      ${sectionLabel('About', 'PROOF OF CONCEPT')}
      <h1 class="h1">A gallery guide for the street.</h1>
      <p class="lede">An audio walking tour for the Frankston Street Art Festival. Every mural tells its own story the moment you&nbsp;arrive.</p>

      <div class="split about-split">
        <div>
          ${sectionLabel('Settings', 'ON / OFF')}
          <form class="settings" data-region="settings">
            ${[
              ['autoplay', 'Play stories on arrival', 'Turn off to get a notice instead, then tap to listen.'],
              ['vibrate', native ? 'Haptics on arrival' : 'Vibrate on arrival', native ? 'A double tap when you reach a mural.' : 'A short buzz when you reach a mural (Android).'],
              ['keepAwake', 'Keep the screen on', native ? 'Optional: the app keeps guiding you with the screen locked.' : 'Browsers stop sharing location when the screen locks.'],
            ].map(
              ([key, label, help]) => html`
                <label class="check">
                  <input type="checkbox" name="${key}" ${settings[key] ? 'checked' : ''} />
                  <span class="check-box" aria-hidden="true"></span>
                  <span><span class="h3">${label}</span><span class="muted">${help}</span></span>
                </label>`,
            )}
          </form>

          ${
            native
              ? html`${sectionLabel('Offline', 'ON BOARD')}
                  <p>All fifteen stories and photographs are inside the app. Only the street map needs data, and tiles you've seen are kept.</p>`
              : html`${sectionLabel('Offline', 'APPROX. 16 MB')}
                  <p>Save all the narration and photos to your phone before you set out, and the walk works without mobile data.</p>
                  <p><button type="button" class="btn btn--ghost" data-action="precache">${icons.offline()} Save for offline</button></p>
                  <p class="edge" data-region="offline">${offline}</p>`
          }
        </div>

        <div class="prose">
          ${sectionLabel('Credits', 'TECHNICAL DATA')}
          <div class="faq">
            <details open>
              <summary>The murals</summary>
              <p>By the artists named on each stop, commissioned through Frankston City Council's Big Picture Fest, now the Frankston Street Art Festival.</p>
            </details>
            <details>
              <summary>The photographs</summary>
              <p>By World Street Art Hunter, via <a href="https://streetartcities.com/cities/frankston-vic" rel="noopener" target="_blank">Street Art Cities</a>. Used here for a non-commercial demo. Seek permission before any public release.</p>
            </details>
            <details>
              <summary>The narration</summary>
              <p>Written by an AI language model from published festival, council and artist descriptions, and voiced by ${narratedBy}. Not reviewed by the artists or the council. Descriptions of the artworks are interpretive.</p>
            </details>
            <details>
              <summary>The map</summary>
              <p>Map data © OpenStreetMap contributors.</p>
            </details>
            <details>
              <summary>Tips for the walk</summary>
              <p>Use headphones and keep the screen on. Thompson Lane and the Station Street car park have several murals close together: their stories queue and play one after another.</p>
            </details>
          </div>
          <p class="muted">Not an official Frankston City Council product.</p>
        </div>
      </div>
    </div>
  </section>
  ${footer()}`;

/* ------------------------------------------------------------------ Footer */

const footer = () => html`
  <footer class="site-footer">
    <div class="wrap">
      <nav aria-label="Footer">
        <a href="#/murals">Murals</a>
        <a href="#/tour">Map</a>
        <a href="#/about">About</a>
      </nav>
      <p class="edge">FRANKSTON VIC 3199 ▸ BUNURONG COUNTRY ▸ ROLL 01</p>
      <small>A proof of concept. Murals © their artists. Photos © World Street Art Hunter.</small>
    </div>
  </footer>`;

/* ------------------------------------------------------------------ Player */

export const playerView = ({ item, playing, queue }) => html`
  <div class="wrap player-inner">
    ${item?.thumb ? html`<img class="player-thumb" src="${item.thumb}" alt="" width="48" height="48" />` : html`<span class="player-thumb player-thumb--icon">${icons.headphones()}</span>`}
    <div class="player-meta">
      ${item?.href ? html`<a class="player-title" href="${item.href}">${item.title}</a>` : html`<span class="player-title">${item?.title ?? ''}</span>`}
      <span class="edge"><span data-timecode>00:00</span>${queue.length ? ` ▸ ${queue.length} UP NEXT` : ''} ▸ ${String(item?.artist ?? '').toUpperCase()}</span>
      <input type="range" class="scrub" data-action="seek" min="0" max="100" step="0.1" value="0" aria-label="Narration position" />
    </div>
    <div class="player-controls">
      <button type="button" class="icon-btn" data-action="back10" aria-label="Back 10 seconds">${icons.back10()}</button>
      <button type="button" class="icon-btn icon-btn--primary" data-action="toggle" aria-label="${playing ? 'Pause' : 'Play'}">${playing ? icons.pause() : icons.play()}</button>
      ${queue.length ? html`<button type="button" class="icon-btn" data-action="skip" aria-label="Skip to next story">${icons.skip()}</button>` : ''}
    </div>
  </div>`;

export const formatTimecode = (current, total) => `${timecode(current)} / ${timecode(total)}`;

/* ------------------------------------------------------------------ Toast */

export const toastView = ({ tone = 'info', title, edge = '', body, actions = [] }) => html`
  <aside class="toast toast--${tone}" role="status">
    <div class="band">
      <span class="label">${title}</span>
      <span class="toast-end"><span class="edge">${edge}</span>
        <button class="toast-close" type="button" data-action="dismiss" aria-label="Close">×</button></span>
    </div>
    <p>${body}
      ${actions.map((a) => html` <a class="toast-link" href="${a.href ?? '#'}" data-action="${a.action ?? ''}" data-id="${a.id ?? ''}">${a.label}</a>`)}
    </p>
  </aside>`;

/* ------------------------------------------------------------------ Tab bar (app navigation) */

const tabs = [
  ['', 'Walk', 'walk'],
  ['tour', 'Map', 'pin'],
  ['murals', 'Murals', 'grid'],
  ['about', 'About', 'info'],
];

export const tabBar = () => html`
  ${tabs.map(
    ([route, label, icon]) => html`
      <a class="tab" href="#/${route}" data-nav="${route || 'home'}">
        ${icons[icon]()}
        <span>${label}</span>
      </a>`,
  )}`;
