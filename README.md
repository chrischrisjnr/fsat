# Frankston Street Art Walking Tours

A proof-of-concept, location-triggered audio walking tour of the murals painted for the
**Frankston Street Art Festival** (formerly The Big Picture Fest) in Frankston, Victoria.
It works like an audio guide in a gallery: walk the route, and as you come within about
20 m of a mural, its story starts to play.

A native **iOS and Android app** (Capacitor), with the same code also running as a web app, in the Automono design language: paper and ink, 1.5px rules, square corners, Fjalla One headlines over Instrument Serif body copy, monospace edge codes. The only colour on screen is the street art.

## Features

- **Works in your pocket.** In the app, location keeps flowing with the screen locked (iOS
  background location; an Android foreground service with a "guiding you" notification), so
  each story starts on arrival without taking the phone out.
- **Geofenced auto-play.** Uses device location with hysteresis (enter at 22 m, leave at 40 m),
  so GPS jitter can't retrigger a story. Fixes worse than ±60 m are ignored, and where murals are
  close together only the nearest one triggers.
- **Real walking route.** The path on the map (and the demo walker) follows footpaths, laneways
  and crossings, routed once from OpenStreetMap and shipped with the app, so it works offline.
  Walking back past a mural you've already heard stays quiet.
- **Stories queue, never interrupt.** In dense spots (Thompson Lane, the Station St car park) the
  next story waits until the current one finishes, and it's dropped if you walk away first.
- **Demo walk.** A simulated walker follows the route at 1–16× speed and pauses at each mural
  while its story plays, so you can try the tour away from Frankston.
- **15 murals** with real coordinates, photo galleries, transcripts and about 16 minutes of
  narration from a neural text-to-speech voice.
- Lock-screen controls (Media Session), haptics on arrival, and an app shell with a bottom tab bar
  (Walk, Map, Murals, About) and the player docked above it. Android's back button steps back
  through screens.
- Offline: the app carries every story and photo inside it. On the web, a service worker saves
  the audio, photos and map tiles.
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

## The mobile app

The native projects live in `ios/` and `android/` (Capacitor 9, which needs **Node 24+** for its CLI).

```bash
npm run app:sync       # vite build + copy into both native projects
npm run app:android    # build, sync, open in Android Studio
npm run app:ios        # build, sync, open in Xcode (macOS)
npm run app:assets     # redraw icons + splash screens from the wordmark
```

Command-line Android build: `cd android && ./gradlew assembleDebug` (needs the Android SDK,
JDK 21, and `sdk.dir` in `android/local.properties`). The APK lands in
`android/app/build/outputs/apk/debug/`.

| | iOS | Android |
| --- | --- | --- |
| Bundle / package id | `com.tunaventures.artwalk` (in `capacitor.config.json`) | same |
| Background location | `UIBackgroundModes: location`, “Always” prompt text in `Info.plist` | foreground service (type `location`), notification channel “Walking tour” |
| Background audio | `UIBackgroundModes: audio` | WebView media keeps playing |
| Permissions asked | location | location, notifications (Android 13+, for the service notice) |

Native-only code is in `src/native/` and is loaded lazily, so the web build never pulls it in
until it runs inside the app (`Capacitor.isNativePlatform()`).

## Brand

The logotype follows the type treatment of the Frankston Street Art Festival posters: tall
condensed capitals in three stacked lines, the first solid and the rest outlined, with the middle
line stepped in. On the home screen it sits in the posters' lockup, with a rule and three solid
lines of figures (murals, distance) on the same cap grid.

| What | Where | Regenerate |
| --- | --- | --- |
| Logotype paths | `src/brand/logotype.json`, `public/brand/logotype*.svg` | `npm run logotype` (needs `pip install fonttools brotli`) |
| App icons, splash screens | `public/icons/`, `assets/`, native projects | `npm run app:assets` |

Set in League Gothic (SIL OFL, `@fontsource/league-gothic`), converted to outlines so the logotype
needs no font at runtime. The web font is loaded only for the live figures in the lockup.

## Content pipeline

| What | Where | Regenerate |
| --- | --- | --- |
| Tour text, coordinates, credits | `data/tour.json` | edit by hand |
| Narration MP3s | `public/audio/` | `python3 scripts/tts.py` (Azure, Australian voice; see below) |
| Walking path between stops | `src/data/walk.json` | `npm run route` (after moving or reordering stops) |
| Responsive WebP photos | `public/img/murals/` | `node scripts/build-images.mjs <source-photo-dir>` |

