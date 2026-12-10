// View templates. Pure functions of data → HTML (escaped via html``).
import { html } from '../lib/html.js';
import { formatDistance, walkingMinutes } from '../lib/geo.js';
import { icons } from './icons.js';

export const formatDuration = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

const PHOTO_CREDIT = 'Photo: World Street Art Hunter via Street Art Cities';

/** Responsive <img> with a blurred inline placeholder while it loads. */
export const picture = (img, { alt, sizes = '100vw', eager = false, cls = '' } = {}) => html`
  <img class="${cls}" src="${img.thumb}" srcset="${img.srcset}" sizes="${sizes}" alt="${alt}"
    width="${img.width}" height="${img.height}" loading="${eager ? 'eager' : 'lazy'}" decoding="async"
    style="background-image:url('${img.lqip}')" />`;

const stopState = (stop, ctx) => {
  if (ctx.playingId === stop.id) return { key: 'playing', label: 'Playing now' };
  if (ctx.isVisited(stop.id)) return { key: 'visited', label: 'Heard' };
  if (ctx.nextId === stop.id) return { key: 'next', label: 'Next stop' };
  return { key: 'idle', label: '' };
};

/* ------------------------------------------------------------------ Home */

export const homeView = ({ meta, stops, hero }) => html`
  <section class="fsaw-hero mzp-t-dark">
    <div class="fsaw-hero-bg" aria-hidden="true">${picture(hero, { alt: '', eager: true })}</div>
    <div class="mzp-l-content fsaw-hero-content">
      <p class="fsaw-eyebrow">Frankston Street Art Festival · Self-guided audio tour</p>
      <h1 class="mzp-u-title-xl">Walk. Listen.<br />Look up.</h1>
      <p class="fsaw-lede">${stops.length} murals, ${formatDistance(meta.lengthMetres)} of laneways, and a guide in your pocket.
        As you arrive at each wall, its story starts to play automatically, just like an audio guide in a gallery.</p>
      <div class="fsaw-cta-row">
        <button type="button" class="mzp-c-button mzp-t-product mzp-t-lg" data-action="start-gps">
          ${icons.walk()} Start the walk
        </button>
        <button type="button" class="mzp-c-button mzp-t-secondary mzp-t-dark mzp-t-lg" data-action="start-demo">
          ${icons.headphones()} Try a demo walk
        </button>
      </div>
      <p class="fsaw-hero-note">Not in Frankston? The demo walks a virtual visitor along the route so you can hear how it works.</p>
    </div>
  </section>

  <section class="mzp-l-content fsaw-how">
    <h2 class="mzp-u-title-md">How it works</h2>
    <div class="fsaw-picto-row">
      ${[
        [icons.walk(), 'Start at the Library', `Begin at the ${meta.start.name}, ${meta.start.address}. Tap “Start the walk” and allow location access.`],
        [icons.sound(), 'Stories play on arrival', 'Get within about 20 metres of a mural and its narration plays. Arrive mid-story? The next one waits its turn.'],
        [icons.eye(), 'Keep your eyes on the art', 'No need to touch your phone. Pop it in your pocket with headphones in, and look up.'],
      ].map(
        ([icon, title, body]) => html`
          <div class="mzp-c-picto">
            <div class="mzp-c-picto-image fsaw-picto-icon">${icon}</div>
            <h3 class="mzp-c-picto-heading">${title}</h3>
            <p>${body}</p>
          </div>`,
      )}
    </div>
  </section>

  <section class="mzp-l-content">
    <div class="fsaw-section-head">
      <h2 class="mzp-u-title-md">The murals</h2>
      <a class="fsaw-link-arrow" href="#/murals">See all ${icons.chevronRight()}</a>
    </div>
    ${cardGrid(stops.slice(0, 6), { isVisited: () => false })}
  </section>`;

/* ------------------------------------------------------------------ Cards */

