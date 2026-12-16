"""Generate narration audio for every stop in data/tour.json.

Two engines:

  azure   Microsoft Azure AI Speech, for an Australian accent (default voice
          en-AU-NatashaNeural). Needs a Speech resource; the whole tour is about
          16,000 characters, well inside the free (F0) tier's monthly allowance.
  kokoro  Kokoro (https://github.com/thewh1teagle/kokoro-onnx), an open-weight
          model that runs locally on CPU. American and British voices only.

Output is mono MP3 at 64 kbps, loudness-normalised, which keeps 15+ minutes of
narration small enough to cache offline. Only stops whose text, voice or speed
changed are re-voiced.

Usage:
  # Azure: key and region from your Speech resource's "Keys and Endpoint" page
  export AZURE_SPEECH_KEY=...  AZURE_SPEECH_REGION=australiaeast
  python3 scripts/tts.py --engine azure [--voice en-AU-WilliamNeural] [--only id,id]

  # Kokoro
  python3 scripts/tts.py --engine kokoro --model kokoro-v1.0.onnx --voices voices-v1.0.bin [--voice af_heart]

Requires: pip install soundfile numpy (plus kokoro-onnx for Kokoro); ffmpeg on PATH.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from xml.sax.saxutils import escape

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
TOUR = ROOT / "data" / "tour.json"
OUT = ROOT / "public" / "audio"
MANIFEST = ROOT / "src" / "data" / "audio.json"

DEFAULT_VOICE = {"azure": "en-AU-NatashaNeural", "kokoro": "af_heart"}

# Small pronunciation fixes: TTS voices read some names/handles literally.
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

PAUSE_S = 0.35  # silence between sentences for a gallery-guide pace
EDGE_S = 0.4  # silence before and after each story
SR = 24000


def speakable(text: str) -> str:
    for word, spoken in PRONUNCIATION.items():
        text = text.replace(word, spoken)
    return text


def sentences(text: str) -> list[str]:
    out = []
    for s in (s.strip() for s in text.replace("\n", " ").split(". ")):
        if s:
            out.append(s if s.endswith((".", "?", "!", ":")) else s + ".")
    return out


def pad(samples: np.ndarray, sr: int) -> np.ndarray:
    edge = np.zeros(int(sr * EDGE_S), dtype=samples.dtype)
    return np.concatenate([edge, samples, edge])


class KokoroEngine:
    def __init__(self, model: str, voices: str):
        from kokoro_onnx import Kokoro  # imported here so Azure users don't need it

        self.kokoro = Kokoro(model, voices)

    def synthesize(self, text: str, voice: str, speed: float) -> tuple[np.ndarray, int]:
        parts = sentences(text)
        chunks: list[np.ndarray] = []
        sr = SR
        for i, sentence in enumerate(parts):
            samples, sr = self.kokoro.create(sentence, voice=voice, speed=speed, lang="en-us")
            chunks.append(samples)
            if i < len(parts) - 1:
                chunks.append(np.zeros(int(sr * PAUSE_S), dtype=samples.dtype))
        return pad(np.concatenate(chunks), sr), sr


class AzureEngine:
    """Azure AI Speech text to speech over its REST API (no SDK needed)."""

    OUTPUT_FORMAT = "riff-24khz-16bit-mono-pcm"  # lossless; we encode the MP3 ourselves

    def __init__(self, key: str, region: str, endpoint: str | None = None):
        self.key = key
        self.url = endpoint or f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"

    @staticmethod
    def ssml(text: str, voice: str, speed: float) -> str:
        locale = "-".join(voice.split("-")[:2]) if voice.count("-") >= 2 else "en-AU"
        rate = f"{round((speed - 1) * 100):+d}%"
        pause = f'<break time="{int(PAUSE_S * 1000)}ms"/>'
        body = pause.join(escape(s) for s in sentences(text))
        return (
            f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{locale}">'
            f'<voice name="{escape(voice)}"><prosody rate="{rate}">{body}</prosody></voice></speak>'
        )

    def synthesize(self, text: str, voice: str, speed: float) -> tuple[np.ndarray, int]:
        req = urllib.request.Request(
            self.url,
            data=self.ssml(text, voice, speed).encode("utf-8"),
            method="POST",
            headers={
                "Ocp-Apim-Subscription-Key": self.key,
                "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": self.OUTPUT_FORMAT,
                "User-Agent": "fsat-tts",
            },
        )
        for attempt in range(5):
            try:
                with urllib.request.urlopen(req, timeout=120) as res:
                    audio = res.read()
                break
            except urllib.error.HTTPError as err:
                # 429: the free tier allows a few requests at a time, so back off and retry.
                if err.code in (429, 500, 502, 503) and attempt < 4:
                    wait = float(err.headers.get("Retry-After") or 2 ** (attempt + 1))
                    print(f"      Azure returned {err.code}, retrying in {wait:.0f}s", file=sys.stderr)
                    time.sleep(wait)
                    continue
                detail = err.read().decode("utf-8", "replace")[:300]
                hint = {
                    400: "check the voice name (see the voice list in the Azure docs)",
                    401: "check AZURE_SPEECH_KEY and that AZURE_SPEECH_REGION matches the resource",
                    403: "check AZURE_SPEECH_KEY and that AZURE_SPEECH_REGION matches the resource",
                }.get(err.code, "")
                sys.exit(f"Azure Speech error {err.code}{': ' + hint if hint else ''}\n{detail}")
        samples, sr = sf.read(io.BytesIO(audio), dtype="float32")
        if samples.size == 0:
            sys.exit(f"Azure Speech returned no audio for voice {voice}")
        return pad(samples, sr), sr


def encode_mp3(samples: np.ndarray, sr: int, dest: Path) -> None:
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        sf.write(wav.name, samples, sr)
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error", "-i", wav.name,
                # gentle loudness normalisation so every stop plays at a similar level
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ac", "1", "-ar", str(SR), "-codec:a", "libmp3lame", "-b:a", "64k",
                str(dest),
            ],
            check=True,
        )


def make_engine(args: argparse.Namespace):
    if args.engine == "azure":
        key = os.environ.get("AZURE_SPEECH_KEY", "")
        region = os.environ.get("AZURE_SPEECH_REGION", "")
        endpoint = os.environ.get("AZURE_SPEECH_ENDPOINT")  # optional full URL, overrides the region
        if not key or not (region or endpoint):
            sys.exit("Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION (for example australiaeast) first.")
        return AzureEngine(key, region, endpoint)
    if not (args.model and args.voices):
        sys.exit("Kokoro needs --model and --voices.")
    return KokoroEngine(args.model, args.voices)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--engine", choices=["azure", "kokoro"], default="azure")
    ap.add_argument("--voice", help="defaults to en-AU-NatashaNeural (Azure) or af_heart (Kokoro)")
    ap.add_argument("--speed", type=float, default=0.95)
    ap.add_argument("--model", help="Kokoro model file")
    ap.add_argument("--voices", help="Kokoro voices file")
    ap.add_argument("--only", default="", help="comma-separated stop ids to re-voice")
    ap.add_argument("--force", action="store_true", help="re-voice even if unchanged")
    args = ap.parse_args()
    voice = args.voice or DEFAULT_VOICE[args.engine]

    tour = json.loads(TOUR.read_text())
    items = [tour["intro"], *tour["stops"], tour["outro"]]
    only = {s for s in args.only.split(",") if s}
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}

    engine = make_engine(args)
    try:
        for item in items:
            if only and item["id"] not in only:
                continue
            text = item["narration"]
            digest = hashlib.sha1(f"{args.engine}|{voice}|{args.speed}|{text}".encode()).hexdigest()[:10]
            dest = OUT / f"{item['id']}.mp3"
            if not args.force and manifest.get(item["id"], {}).get("hash") == digest and dest.exists():
                print(f"skip  {item['id']} (unchanged)")
                continue
            samples, sr = engine.synthesize(speakable(text), voice, args.speed)
            encode_mp3(samples, sr, dest)
            manifest[item["id"]] = {
                "hash": digest,
                "duration": round(len(samples) / sr, 1),
                "voice": voice,
                "engine": args.engine,
            }
            print(f"wrote {dest.relative_to(ROOT)}  {manifest[item['id']]['duration']}s")
    finally:
        # Save progress even if a later stop fails, so a re-run picks up where it stopped.
        MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
