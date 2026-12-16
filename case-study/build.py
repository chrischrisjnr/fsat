"""Builds the "Walk the walls" case-study page from the tour app's own data.

  python3 case-study/build.py            # writes case-study/index.html, using the app's
                                         # photos, logotype and recorded narration in public/
  python3 case-study/build.py --standalone OUT_DIR
                                         # a self-contained copy (photos copied in, no MP3s;
                                         # the prototype reads transcripts with the browser's voice)
"""
import argparse, json, math, os, re, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
NOTE_RECORDED = ("This is a working prototype. Tap through it. Start the demo walk with your sound on: each mural's "
                 "recorded story plays as the walker arrives.")
NOTE_SPEECH = ("This is a working prototype. Tap through it. Start the demo walk with your sound on: each mural's story is read "
               "out as the walker arrives. The app has its own recorded narration; this page uses your browser's voice.")


def load(repo):
    j = lambda p: json.load(open(os.path.join(repo, p)))
    return j('data/tour.json'), j('src/data/audio.json'), j('src/data/images.json'), j('src/data/walk.json')


def project(walk, W=354, H=300, pad=22, padb=30):
    """Equirectangular projection of the routed path into the map's viewBox."""
    pts = [p for leg in walk['legs'] for p in leg['path']]
    k = math.cos(math.radians(sum(p[0] for p in pts) / len(pts)))
    xs, ys = [p[1] * k for p in pts], [-p[0] for p in pts]
    sc = min((W - 2 * pad) / (max(xs) - min(xs)), (H - pad - padb) / (max(ys) - min(ys)))
    ox = (W - (max(xs) - min(xs)) * sc) / 2
    oy = pad + ((H - pad - padb) - (max(ys) - min(ys)) * sc) / 2
    return lambda lat, lng: [round((lng * k - min(xs)) * sc + ox, 1), round((-lat - min(ys)) * sc + oy, 1)]


def narration_credit(entry):
    """Who voiced the narration, from the manifest scripts/tts.py writes (mirrors src/data/tour.js)."""
    voice = entry.get('voice', '')
    engine = entry.get('engine') or ('azure' if re.match(r'^[a-z]{2}-[A-Z]{2}-', voice) else 'kokoro')
    if engine == 'azure':
        if voice.startswith('en-AU-'):
            return 'an Australian voice from Microsoft Azure AI Speech'
        return 'a neural voice from Microsoft Azure AI Speech'
    return 'the open-weight Kokoro text-to-speech model'


def build(repo, base, img_dir, audio_dir, note):
    tour, audio, images, walk = load(repo)
    proj = project(walk)
    stops = [{
        'id': s['id'], 'n': i, 'title': s['title'], 'artist': s['artist'], 'year': s['year'],
        'festival': s['festival'], 'address': s['address'], 'blurb': s['blurb'], 'narration': s['narration'],
        'duration': audio[s['id']]['duration'], 'images': s['images'],
        'lqip': images[s['images'][0]]['lqip'], 'lqips': [images[x]['lqip'] for x in s['images']],
        'xy': proj(s['lat'], s['lng']),
    } for i, s in enumerate(tour['stops'], 1)]
    data = {'stops': stops, 'legs': [[proj(*p) for p in leg['path']] for leg in walk['legs']],
            'start': proj(tour['start']['lat'], tour['start']['lng']),
            'base': base, 'imgDir': img_dir, 'audioDir': audio_dir}
    page = open(os.path.join(HERE, 'template.html')).read()
    return (page.replace('__DATA__', json.dumps(data, ensure_ascii=False).replace('</', '<\\/'))
                .replace('__BASE__', base).replace('__NOTE__', note)
                .replace('__VOICED__', narration_credit(audio['intro']))), tour


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', default=os.path.dirname(HERE), help='tour app repository (default: parent folder)')
    ap.add_argument('--standalone', metavar='OUT_DIR', help='write a self-contained copy to OUT_DIR')
    a = ap.parse_args()
    if a.standalone:
        html, tour = build(a.repo, '', 'img/', '', NOTE_SPEECH)
        for d in ('img', 'brand'):
            os.makedirs(os.path.join(a.standalone, d), exist_ok=True)
        for s in tour['stops']:
            for x in s['images']:
                shutil.copy(os.path.join(a.repo, 'public/img/murals', f'{x}-640.webp'), os.path.join(a.standalone, 'img'))
        shutil.copy(os.path.join(a.repo, 'public/brand/logotype.svg'), os.path.join(a.standalone, 'brand'))
        out = os.path.join(a.standalone, 'index.html')
    else:
        html, _ = build(a.repo, '../public/', 'img/murals/', 'audio/', NOTE_RECORDED)
        out = os.path.join(HERE, 'index.html')
    open(out, 'w').write(html)
    print('wrote', out)


if __name__ == '__main__':
    main()