A stop can set its own trigger `radius` in metres in `tour.json`. The rooftop water tower uses 15 m
so it doesn't fire from Station Street below.

Narration is voiced by an Australian neural voice from [Azure AI Speech](https://learn.microsoft.com/azure/ai-services/speech-service/text-to-speech)
(`en-AU-NatashaNeural` by default). The whole tour is about 16,000 characters, which fits in the free
(F0) tier. Create a Speech resource in the Azure portal, then:

```sh
pip install soundfile numpy          # plus ffmpeg on PATH
export AZURE_SPEECH_KEY=<key 1 from the resource's Keys and Endpoint page>
export AZURE_SPEECH_REGION=australiaeast   # the resource's region
python3 scripts/tts.py                     # or --voice en-AU-WilliamNeural, --only intro,adnate
```

The script re-voices only the stops whose text, voice or speed changed, and records the voice in
`src/data/audio.json`, which the app's About screen and the case study use for their credit line.
`--engine kokoro --model kokoro-v1.0.onnx --voices voices-v1.0.bin` still runs the open-weight
[Kokoro](https://github.com/thewh1teagle/kokoro-onnx) model locally, with American and British voices.

## Demo video

`demo-video/` makes a 3-minute film of the prototype for Frankston City Council. It records the real built app in a phone frame, not mock-ups.

1. `python demo-video/make-voiceover.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin` voices the presenter lines in `voiceover.json` with Kokoro. The presenter uses a different voice from the in-app guide.
2. `npm run demo:video` builds the app and runs `record.cjs`. That script drives `stage.html` with Playwright, which shows the story cards and the app in a phone frame. It walks a simulated GPS position along the real footpath route, so the app triggers each story itself. Frames come from the DevTools screencast, and the time each line and story starts is logged.
3. `assemble.mjs` then turns the frames into 30 fps H.264. It mixes the voice-over with excerpts of the app's own narration at the logged times, normalised to −16 LUFS. It also writes subtitles, both as a `.srt` file and as a soft track in the MP4.

The output goes to `demo-video/out/`, which is not committed.

## Code map

- `src/lib/geo.js`: haversine, bearing and the `GeofenceEngine` (pure, unit-tested)
- `src/lib/walk-path.js`: joins the routed legs into one path (falls back to straight lines if `walk.json` is stale)
- `src/lib/position.js`: browser GPS, native background GPS and the simulated walker
- `src/native/bridge.js`: haptics, keep-awake, status bar, splash, Android back button
- `src/lib/audio-guide.js`: a single unlocked `<audio>` element, plus a queue and Media Session
- `src/lib/tour-controller.js`: position → geofence → narration
- `src/ui/views.js`: templates; `src/styles/main.css`: Automono tokens and components (fonts in `public/fonts`, OFL)
- `public/sw.js`: offline caching (including byte-range responses for cached audio)

## Credits and caveats

- Walking route: [OpenStreetMap](https://www.openstreetmap.org/copyright) data (ODbL) via the FOSSGIS
  foot router at routing.openstreetmap.de.
- Murals by the artists named on each stop, commissioned through Frankston City Council's festival.
- Photos: World Street Art Hunter via [Street Art Cities](https://streetartcities.com/cities/frankston-vic).
  They are used here for a non-commercial demo. Get permission from the photographer and the artists
  before any public release.
- Mural details (titles, artists, years, festivals, locations) come from Street Art Cities listings and
  published council and festival pages.
- Narration, transcripts and the case study copy were written by an AI language model (Claude) from
  that online material. They haven't been reviewed by the artists or the council and may contain
  errors. Visual descriptions are interpretive.
- This is not an official Frankston City Council product.
- Web limitation: browsers pause location updates when the screen locks, so the web version keeps the
  screen awake. The native app doesn't need to.
- Not yet tested on a physical device. In particular, check on iOS that a story starts with the
  screen locked when nothing was playing before (WebKit can refuse to start web audio from the
  background). If it does, the fix is to move playback to a native audio plugin; `AudioGuide` is
  the only module that would change.
- Map tiles come from openstreetmap.org, whose usage policy doesn't cover a published app. Switch to
  a commercial tile provider (or self-hosted tiles) before release.
