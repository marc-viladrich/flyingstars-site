import test from 'node:test';
import assert from 'node:assert/strict';
import { createScrollFrame } from './scroll-frame.ts';
import { clampScrollY, navScrollStep } from './nav-scroll.ts';

test('a burst of scroll and resize events shares one read phase before any writes', () => {
  const frames = [];
  const order = [];
  const enqueue = createScrollFrame(callback => frames.push(callback));
  const readNav = () => {
    order.push('nav read');
    return () => order.push('nav write');
  };
  const readSlider = () => {
    order.push('slider read');
    return () => order.push('slider write');
  };
  enqueue(readNav);
  enqueue(readSlider);
  enqueue(readNav);
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.deepEqual(order, ['nav read', 'slider read', 'nav write', 'slider write']);
  assert.equal(frames.length, 0);
});

test('updates queued from a write wait for the next frame', () => {
  const frames = [];
  const enqueue = createScrollFrame(callback => frames.push(callback));
  let readCount = 0;
  enqueue(() => () => enqueue(() => { readCount++; }));
  frames.shift()();
  assert.equal(readCount, 0);
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(readCount, 1);
});

for (const supported of [true, false]) {
  const name = supported ? 'scroll timeline' : 'older-browser fallback';
  test(`page listeners share one passive handler and one sampled position with the ${name}`, async () => {
    const { onPageScroll } = await import(`./scroll-frame.ts?timeline=${supported}`);
    const frames = [];
    let handler, reads = 0, adds = 0, removes = 0, y = 0;
    const globals = {
      window: {
        get scrollY() { reads++; return y; },
        addEventListener(type, callback, options) {
          if (type !== 'scroll') return;
          assert.equal(options.passive, true);
          handler = callback;
          adds++;
        },
        removeEventListener(type, callback) {
          assert.equal(type, 'scroll');
          assert.equal(callback, handler);
          removes++;
        },
      },
      document: {
        documentElement: { scrollHeight: 1400, clientHeight: 400 },
        body: {},
        fonts: { ready: new Promise(() => {}), addEventListener() {} },
      },
      requestAnimationFrame: callback => frames.push(callback),
      ResizeObserver: class { observe() {} },
      ScrollTimeline: supported ? class { get currentTime() { return { unit: 'percent', value: y / 10 }; } } : undefined,
    };
    const previous = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, value });
    const samples = [];
    let stopNav, stopEco;
    try {
      stopNav = onPageScroll(state => { if (state.scrolled) samples.push(state.y); });
      stopEco = onPageScroll(state => { if (state.scrolled) samples.push(state.y); });
      frames.shift()();
      reads = 0;
      y = 240;
      handler();
      assert.equal(frames.length, 1);
      frames.shift()();
      assert.deepEqual(samples, [240, 240]);
      assert.equal(reads, supported ? 0 : 1);
      assert.equal(adds, 1);
      stopNav();
      assert.equal(removes, 0);
    } finally {
      stopNav?.();
      stopEco?.();
      for (const [key, descriptor] of Object.entries(previous)) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    }
    assert.equal(removes, 1);
  });
}

test('header hides only on a user scroll down past the threshold and comes back on up', () => {
  assert.deepEqual(navScrollStep(0, 60, true, false), { lastY: 60, away: false, extendGesture: false });
  assert.deepEqual(navScrollStep(60, 120, false, false), { lastY: 120, away: undefined, extendGesture: false });
  assert.deepEqual(navScrollStep(120, 124, true, false), { lastY: 120, away: undefined, extendGesture: true });
  assert.deepEqual(navScrollStep(120, 128, true, false), { lastY: 128, away: true, extendGesture: true });
  assert.deepEqual(navScrollStep(128, 120, true, false), { lastY: 120, away: false, extendGesture: true });
  assert.deepEqual(navScrollStep(120, 180, true, true), { lastY: 180, away: false, extendGesture: false });
});

test('elastic scrolling at either document edge cannot reverse the header gesture', () => {
  assert.equal(clampScrollY(-29, 1000), 0);
  assert.deepEqual(navScrollStep(1000, clampScrollY(1037, 1000), true, false), {
    lastY: 1000, away: undefined, extendGesture: true,
  });
});
