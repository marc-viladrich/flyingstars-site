import test from 'node:test';
import assert from 'node:assert/strict';
import { showFrameScheduler } from './show-frame.js';

test('shared show frame runs each active stage once and honors changes during dispatch', () => {
  const callbacks = new Map(), drawn = [];
  let id = 0;
  const doc = { defaultView: {
    requestAnimationFrame(fn) { callbacks.set(++id, fn); return id; },
    cancelAnimationFrame(key) { callbacks.delete(key); },
  } };
  const frames = showFrameScheduler(doc);
  const draw = (time) => {
    const [key, fn] = callbacks.entries().next().value;
    callbacks.delete(key);
    fn(time);
  };
  const first = (time) => {
    drawn.push(['first', time]);
    frames.cancel(hidden);
    frames.request(next);
    frames.request(first);
  };
  const hidden = () => assert.fail('hidden stage was cancelled during dispatch');
  const next = (time) => drawn.push(['next', time]);

  assert.equal(showFrameScheduler(doc), frames);
  frames.request(first);
  frames.request(hidden);
  frames.request(first);
  assert.equal(callbacks.size, 1);
  draw(100);
  assert.deepEqual(drawn, [['first', 100]]);
  assert.equal(callbacks.size, 1);
  draw(116);
  assert.deepEqual(drawn, [['first', 100], ['next', 116], ['first', 116]]);
  frames.cancel(first);
  frames.cancel(next);
  assert.equal(callbacks.size, 0);
});