export const cardGrid = (stops, ctx) => html`
  <div class="mzp-l-card-third fsaw-cards">
    ${stops.map((stop) => {
      const state = stopState(stop, ctx);
      return html`
        <section class="mzp-c-card mzp-has-aspect-3-2 fsaw-card fsaw-card--${state.key}">
          <a class="mzp-c-card-block-link" href="#/stop/${stop.id}">
            <div class="mzp-c-card-media-wrapper">
              ${picture(stop.photos[0], { alt: `${stop.title} by ${stop.artist}`, sizes: '(min-width: 768px) 33vw, 100vw', cls: 'mzp-c-card-image' })}
            </div>
            <div class="mzp-c-card-content">
              <div class="mzp-c-card-tag">Stop ${stop.number} · ${stop.year}</div>
              <h3 class="mzp-c-card-title">${stop.title}</h3>
              <p class="mzp-c-card-desc">${stop.artist}</p>
              <p class="mzp-c-card-meta">${icons.pin()} ${stop.address}
                ${state.label ? html`<span class="fsaw-chip fsaw-chip--${state.key}">${state.label}</span>` : ''}</p>
            </div>
          </a>
        </section>`;
    })}
  </div>`;

export const muralsView = ({ stops, ctx, meta }) => html`
  <section class="mzp-l-content">
    <h1 class="mzp-u-title-lg">The murals</h1>
    <p class="fsaw-lede">${stops.length} stops · about ${formatDistance(meta.lengthMetres)} · ${walkingMinutes(meta.lengthMetres) + stops.length * 2} minutes with stories</p>
    ${cardGrid(stops, ctx)}
  </section>`;

/* ------------------------------------------------------------------ Stop detail */

export const stopView = ({ stop, prev, next, total, ctx }) => {
  const playing = ctx.playingId === stop.id;
  return html`
  <article class="fsaw-stop" data-stop="${stop.id}">
    <div class="fsaw-gallery" role="region" aria-label="Photos of ${stop.title}" tabindex="0">
      ${stop.photos.map(
        (img, i) => html`
          <figure class="fsaw-gallery-item">
            ${picture(img, { alt: i === 0 ? `${stop.title} by ${stop.artist}` : `${stop.title}, view ${i + 1}`, eager: i === 0 })}
            <figcaption>${PHOTO_CREDIT}</figcaption>
          </figure>`,
      )}
    </div>
    ${stop.photos.length > 1 ? html`<p class="fsaw-gallery-hint" aria-hidden="true">${stop.photos.length} photos · swipe ${icons.chevronRight()}</p>` : ''}

    <div class="mzp-l-content mzp-t-content-md fsaw-stop-body">
      <p class="fsaw-eyebrow">Stop ${stop.number} of ${total} · ${stop.festival}</p>
      <h1 class="mzp-u-title-lg">${stop.title}</h1>
      <p class="fsaw-artist">${stop.artist}${stop.artistHandle ? html` <span class="fsaw-handle">${stop.artistHandle}</span>` : ''}</p>

      <p class="fsaw-live-distance" data-distance-for="${stop.id}" hidden></p>

      <div class="fsaw-cta-row">
        <button type="button" class="mzp-c-button mzp-t-product" data-action="play-stop" data-id="${stop.id}" aria-pressed="${playing}">
          ${playing ? icons.pause() : icons.play()} <span>${playing ? 'Pause story' : 'Play story'}</span>
          ${stop.duration ? html`<span class="fsaw-duration">${formatDuration(stop.duration)}</span>` : ''}
        </button>
        <a class="mzp-c-button mzp-t-secondary" href="#/tour?focus=${stop.id}">${icons.pin()} Show on map</a>
      </div>

      <div class="mzp-c-emphasis-box fsaw-blurb"><p>${stop.blurb}</p></div>

      <details class="fsaw-details" open>
        <summary><h2 class="mzp-u-title-xs">Transcript</h2></summary>
        <p class="fsaw-transcript">${stop.narration}</p>
      </details>

      <dl class="fsaw-facts">
        <div><dt>Where</dt><dd>${stop.address}, Frankston</dd></div>
        <div><dt>Painted</dt><dd>${stop.year} · ${stop.festival}</dd></div>
        <div><dt>Sources</dt><dd><a href="${stop.sourceUrl}" rel="noopener" target="_blank">Street Art Cities listing</a></dd></div>
      </dl>

      <nav class="fsaw-pager" aria-label="Other stops">
        ${prev ? html`<a class="fsaw-pager-link" href="#/stop/${prev.id}">${icons.chevronLeft()}<span><small>Stop ${prev.number}</small>${prev.title}</span></a>` : html`<span></span>`}
        ${next ? html`<a class="fsaw-pager-link fsaw-pager-link--next" href="#/stop/${next.id}"><span><small>Stop ${next.number}</small>${next.title}</span>${icons.chevronRight()}</a>` : ''}
      </nav>
    </div>
  </article>`;
};

