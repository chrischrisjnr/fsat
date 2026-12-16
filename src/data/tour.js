// Joins the authored tour content with generated media metadata.
import tour from '../../data/tour.json';
import images from './images.json';
import audio from './audio.json';
import walk from './walk.json';
import { distance } from '../lib/geo.js';
import { buildWalkPath } from '../lib/walk-path.js';

const BASE = import.meta.env.BASE_URL;

export const imageSet = (name) => {
  const meta = images[name] ?? { width: 4, height: 3, lqip: '' };
  return {
    name,
    src: `${BASE}img/murals/${name}-1280.webp`,
    srcset: `${BASE}img/murals/${name}-640.webp 640w, ${BASE}img/murals/${name}-1280.webp 1280w`,
    thumb: `${BASE}img/murals/${name}-640.webp`,
    ...meta,
  };
};

export const audioSrc = (id) => `${BASE}audio/${id}.mp3`;

export const stops = tour.stops.map((stop, index) => ({
  ...stop,
  number: index + 1,
  duration: audio[stop.id]?.duration ?? null,
  photos: stop.images.map(imageSet),
}));

export const stopById = (id) => stops.find((s) => s.id === id);

/**
 * The walking route: from the start, along footpaths and laneways, through each
 * stop in order. Stops appear in it as themselves (with their id).
 */
const walkPath = buildWalkPath(tour.start, stops, walk);
export const route = walkPath.path;

/** Who voiced the narration, read from the audio manifest that scripts/tts.py writes. */
export function narrationCredit(entry = audio.intro) {
  const voice = entry?.voice ?? '';
  const engine = entry?.engine ?? (/^[a-z]{2}-[A-Z]{2}-/.test(voice) ? 'azure' : 'kokoro');
  if (engine === 'azure') {
    return voice.startsWith('en-AU-') ? 'an Australian voice from Microsoft Azure AI Speech' : 'a neural voice from Microsoft Azure AI Speech';
  }
  return 'the open-weight Kokoro text-to-speech model';
}

export const meta = {
  id: tour.id,
  title: tour.title,
  subtitle: tour.subtitle,
  start: tour.start,
  intro: tour.intro,
  outro: tour.outro,
  lengthMetres: walkPath.metres,
  routed: walkPath.routed,
  narratedBy: narrationCredit(),
};

/** The next unvisited stop in route order after `fromId` (or the first unvisited). */
export function nextStop(isVisited, fromId = null) {
  const startIdx = fromId ? stops.findIndex((s) => s.id === fromId) + 1 : 0;
  return [...stops.slice(startIdx), ...stops.slice(0, startIdx)].find((s) => !isVisited(s.id)) ?? null;
}

export const distanceTo = (pos, stop) => (pos ? distance(pos, stop) : Infinity);
