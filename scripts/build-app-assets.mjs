// Every icon and splash screen, drawn from the one film-box wordmark (same
// geometry as the header in index.html), in paper and ink.
//
//   npm run app:assets
//
// Writes public/icons/* (web/PWA) and assets/* (sources for @capacitor/assets,
// which then renders the iOS and Android icon and splash sets).
// Text is set in Fjalla One: install public/fonts/FjallaOne as a system font
// (TTF) first, or the renderer falls back to a generic sans.
import sharp from 'sharp';
import { writeFileSync, mkdirSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const PAPER = '#f6f4ef';
const INK = '#0f0f0f';

/** The isometric box: ink face with the name, paper face with a map pin. */
const mark = (stroke = 1.36) => `
  <polygon points="0,22 38.11,0 92.54,31.43 54.44,53.43" fill="${PAPER}"/>
  <g transform="matrix(0.87,0.5,0,1,0,22)">
    <rect width="62.86" height="44" fill="${INK}"/>
    <text x="31.43" y="27.02" font-family="Fjalla One" font-size="11.94" letter-spacing="-0.14" fill="${PAPER}" text-anchor="middle">ART WALK</text>
  </g>
  <g transform="matrix(0.87,-0.5,0,1,54.44,53.43)">
    <rect width="44" height="44" fill="${PAPER}"/>
    <path d="M22 8.5c-5.8 0-10.5 4.5-10.5 10.2 0 7.8 10.5 16.8 10.5 16.8s10.5-9 10.5-16.8C32.5 13 27.8 8.5 22 8.5z" fill="none" stroke="${INK}" stroke-width="${stroke}"/>
    <path d="M22 8.5c-5.8 0-10.5 4.5-10.5 10.2 0 7.8 10.5 16.8 10.5 16.8z" fill="${INK}"/>
  </g>
  <g fill="none" stroke="${INK}" stroke-width="${stroke}" stroke-linejoin="miter">
    <polygon points="0,22 38.11,0 92.54,31.43 92.54,75.43 54.44,97.43 0,66"/>
    <polyline points="0,22 54.44,53.43 92.54,31.43"/>
    <polyline points="54.44,53.43 54.44,97.43"/>
  </g>`;

const VB = { x: -1.36, y: -1.36, w: 95.27, h: 100.16 };

/** Square canvas with the mark centred at `fill` of the canvas height. */
const canvas = (size, { fill = 0.62, bg = PAPER, stroke = 1.6, extra = '', dy = 0 } = {}) => {
  const h = size * fill;
  const w = (h * VB.w) / VB.h;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ''}
  <svg x="${(size - w) / 2}" y="${(size - h) / 2 + dy}" width="${w}" height="${h}" viewBox="${VB.x} ${VB.y} ${VB.w} ${VB.h}">${mark(stroke)}</svg>
  ${extra}
</svg>`;
};

const png = (svg, file) => sharp(Buffer.from(svg)).png().toFile(root + file);

mkdirSync(root + 'assets', { recursive: true });

// Web / PWA
const webIcon = canvas(512, { fill: 0.7, stroke: 1.8 });
writeFileSync(root + 'public/icons/icon.svg', webIcon.replace(/ width="512" height="512"/, ''));
await png(canvas(192, { fill: 0.7, stroke: 2 }), 'public/icons/icon-192.png');
await png(webIcon, 'public/icons/icon-512.png');
await png(canvas(512, { fill: 0.52, stroke: 1.8 }), 'public/icons/maskable-512.png'); // inside the 80% safe zone

// Capacitor sources (1024 icons, 2732 splash)
await png(canvas(1024, { fill: 0.66, stroke: 1.6 }), 'assets/icon-only.png');
await png(canvas(1024, { fill: 0.5, stroke: 1.6, bg: null }), 'assets/icon-foreground.png'); // Android adaptive: 66% safe zone
await png(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${PAPER}"/></svg>`, 'assets/icon-background.png');

const splash = canvas(2732, {
  fill: 0.15,
  stroke: 1.4,
  dy: -150,
  extra: `
  <text x="1366" y="1690" text-anchor="middle" font-family="Fjalla One" font-size="150" letter-spacing="-2" fill="${INK}">ART WALK</text>
  <text x="1366" y="1790" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="40" letter-spacing="10" fill="${INK}" fill-opacity="0.45">FRANKSTON ▸ STREET ART AUDIO TOUR</text>`,
});
await png(splash, 'assets/splash.png');
await png(splash, 'assets/splash-dark.png'); // the brand has one look: paper, day or night

console.log('icons and splash sources written');
