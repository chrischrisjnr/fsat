// AudioGuide queue + iOS session-hold behaviour, against a fake <audio> element.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

class FakeAudio extends EventTarget {
  src = '';
  loop = false;
  paused = true;
  currentTime = 0;
  duration = 60;
  preload = '';
  async play() {
    this.paused = false;
    this.dispatchEvent(new Event('play'));
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  }
  finish() {
    this.paused = true;
    this.dispatchEvent(new Event('ended'));
  }
}
globalThis.Audio = FakeAudio;
globalThis.navigator ??= {};

const { AudioGuide } = await import('../src/lib/audio-guide.js');

/** The guide's private element: the only Audio it ever constructs. */
let el;
const RealAudio = globalThis.Audio;
const make = async ({ unlock = true } = {}) => {
  globalThis.Audio = class extends RealAudio {
    constructor() {
      super();
      el = this;
    }
  };
  const guide = new AudioGuide({ resolveSrc: (item) => `/audio/${item.id}.mp3` });
  if (unlock) await guide.unlock();
  return guide;
};
const item = (id) => ({ id, title: id });
const tick = () => new Promise((r) => setTimeout(r));

beforeEach(() => (globalThis.Audio = RealAudio));

test('stories queue behind the current one and play in order', async () => {
  const g = await make();
  assert.equal(g.enqueue(item('a')), 'playing');
  await tick();
  assert.equal(g.enqueue(item('b')), 'queued');
  assert.equal(g.enqueue(item('b')), 'duplicate');
  el.finish();
  assert.equal(g.current.id, 'b');
  assert.equal(el.src, '/audio/b.mp3');
  el.finish();
  assert.equal(g.current, null);
});

test('without a hold, the element goes quiet when the queue runs out', async () => {
  const g = await make();
  g.play(item('a'));
  await tick();
  el.finish();
  assert.equal(el.paused, true);
  assert.equal(el.loop, false);
});

test('holding loops silence between stories, invisibly to the UI', async () => {
  const g = await make();
  g.setHold(true);
  assert.match(el.src, /silence\.mp3$/);
  assert.equal(el.loop, true);
  assert.equal(el.paused, false);
  assert.equal(g.current, null);
  assert.equal(g.playing, false, 'silence is not "playing" (demo walker keeps walking)');

  assert.equal(g.enqueue(item('a')), 'playing', 'an arrival during silence plays at once');
  assert.equal(el.src, '/audio/a.mp3');
  assert.equal(el.loop, false);

  await tick();
  el.finish();
  assert.match(el.src, /silence\.mp3$/, 'back to silence after the story');
  assert.equal(el.paused, false);

  g.stop();
  assert.match(el.src, /silence\.mp3$/, 'stop() while holding keeps the session alive');
  g.setHold(false);
  assert.equal(el.paused, true);
  assert.equal(el.loop, false);
});

test('a hold never starts audio before the user has unlocked it', async () => {
  const g = await make({ unlock: false });
  g.setHold(true);
  assert.equal(el.paused, true);
});

test('dequeue drops a story the walker has wandered away from', async () => {
  const g = await make();
  g.play(item('a'));
  await tick();
  g.enqueue(item('b'));
  g.dequeue('b');
  assert.deepEqual(g.queue, []);
});
