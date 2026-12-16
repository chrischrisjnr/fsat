// Turns a recording (out/frames + out/timeline.json) into the finished film:
// constant-frame-rate H.264 video, the voice-over and in-app stories mixed at
// the logged times, and subtitles (a soft track in the MP4 and a .srt beside it).
//
//   node demo-video/assemble.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.join(HERE, 'out');
const FPS = 30;
const NAME = 'frankston-street-art-walking-tours-demo';

const timeline = JSON.parse(fs.readFileSync(path.join(OUT, 'timeline.json'), 'utf8'));
const script = JSON.parse(fs.readFileSync(path.join(HERE, 'voiceover.json'), 'utf8'));
const tour = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tour.json'), 'utf8'));
const vo = Object.fromEntries(script.lines.map((l) => [l.id, l.text]));
const clips = Object.fromEntries(script.clips.map((c) => [c.id, c]));
const narration = (id) => (id === 'intro' ? tour.intro : tour.stops.find((s) => s.id === id)).narration;
const ffmpeg = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const probe = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());

/* ------------------------------------------------------------ picture */

// The screencast sends a frame only when the screen changes, so each frame is
// held until the next one arrives; ffmpeg then resamples to a steady 30 fps.
const frames = timeline.frames.filter((f) => f.t >= 0);
const end = timeline.events.find((e) => e.kind === 'end').t;
const list = [];
frames.forEach((f, i) => {
  const next = i + 1 < frames.length ? frames[i + 1].t : end;
  list.push(`file '${path.join(OUT, 'frames', f.file)}'`, `duration ${Math.max(0.001, next - (i ? f.t : 0)).toFixed(4)}`);
});
list.push(`file '${path.join(OUT, 'frames', frames.at(-1).file)}'`); // concat demuxer quirk: repeat the last
fs.writeFileSync(path.join(OUT, 'frames.txt'), list.join('\n'));

/* ------------------------------------------------------------ sound */

const inputs = [];
const chains = [];
const cues = []; // subtitles: { start, end, text }
for (const e of timeline.events) {
  if (e.kind === 'vo') {
    const file = path.join(OUT, 'vo', `${e.id}.wav`);
    inputs.push(file);
    chains.push({ t: e.t, filter: '' });
    cues.push(...sentences(vo[e.id], e.t, probe(file), Infinity));
  }
  if (e.kind === 'clip') {
    const clip = clips[e.id];
    const file = path.join(ROOT, clip.src);
    inputs.push(file);
    // Stories are cut at a sentence end and faded, just as the film skips on.
    chains.push({ t: e.t, filter: `atrim=0:${clip.to + 0.25},afade=t=out:st=${clip.to - 0.15}:d=0.4,` });
    cues.push(...sentences(narration(e.id), e.t, probe(file), clip.to).map((c) => ({ ...c, text: `♪ ${c.text}` })));
  }
}
const graph = chains.map(({ t, filter }, i) => {
  const ms = Math.round(t * 1000);
  return `[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,${filter}adelay=${ms}|${ms}[a${i}]`;
});
graph.push(`${chains.map((_, i) => `[a${i}]`).join('')}amix=inputs=${chains.length}:normalize=0:dropout_transition=0,` +
  `apad,atrim=0:${end.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[mix]`);

/* ------------------------------------------------------------ subtitles */

/** Split text into readable cues, timed by share of characters across the audio. */
function sentences(text, at, length, cutoff) {
  const display = text
    .replace(/two point one kilometres/gi, '2.1 km')
    .replace(/twenty twenty-seven/gi, '2027');
  const parts = display.match(/[^.!?]+[.!?]+["”’]?\s*/g) ?? [display];
  // Long sentences become two cues at a comma near the middle.
  const pieces = parts.flatMap((p) => {
    p = p.trim();
    if (p.length <= 90) return [p];
    const mid = p.length / 2;
    let best = -1;
    for (let i = p.indexOf(','); i !== -1; i = p.indexOf(',', i + 1)) if (best < 0 || Math.abs(i - mid) < Math.abs(best - mid)) best = i;
    return best > 20 && best < p.length - 20 ? [p.slice(0, best + 1), p.slice(best + 1).trim()] : [p];
  });
  const total = pieces.reduce((s, p) => s + p.length, 0);
  let t = 0;
  const out = [];
  for (const p of pieces) {
    const d = (p.length / total) * length;
    if (t + d > cutoff + 0.6) break;
    out.push({ start: at + t, end: at + Math.min(t + d, cutoff), text: p });
    t += d;
  }
  return out;
}
const stamp = (s) => {
  const ms = Math.round(s * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
const srt = cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end - 0.05)}\n${c.text}\n`).join('\n');
const srtFile = path.join(OUT, `${NAME}.srt`);
fs.writeFileSync(srtFile, srt);

/* ------------------------------------------------------------ render */

const mp4 = path.join(OUT, `${NAME}.mp4`);
ffmpeg([
  '-f', 'concat', '-safe', '0', '-i', path.join(OUT, 'frames.txt'),
  ...inputs.flatMap((f) => ['-i', f]),
  '-i', srtFile,
  '-filter_complex', `[0:v]fps=${FPS},format=yuv420p[v];${graph.join(';')}`,
  '-map', '[v]', '-map', '[mix]', '-map', `${inputs.length + 1}:s`,
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-r', String(FPS),
  '-c:a', 'aac', '-b:a', '192k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng',
  '-metadata', 'title=Frankston Street Art Walking Tours — prototype demo',
  '-movflags', '+faststart', '-t', end.toFixed(3), mp4,
]);
const mb = (fs.statSync(mp4).size / 1e6).toFixed(1);
console.log(`${path.relative(ROOT, mp4)}  ${probe(mp4).toFixed(1)} s, ${mb} MB, ${cues.length} subtitles`);
