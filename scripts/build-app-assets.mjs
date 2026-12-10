// Every icon and splash screen, drawn from the logotype (src/brand/logotype.json).
//
//   npm run app:assets
//
// Icons: paper logotype on an ink square, the festival posters' colourway.
// Splash: the poster lockup (logotype | rule | figures) in ink on paper.
// Writes public/icons/* (web/PWA) and assets/* (sources for @capacitor/assets,
// which then renders the iOS and Android sets).
// The splash figures are set in League Gothic: install public/fonts/LeagueGothic
// as a system font (TTF) first, or the renderer falls back to a generic sans.
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const logo = JSON.parse(readFileSync(root + 'src/brand/logotype.json', 'utf8'));
const tour = JSON.parse(readFileSync(root + 'data/tour.json', 'utf8'));
const walk = JSON.parse(readFileSync(root + 'src/data/walk.json', 'utf8'));
const PAPER = '#f6f4ef';
const INK = '#0f0f0f';

const [vx, vy, vw, vh] = logo.viewBox;
const CAP = 100; // logotype units per cap height (see build-logotype.py)

/**
 * The logotype placed at (x, y) with the given width, in `color`.
 * `strokeScale` thickens the outline for small renderings (icons).
 */
const logotype = ({ x, y, width, color, strokeScale = 1 }) => {
  const s = width / vw;
  const paths = logo.lines
    .map((l) =>
      l.style === 'solid'
        ? `<path fill="${color}" d="${l.d}"/>`
        : `<path fill="none" stroke="${color}" stroke-width="${logo.stroke * strokeScale}" stroke-linejoin="miter" d="${l.d}"/>`,
    )
    .join('');
  return `<g transform="translate(${x} ${y}) scale(${s}) translate(${-vx} ${-vy})">${paths}</g>`;
};
const logoHeight = (width) => (width * vh) / vw;

const square = (size, body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${
    bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ''
  }${body}</svg>`;

/** Icon: logotype centred at `fill` of the canvas width. */
const icon = (size, fill, { bg = INK, color = PAPER, strokeScale = 1.7 } = {}) => {
  const width = size * fill;
  const height = logoHeight(width);
  return square(size, logotype({ x: (size - width) / 2, y: (size - height) / 2, width, color, strokeScale }), bg);
};

const png = (svg, file) => sharp(Buffer.from(svg)).png().toFile(root + file);

mkdirSync(root + 'assets', { recursive: true });

// Web / PWA. Maskable art fits the 80% safe circle: a 1.84:1 block needs ≤ 70% width.
writeFileSync(root + 'public/icons/icon.svg', icon(512, 0.78).replace(/ width="512" height="512"/, ''));
await png(icon(192, 0.8, { strokeScale: 2.2 }), 'public/icons/icon-192.png');
await png(icon(512, 0.78), 'public/icons/icon-512.png');
await png(icon(512, 0.66), 'public/icons/maskable-512.png');

// Capacitor sources. Android adaptive foregrounds are masked to a 66% circle.
await png(icon(1024, 0.76), 'assets/icon-only.png');
await png(icon(1024, 0.56, { bg: null }), 'assets/icon-foreground.png');
await png(square(1024, '', INK), 'assets/icon-background.png');

// Splash: the poster lockup. Phones crop the 2732 square to a central portrait
// strip about 1260 px wide, so the lockup stays inside ~1080 px.
const cap = 104;
const lw = (vw / CAP) * cap; // logotype width at this cap height
const lh = logoHeight(lw);
const gap = cap * 0.34;
const metaSize = cap / 0.735; // League Gothic caps are 0.735 em
const meta = [String(tour.stops.length), 'MURALS', `${(walk.metres / 1000).toFixed(1)} KM`];
const metaW = cap * 2.95;
const total = lw + gap * 2 + 3 + metaW;
const x0 = (2732 - total) / 2;
const y0 = (2732 - lh) / 2 - 60;
const capTop = y0 + (-vy / vh) * lh; // the logotype's first cap top
const splash = square(
  2732,
  `${logotype({ x: x0, y: y0, width: lw, color: INK })}
  <rect x="${x0 + lw + gap}" y="${y0}" width="3" height="${lh}" fill="${INK}"/>
  <g font-family="League Gothic" font-size="${metaSize}" fill="${INK}">
    ${meta.map((t, i) => `<text x="${x0 + lw + gap * 2 + 3}" y="${capTop + cap + i * cap * 1.12}">${t}</text>`).join('')}
  </g>
  <text x="1366" y="${y0 + lh + 150}" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="34" letter-spacing="9" fill="${INK}" fill-opacity="0.45">SELF-GUIDED AUDIO TOUR ▸ FRANKSTON VIC</text>`,
  PAPER,
);
await png(splash, 'assets/splash.png');
await png(splash, 'assets/splash-dark.png'); // the brand has one look: paper, day or night

console.log('icons and splash sources written');
