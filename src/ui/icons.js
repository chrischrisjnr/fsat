// Inline SVG icons (stroke-based, 24px grid). Decorative: always aria-hidden.
import { raw } from '../lib/html.js';

const svg = (body, cls = '') =>
  raw(`<svg class="fsaw-icon ${cls}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`);

export const icons = {
  play: () => svg('<path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none"/>'),
  pause: () => svg('<rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/>'),
  back10: () => svg('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 3v5h5"/><text x="12" y="15.5" font-size="7.5" text-anchor="middle" fill="currentColor" stroke="none" font-family="sans-serif" font-weight="700">10</text>'),
  walk: () => svg('<circle cx="13" cy="4" r="2"/><path d="M9 21l2.5-6.5L14 17v4"/><path d="M7 12l3-4.5 4 1.5 2 3.5 3 1"/><path d="M11.5 14.5L13 9"/>'),
  headphones: () => svg('<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/>'),
  eye: () => svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  pin: () => svg('<path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  arrow: () => svg('<path d="M12 3l6 16-6-4-6 4z" fill="currentColor"/>', 'fsaw-icon--arrow'),
  crosshair: () => svg('<circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  check: () => svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  chevronLeft: () => svg('<path d="M15 5l-7 7 7 7"/>'),
  chevronRight: () => svg('<path d="M9 5l7 7-7 7"/>'),
  sound: () => svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  stop: () => svg('<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none"/>'),
  skip: () => svg('<path d="M5 5l9 7-9 7z" fill="currentColor" stroke="none"/><path d="M18 5v14"/>'),
  grid: () => svg('<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>', 'fsaw-icon--square'),
  info: () => svg('<rect x="3.5" y="3.5" width="17" height="17"/><path d="M12 11v6M12 7.5v.5"/>', 'fsaw-icon--square'),
  offline: () => svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 20h14"/>'),
};
