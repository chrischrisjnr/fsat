# Walk the walls: case study page

A one-page case study of the tour app in the tuna.studio format: the problem, the idea and the
design principles on the left, and a working phone prototype of the app on the right.

The prototype is built from the app's own data (`data/tour.json`, `src/data/*.json`) and assets in
`public/` (mural photos, logotype and recorded narration). Its demo walk follows the routed footpath
on an SVG map and plays each mural's story on arrival.

```bash
python3 case-study/build.py                      # rebuilds case-study/index.html
python3 case-study/build.py --standalone OUT_DIR # self-contained copy, photos copied in, no MP3s
```

Open it from a local server at the repository root (for example `npx vite` or
`python3 -m http.server`) and go to `/case-study/`, since it loads files from `../public/`.

`template.html` holds the page; `build.py` fills in the data. After changing a stop in
`data/tour.json` or re-voicing the narration with `scripts/tts.py`, run `build.py` again so the
story lengths and the voice credit match.

Mural photos are by World Street Art Hunter via Street Art Cities. As for the app, get permission
from the photographer and the artists before publishing this page.
