# Frankston Street Art Walk

A proof-of-concept, location-triggered audio walking tour of the murals painted for the
**Frankston Street Art Festival** (formerly The Big Picture Fest) in Frankston, Victoria.
It works like an audio guide in a gallery: walk the route, and as you come within about
20 m of a mural, its story starts to play.

Built as an installable PWA in the Automono design language: paper and ink, 1.5px rules, square corners, Fjalla One headlines over Instrument Serif body copy, monospace edge codes. The only colour on screen is the street art.

## Features

- **Geofenced auto-play.** Uses the Geolocation API with hysteresis (enter at 22 m, leave at 40 m),
  so GPS jitter can't retrigger a story. Fixes worse than ±60 m are ignored, and where murals are
  close together only the nearest one triggers.
- **Stories queue, never interrupt.** In dense spots (Thompson Lane, the Station St car park) the
  next story waits until the current one finishes, and it's dropped if you walk away first.
- **Demo walk.** A simulated walker follows the route at 1–16× speed and pauses at each mural
  while its story plays, so you can try the tour away from Frankston.
- **15 murals** with real coordinates, photo galleries, transcripts and about 16 minutes of
  narration from a neural text-to-speech voice.
- Lock-screen controls (Media Session), screen wake lock, vibration on arrival, and offline mode
  (a service worker saves the audio, photos and map tiles).
- Accessible: a full transcript for every stop, keyboard navigation, reduced-motion support and
  live-region announcements.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # geofence + data unit tests
npm run build && npm run preview -- --port 4173
```

Geolocation needs HTTPS (or localhost). To test on a phone, deploy `dist/` to any static host.

## Content pipeline

| What | Where | Regenerate |
| --- | --- | --- |
| Tour text, coordinates, credits | `data/tour.json` | edit by hand |
| Narration MP3s | `public/audio/` | `python3 scripts/tts.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin` |
| Responsive WebP photos | `public/img/murals/` | `node scripts/build-images.mjs <source-photo-dir>` |

Narration is synthesised locally with [Kokoro](https://github.com/thewh1teagle/kokoro-onnx), an
open-weight TTS model (`pip install kokoro-onnx soundfile`, plus ffmpeg). The script re-voices only
the stops whose text changed.

## Code map

- `src/lib/geo.js`: haversine, bearing and the `GeofenceEngine` (pure, unit-tested)
- `src/lib/position.js`: device GPS and simulated walker
- `src/lib/audio-guide.js`: a single unlocked `<audio>` element, plus a queue and Media Session
- `src/lib/tour-controller.js`: position → geofence → narration
- `src/ui/views.js`: templates; `src/styles/main.css`: Automono tokens and components (fonts in `public/fonts`, OFL)
- `public/sw.js`: offline caching (including byte-range responses for cached audio)

## Credits and caveats

- Murals by the artists named on each stop, commissioned through Frankston City Council's festival.
- Photos: World Street Art Hunter via [Street Art Cities](https://streetartcities.com/cities/frankston-vic).
  They are used here for a non-commercial demo. Get permission from the photographer and the artists
  before any public release.
- Narration is written from published council, festival and artist descriptions. Visual descriptions
  are interpretive.
- This is not an official Frankston City Council product.
- Web limitation: browsers pause location updates when the screen locks, so the app keeps the screen
  awake. True background geofencing would need a native app wrapper.