/* ------------------------------------------------------------------ Tour / map */

export const tourView = ({ stops, ctx, mode, settings }) => html`
  <div class="fsaw-tour">
    <div class="fsaw-map-wrap">
      <div id="map" class="fsaw-map" role="application" aria-label="Map of the walking route and murals"></div>
      <button type="button" class="fsaw-map-btn" data-action="recenter" aria-label="Centre map on my position">${icons.crosshair()}</button>
    </div>

    <div class="fsaw-panel">
      <div class="mzp-l-content fsaw-panel-inner">
        <div data-region="status">${statusBlock({ mode, ctx })}</div>
        <div data-region="next"></div>

        ${mode === 'idle'
          ? html`<div class="fsaw-cta-row">
              <button type="button" class="mzp-c-button mzp-t-product" data-action="start-gps">${icons.walk()} Start the walk</button>
              <button type="button" class="mzp-c-button mzp-t-secondary" data-action="start-demo">${icons.headphones()} Demo walk</button>
            </div>`
          : html`<div class="fsaw-cta-row">
              ${mode === 'demo'
                ? html`<label class="fsaw-inline-field">Demo pace
                    <select data-action="demo-speed">
                      ${[[1, 'Real time'], [4, '4×'], [8, '8×'], [16, '16×']].map(
                        ([v, l]) => html`<option value="${v}" ${settings.demoSpeed === v ? 'selected' : ''}>${l}</option>`,
                      )}
                    </select></label>
                  <button type="button" class="mzp-c-button mzp-t-secondary mzp-t-md" data-action="demo-skip">${icons.skip()} Next mural</button>`
                : ''}
              <button type="button" class="mzp-c-button mzp-t-neutral mzp-t-md" data-action="end-tour">${icons.stop()} End walk</button>
            </div>`}

        <div class="fsaw-progress" data-region="progress">${progressBlock(stops, ctx)}</div>

        <ol class="fsaw-stop-list" data-region="list">${stopList(stops, ctx)}</ol>
      </div>
    </div>
  </div>`;

export const statusBlock = ({ mode, ctx }) => {
  if (mode === 'idle') {
    return html`<p class="fsaw-status"><span class="fsaw-dot"></span> Tour not started. Head to the ${ctx.start.name} to begin.</p>`;
  }
  if (ctx.gpsError) {
    const denied = ctx.gpsError.code === 1;
    return html`<aside class="mzp-c-notification-bar mzp-t-warning fsaw-inline-bar" role="status"><p>
      ${denied ? 'Location access is blocked. Allow it in your browser settings so stories can play as you arrive, or try the demo walk.' : 'Still looking for a GPS signal… Open sky helps.'}
    </p></aside>`;
  }
  if (!ctx.fix) return html`<p class="fsaw-status"><span class="fsaw-dot fsaw-dot--pulse"></span> Finding your location…</p>`;
  const label = mode === 'demo' ? 'Demo walk' : 'Live GPS';
  return html`<p class="fsaw-status"><span class="fsaw-dot fsaw-dot--live"></span> ${label}
    ${mode === 'gps' ? html`<span class="fsaw-muted">· accurate to ±${Math.round(ctx.fix.accuracy)} m</span>` : ''}
    ${ctx.ignored ? html`<span class="fsaw-muted">· signal too weak to trigger stories</span>` : ''}</p>`;
};

