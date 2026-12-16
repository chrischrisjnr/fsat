// Records the demo: drives stage.html (which frames the real, built app) with
// Playwright, captures frames through the Chrome DevTools screencast, and logs
// when every voice-over line and in-app story starts. assemble.mjs then turns
// frames + log into the finished film.
//
//   npm run build && node demo-video/record.cjs
//
// Audio isn't captured from the browser; it's laid in afterwards from the very
// files the app plays, at the logged times, so the mix stays clean.
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const FRAMES = path.join(OUT, 'frames');
const vo = JSON.parse(fs.readFileSync(path.join(OUT, 'vo', 'durations.json'), 'utf8'));
const { clips } = JSON.parse(fs.readFileSync(path.join(__dirname, 'voiceover.json'), 'utf8'));
const clipLen = Object.fromEntries(clips.map((c) => [c.id, c.to]));
const walk = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'walk.json'), 'utf8'));
const tour = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tour.json'), 'utf8'));

/* ------------------------------------------------------------ static server */

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };

function serve() {
  const roots = [['/stage/', __dirname], ['/', path.join(ROOT, 'dist')]];
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const [prefix, dir] = roots.find(([p]) => url.startsWith(p));
    let file = path.join(dir, url.slice(prefix.length));
    if (!file.startsWith(dir)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    // Byte ranges matter: Chrome streams and seeks <audio> with them.
    const size = fs.statSync(file).size;
    const head = { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=3600', 'accept-ranges': 'bytes' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (!m) return res.writeHead(200, { ...head, 'content-length': size }), fs.createReadStream(file).pipe(res);
    const start = m[1] ? Number(m[1]) : size - Number(m[2]);
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    res.writeHead(206, { ...head, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${size}` });
    fs.createReadStream(file, { start, end }).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/* ------------------------------------------------------------ geometry */

const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
function dist([a, b], [c, d]) {
  const x = rad(d - b) * Math.cos(rad((a + c) / 2));
  return Math.hypot(x, rad(c - a)) * R;
}
/** A point `m` metres along a polyline of [lat, lng]. */
function along(line, m) {
  for (let i = 1; i < line.length; i++) {
    const d = dist(line[i - 1], line[i]);
    if (m <= d) {
      const t = d ? m / d : 0;
      return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
    }
    m -= d;
  }
  return line.at(-1);
}
const lineLength = (line) => line.slice(1).reduce((s, p, i) => s + dist(line[i], p), 0);

/* ------------------------------------------------------------ recording */

(async () => {
  fs.rmSync(FRAMES, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1,
    permissions: ['geolocation'], geolocation: { latitude: 0, longitude: 0, accuracy: 6 },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  // Approach the library along Playne Street: start 3× the start→wall offset out.
  const lib = walk.legs[0].path.at(-1);
  const s = [tour.start.lat, tour.start.lng];
  const approach = [[s[0] - (lib[0] - s[0]) * 2.2, s[1] - (lib[1] - s[1]) * 2.2], s, lib];
  // Chrome only reports a fix when the position changes, but a real phone keeps
  // reporting while you stand still; without this the app rightly shows “No signal”.
  let here = approach[0], tick = 0;
  const setPos = (p) => { here = p; return ctx.setGeolocation({ latitude: p[0], longitude: p[1], accuracy: 6 }); };
  const heartbeat = setInterval(() => {
    const j = (tick++ % 2 ? 1 : -1) * 2e-7; // ~2 cm
    ctx.setGeolocation({ latitude: here[0] + j, longitude: here[1], accuracy: 6 }).catch(() => {});
  }, 900);
  await setPos(approach[0]);

  await page.goto(`${base}/stage/stage.html`);
  await page.waitForFunction(() => window.stageReady);
  const app = page.frameLocator('#app');
  const frame = () => page.frame({ url: /\/#\// }) ?? page.frames()[1];
  await app.locator('[data-action="start-gps"]').first().waitFor();
  // Warm the image cache so pages open with their photos already decoded.
  const photos = fs.readdirSync(path.join(ROOT, 'dist', 'img', 'murals')).map((f) => `/img/murals/${f}`);
  await frame().evaluate((srcs) => Promise.all(srcs.map((src) => {
    const i = new Image();
    i.src = src;
    return i.decode().catch(() => {});
  })), photos);
  await page.waitForTimeout(1500); // fonts, images, settle

  // Screencast every frame, stamped in wall-clock seconds.
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  let n = 0;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const file = `f${String(n++).padStart(6, '0')}.jpg`;
    fs.writeFileSync(path.join(FRAMES, file), Buffer.from(data, 'base64'));
    frames.push({ file, t: metadata.timestamp });
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });

  const t0 = Date.now() / 1000;
  const now = () => Date.now() / 1000 - t0;
  const events = [];
  const log = (kind, id, extra = {}) => { events.push({ kind, id, t: now(), ...extra }); console.log(now().toFixed(2), kind, id); };
  const wait = (s) => page.waitForTimeout(Math.max(0, s * 1000));
  const until = (t) => wait(t - now());
  const stage = (fn, ...args) => page.evaluate(([fn, args]) => window.stage[fn](...args), [fn, args]);
  /** Speak a voice-over line; resolves when it has finished. */
  const say = async (id, tail = 0.35) => { log('vo', id); await wait(vo[id] + tail); };
  const title = () => app.locator('#player .player-title').textContent({ timeout: 300 }).catch(() => '');
  /** Wait for an in-app story to start (its title in the player), and log it. */
  const story = async (id, match, timeout = 20) => {
    const end = now() + timeout;
    while (now() < end) {
      if ((await title()).toLowerCase().includes(match)) return log('clip', id);
      await wait(0.05);
    }
    throw new Error(`story ${id} never started (player says “${await title()}”)`);
  };
  /** Let a story run to its excerpt's end, then skip the rest of the file. */
  const finish = async (id) => {
    const started = events.findLast((e) => e.id === id).t;
    await until(started + clipLen[id]);
    await app.locator('#player .scrub').evaluate((el) => { el.value = 99.8; el.dispatchEvent(new Event('input', { bubbles: true })); });
    log('clip-end', id);
  };
  /** Walk a polyline in `secs`, ~8 fixes a second. */
  const walkLine = async (line, secs) => {
    const total = lineLength(line), steps = Math.round(secs * 8), start = now();
    for (let i = 1; i <= steps; i++) {
      await setPos(along(line, (total * i) / steps));
      await until(start + (secs * i) / steps);
    }
  };

  // 1 · Title
  await stage('show', 'title');
  await wait(0.9);
  await say('title', 0.9);

  // 2 · Idea
  await stage('show', 'idea');
  await wait(0.6);
  await say('idea', 0.8);

  // 3 · Start
  await stage('caption', { label: '01 ▸ Start', title: 'One tap to begin.', body: 'The walk starts at Frankston Library. Then the phone goes in your pocket.' });
  await stage('speaker', 'vo', 'Presenter');
  await stage('show', 'phone');
  await wait(0.9);
  await say('start', 0.2);
  await app.locator('[data-action="start-gps"]').first().click();
  log('tap', 'start-gps');
  await story('intro', 'welcome');
  await stage('speaker', 'guide', 'The guide ▸ in-app narration');
  await stage('caption', { label: '02 ▸ Welcome', title: 'The guide sets the scene.', body: 'A short welcome plays as the walk begins. Every word is generated from published festival and artist information.' });
  // Close in on the walker, as a visitor would: centre (zoom 17, follow), then one step closer.
  await wait(3);
  await app.locator('[data-action="recenter"]').click();
  await wait(1.2);
  await app.locator('.leaflet-control-zoom-in').click();
  await finish('intro');

  // 4 · Arrive at the library wall
  await stage('speaker', 'vo', 'Presenter');
  await stage('caption', { label: '03 ▸ Arrive', title: 'Stories start on arrival.', body: 'Walk up to a mural and its story begins. No buttons, no QR codes.' });
  await wait(0.4);
  log('vo', 'arrive');
  const arriveEnd = now() + vo.arrive;
  await walkLine(approach, vo.arrive + 0.4);
  await story('library-katira', 'library', 6);
  if (events.at(-1).t < arriveEnd) console.warn('! library story started over the voice-over');
  await stage('speaker', 'guide', 'Stop 01 ▸ in-app narration');
  await finish('library-katira');

  // 5 · Walk to The Messenger along real footpaths
  const leg = walk.legs[1].path;
  const walkSecs = vo.walk + 2.6;
  const speedup = Math.round(lineLength(leg) / 1.3 / walkSecs);
  await stage('speaker', 'vo', 'Presenter');
  await stage('caption', { label: '04 ▸ Walk', title: 'Real footpaths, not straight lines.', body: 'Stories wait their turn and never talk over each other.' });
  await stage('footnote', `Walk simulated at ${speedup}× speed`);
  await wait(0.3);
  log('vo', 'walk');
  const walkEnd = now() + vo.walk;
  const walking = walkLine(leg, walkSecs);
  await story('the-messenger', 'messenger', walkSecs + 3);
  if (events.at(-1).t < walkEnd) console.warn(`! messenger story started ${(walkEnd - events.at(-1).t).toFixed(1)}s before the voice-over ended`);
  await stage('speaker', 'guide', 'Stop 02 ▸ in-app narration');
  await walking;
  await stage('footnote', '');
  await finish('the-messenger');

  // 6 · The mural page
  await stage('speaker', 'vo', 'Presenter');
  await stage('caption', { label: '05 ▸ Read', title: 'Every mural, its own page.', body: 'Photographs, artist credits, the year it was painted, and the full transcript.' });
  await frame().evaluate(() => { location.hash = '#/stop/the-messenger'; });
  await wait(0.5);
  log('vo', 'stop');
  const stopStart = now();
  await wait(4.5);
  await smoothScroll(frame(), 760, 3.6);
  await until(stopStart + vo.stop + 0.4);

  // 7 · Murals list
  await stage('caption', { label: '06 ▸ Collect', title: '15 murals. About an hour.', body: 'Murals you’ve heard turn black and white, so you can see what’s left to find.' });
  await frame().evaluate(() => { location.hash = '#/murals'; });
  await wait(0.5);
  log('vo', 'murals');
  const muralsStart = now();
  await wait(5);
  await smoothScroll(frame(), 700, 4);
  await until(muralsStart + vo.murals + 0.6);

  // 8–10 · Cards
  await stage('show', 'features');
  await wait(0.7);
  await say('features', 0.8);
  await stage('show', 'council');
  await wait(0.7);
  await say('council', 0.9);
  await stage('show', 'end');
  await wait(0.7);
  await say('end', 2.2);
  log('end', 'film');

  clearInterval(heartbeat);
  await cdp.send('Page.stopScreencast');
  await wait(0.3);
  fs.writeFileSync(path.join(OUT, 'timeline.json'), JSON.stringify({ t0, events, frames: frames.map((f) => ({ ...f, t: f.t - t0 })), errors }, null, 1));
  console.log(`${frames.length} frames, ${now().toFixed(1)} s, errors: ${errors.length ? errors.join(' | ') : 'none'}`);
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });

/** Ease the app's scroll position down by `px` over `secs`. */
async function smoothScroll(frame, px, secs) {
  await frame.evaluate(([px, ms]) => new Promise((done) => {
    const from = scrollY, t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      scrollTo(0, from + px * e);
      k < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  }), [px, secs * 1000]);
}
