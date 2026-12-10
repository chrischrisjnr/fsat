"""Generate narration audio for every stop in data/tour.json.

Uses Kokoro (https://github.com/thewh1teagle/kokoro-onnx), an open-weight
neural TTS model that runs locally on CPU. Output is mono MP3 at 64 kbps,
which keeps 15+ minutes of narration small enough to cache offline.

Usage:
  python scripts/tts.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin [--voice af_heart] [--only id,id]

Requires: pip install kokoro-onnx soundfile ; ffmpeg on PATH.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
TOUR = ROOT / "data" / "tour.json"
OUT = ROOT / "public" / "audio"
MANIFEST = ROOT / "src" / "data" / "audio.json"

# Small pronunciation fixes: Kokoro reads some names/handles literally.
PRONUNCIATION = {
    "Mistery973": "Mistery nine seven three",
    "Bunurong": "Boon-uh-rong",
    "Clavijo": "Clah-vee-ho",
    "Refuz": "Re-fuse",
    "Peña": "Pen-ya",
    "Agnès Varda": "An-yes Varda",
    "Aghi": "Ah-ghee",
    "Vesod": "Veh-sod",
    "Janfa": "Yan-fa",
    "Sofles": "Sof-less",
    "Pete CTO": "Pete C T O",
    "23rd Key": "Twenty third Key",
}

PAUSE_S = 0.35  # silence inserted between sentences for a gallery-guide pace


def speakable(text: str) -> str:
    for word, spoken in PRONUNCIATION.items():
        text = text.replace(word, spoken)
    return text


def synthesize(kokoro: Kokoro, text: str, voice: str, speed: float) -> tuple[np.ndarray, int]:
    # Synthesize sentence by sentence so we can add natural pauses.
    sentences = [s.strip() for s in text.replace("\n", " ").split(". ") if s.strip()]
    chunks: list[np.ndarray] = []
    sr = 24000
    for i, sentence in enumerate(sentences):
        if not sentence.endswith((".", "?", "!", ":")):
            sentence += "."
        samples, sr = kokoro.create(sentence, voice=voice, speed=speed, lang="en-us")
        chunks.append(samples)
        if i < len(sentences) - 1:
            chunks.append(np.zeros(int(sr * PAUSE_S), dtype=samples.dtype))
    lead = np.zeros(int(sr * 0.4), dtype=chunks[0].dtype)
    return np.concatenate([lead, *chunks, lead]), sr


def encode_mp3(samples: np.ndarray, sr: int, dest: Path) -> None:
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        sf.write(wav.name, samples, sr)
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error", "-i", wav.name,
                # gentle loudness normalisation so every stop plays at a similar level
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", "64k",
                str(dest),
            ],
            check=True,
        )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--voices", required=True)
    ap.add_argument("--voice", default="af_heart")
    ap.add_argument("--speed", type=float, default=0.95)
    ap.add_argument("--only", default="")
    args = ap.parse_args()

    tour = json.loads(TOUR.read_text())
    items = [tour["intro"], *tour["stops"], tour["outro"]]
    only = {s for s in args.only.split(",") if s}
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}

    kokoro = Kokoro(args.model, args.voices)
    for item in items:
        if only and item["id"] not in only:
            continue
        text = item["narration"]
        digest = hashlib.sha1(f"{args.voice}|{args.speed}|{text}".encode()).hexdigest()[:10]
        dest = OUT / f"{item['id']}.mp3"
        if manifest.get(item["id"], {}).get("hash") == digest and dest.exists():
            print(f"skip  {item['id']} (unchanged)")
            continue
        samples, sr = synthesize(kokoro, speakable(text), args.voice, args.speed)
        encode_mp3(samples, sr, dest)
        manifest[item["id"]] = {"hash": digest, "duration": round(len(samples) / sr, 1), "voice": args.voice}
        print(f"wrote {dest.relative_to(ROOT)}  {manifest[item['id']]['duration']}s")

    MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