export const nextBlock = ({ stop, distanceM, bearingDeg, compass, inside }) =>
  !stop
    ? html`<div class="fsaw-next fsaw-next--done"><p class="mzp-u-title-2xs">${icons.check()} You've heard every mural. Thanks for walking!</p></div>`
    : html`
  <a class="fsaw-next" href="#/stop/${stop.id}">
    ${picture(stop.photos[0], { alt: '', sizes: '96px', cls: 'fsaw-next-thumb' })}
    <span class="fsaw-next-body">
      <small>${inside ? 'You are here' : 'Next stop'} · ${stop.number}</small>
      <strong>${stop.title}</strong>
      <span class="fsaw-muted">${stop.artist}</span>
    </span>
    ${Number.isFinite(distanceM)
      ? html`<span class="fsaw-next-dist">
          <span class="fsaw-compass" style="--bearing:${Math.round(bearingDeg)}deg">${icons.arrow()}</span>
          <b>${formatDistance(distanceM)}</b><small>${compass}</small>
        </span>`
      : ''}
  </a>`;

export const progressBlock = (stops, ctx) => {
  const heard = stops.filter((s) => ctx.isVisited(s.id)).length;
  return html`
    <div class="fsaw-progress-label"><span>${heard} of ${stops.length} murals heard</span>
      ${heard ? html`<button type="button" class="fsaw-text-btn" data-action="reset-progress">Reset</button>` : ''}</div>
    <div class="fsaw-progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${stops.length}" aria-valuenow="${heard}" aria-label="Murals heard">
      <span style="width:${(heard / stops.length) * 100}%"></span>
    </div>`;
};

export const stopList = (stops, ctx) =>
  stops.map((stop) => {
    const state = stopState(stop, ctx);
    const d = ctx.distances?.get(stop.id);
    return html`
      <li class="fsaw-stop-row fsaw-stop-row--${state.key}">
        <span class="fsaw-pin fsaw-pin--${state.key}" aria-hidden="true">${state.key === 'visited' ? '✓' : stop.number}</span>
        <a href="#/stop/${stop.id}">
          <strong>${stop.title}</strong>
          <span class="fsaw-muted">${stop.artist}</span>
        </a>
        <span class="fsaw-stop-row-meta">
          ${state.label ? html`<span class="fsaw-chip fsaw-chip--${state.key}">${state.label}</span>` : ''}
          ${Number.isFinite(d) ? html`<span class="fsaw-muted">${formatDistance(d)}</span>` : ''}
        </span>
        ${ctx.mode === 'demo' ? html`<button type="button" class="fsaw-text-btn" data-action="demo-jump" data-id="${stop.id}" aria-label="Walk to ${stop.title}">Go</button>` : ''}
      </li>`;
  });

/* ------------------------------------------------------------------ About */

