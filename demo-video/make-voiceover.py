"""Voice the demo video's presenter lines (demo-video/voiceover.json) with Kokoro.

    python demo-video/make-voiceover.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin

Writes demo-video/out/vo/<id>.wav and demo-video/out/vo/durations.json. Uses
the same synthesis and pronunciation map as the tour narration (scripts/tts.py)
but a different voice, so the presenter and the in-app guide sound distinct.
"""
import argparse
import json
import sys
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'scripts'))
from tts import speakable, synthesize  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument('--model', required=True)
ap.add_argument('--voices', required=True)
args = ap.parse_args()

spec = json.loads((HERE / 'voiceover.json').read_text())
out = HERE / 'out' / 'vo'
out.mkdir(parents=True, exist_ok=True)
kokoro = Kokoro(args.model, args.voices)

durations = {}
for line in spec['lines']:
    samples, sr = synthesize(kokoro, speakable(line['text']), spec['voice'], spec['speed'])
    sf.write(out / f"{line['id']}.wav", samples, sr)
    durations[line['id']] = round(len(samples) / sr, 3)
    print(f"{line['id']:10} {durations[line['id']]:6.2f}s")
(out / 'durations.json').write_text(json.dumps(durations, indent=1))
print(f'total {sum(durations.values()):.1f}s')