export const aboutView = ({ settings, offline }) => html`
  <section class="mzp-l-content mzp-t-content-md fsaw-about">
    <h1 class="mzp-u-title-lg">About this guide</h1>
    <p class="fsaw-lede">A proof-of-concept audio walking tour for the Frankston Street Art Festival, built with Mozilla's Protocol design system.</p>

    <h2 class="mzp-u-title-sm">Settings</h2>
    <form class="mzp-c-form fsaw-settings" data-region="settings">
      ${[
        ['autoplay', 'Play stories automatically when I arrive', 'Turn off to get a notification instead, then tap to listen.'],
        ['vibrate', 'Vibrate on arrival', 'A short buzz when you reach a mural (Android).'],
        ['keepAwake', 'Keep the screen on during the walk', 'Browsers pause location updates when the screen locks.'],
      ].map(
        ([key, label, help]) => html`
          <div class="mzp-c-choice">
            <input class="mzp-c-choice-control" type="checkbox" id="set-${key}" name="${key}" ${settings[key] ? 'checked' : ''} />
            <label class="mzp-c-choice-label" for="set-${key}">${label}</label>
            <p class="mzp-c-fieldnote">${help}</p>
          </div>`,
      )}
    </form>

    <h2 class="mzp-u-title-sm">Use it offline</h2>
    <p>All the narration and photos can be saved to your phone before you set out, so the walk works without mobile data.</p>
    <p><button type="button" class="mzp-c-button mzp-t-secondary" data-action="precache">${icons.offline()} Save tour for offline use</button>
      <span class="fsaw-muted" data-region="offline">${offline}</span></p>

    <h2 class="mzp-u-title-sm">Tips for the walk</h2>
    <ul class="fsaw-list">
      <li>Use headphones, and keep the screen on: most phones stop sharing location with web pages when they lock.</li>
      <li>Thompson Lane and the Station Street car park have several murals close together. Stories queue up and play one after another.</li>
      <li>Some walls are in working car parks and laneways. Watch for traffic and respect private property.</li>
    </ul>

    <h2 class="mzp-u-title-sm">Credits</h2>
    <ul class="fsaw-list">
      <li>Murals: the artists named on each stop, commissioned through Frankston City Council's Big Picture Fest / Frankston Street Art Festival.</li>
      <li>Mural photos: World Street Art Hunter (@worldstreetarthunter), via <a href="https://streetartcities.com/cities/frankston-vic" rel="noopener" target="_blank">Street Art Cities</a>. Used here for a non-commercial demo; seek permission before any public release.</li>
      <li>Narration: written from published festival, council and artist descriptions, voiced by the open-weight Kokoro text-to-speech model. Descriptions of artwork are interpretive.</li>
      <li>Map data © OpenStreetMap contributors. Design system: <a href="https://protocol.mozilla.org/" rel="noopener" target="_blank">Mozilla Protocol</a>.</li>
    </ul>
    <p class="fsaw-muted">Proof of concept. Not an official Frankston City Council product.</p>
  </section>`;

/* ------------------------------------------------------------------ Player */

export const playerView = ({ item, playing, queue }) => html`
  <div class="fsaw-player-inner mzp-l-content">
    ${item?.thumb ? html`<img class="fsaw-player-thumb" src="${item.thumb}" alt="" width="48" height="48" />` : html`<span class="fsaw-player-thumb fsaw-player-thumb--icon">${icons.headphones()}</span>`}
    <div class="fsaw-player-meta">
      ${item?.href ? html`<a href="${item.href}"><strong>${item.title}</strong></a>` : html`<strong>${item?.title ?? ''}</strong>`}
      <span class="fsaw-muted">${item?.artist ?? ''}${queue.length ? html` · <b>${queue.length} up next</b>` : ''}</span>
      <input type="range" class="fsaw-scrub" data-action="seek" min="0" max="100" step="0.1" value="0" aria-label="Narration position" />
    </div>
    <div class="fsaw-player-controls">
      <button type="button" class="fsaw-icon-btn" data-action="back10" aria-label="Back 10 seconds">${icons.back10()}</button>
      <button type="button" class="fsaw-icon-btn fsaw-icon-btn--primary" data-action="toggle" aria-label="${playing ? 'Pause' : 'Play'}">${playing ? icons.pause() : icons.play()}</button>
      ${queue.length ? html`<button type="button" class="fsaw-icon-btn" data-action="skip" aria-label="Skip to next story">${icons.skip()}</button>` : ''}
    </div>
  </div>`;

/* ------------------------------------------------------------------ Toast */

export const toastView = ({ tone = 'success', title, body, actions = [] }) => html`
  <aside class="mzp-c-notification-bar mzp-t-${tone} fsaw-toast" role="status">
    <button class="mzp-c-notification-bar-button" type="button" data-action="dismiss"><span class="visually-hidden">Close notification</span></button>
    <p><strong>${title}</strong> ${body}
      ${actions.map((a) => html` <a class="mzp-c-notification-bar-cta" href="${a.href ?? '#'}" data-action="${a.action ?? ''}" data-id="${a.id ?? ''}">${a.label}</a>`)}
    </p>
  </aside>`;
