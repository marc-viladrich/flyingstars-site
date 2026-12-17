import test from 'node:test';
import assert from 'node:assert/strict';

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('hero-reel mounts connected reels, disposes on disconnect or source change, and rebinds toggle without duplicate listeners', async () => {
  class Query extends EventTarget { matches = true; }
  const doc = new EventTarget();
  const win = new EventTarget();
  const docClasses = new Set();
  doc.hidden = false;
  doc.readyState = 'loading';
  doc.documentElement = {
    classList: {
      add: (c) => docClasses.add(c),
      remove: (c) => docClasses.delete(c),
      contains: (c) => docClasses.has(c),
    },
  };
  const body = {};
  doc.body = body;

  const reels = [];
  doc.querySelectorAll = (selector) => (selector === 'video[data-reel]' ? [...reels] : []);

  const observers = new Map();
  let visibleCallback;
  let ioActive = 0;

  class MockMutationObserver {
    constructor(cb) { this.cb = cb; }
    observe(target, options) {
      this.target = target;
      observers.set(target, { cb: this.cb, options });
    }
    disconnect() { observers.delete(this.target); }
  }
  class MockIntersectionObserver {
    constructor(cb) {
      ioActive++;
      visibleCallback = (on) => cb([{ isIntersecting: on, intersectionRatio: on ? 1 : 0 }]);
    }
    observe() {}
    disconnect() { ioActive--; }
  }

  const fixture = {
    document: doc,
    window: win,
    addEventListener: win.addEventListener.bind(win),
    navigator: { connection: Object.assign(new EventTarget(), { saveData: false }) },
    matchMedia: (query) => {
      const q = new Query();
      q.matches = query.includes('reduced-motion') || query.includes('max-width') ? false : true;
      return q;
    },
    getComputedStyle: () => ({ objectFit: 'cover' }),
    MutationObserver: MockMutationObserver,
    IntersectionObserver: MockIntersectionObserver,
    ResizeObserver: class { observe() {} disconnect() {} },
  };
  win.IntersectionObserver = MockIntersectionObserver;

  const saved = Object.fromEntries(Object.keys(fixture).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, v] of Object.entries(fixture)) Object.defineProperty(globalThis, k, { configurable: true, value: v });

  function makeClassList() {
    const set = new Set();
    return {
      add: (...xs) => xs.forEach((x) => set.add(x)),
      remove: (...xs) => xs.forEach((x) => set.delete(x)),
      toggle: (x, force) => (force === undefined ? (set.has(x) ? (set.delete(x), false) : (set.add(x), true)) : (force ? set.add(x) : set.delete(x), force)),
      contains: (x) => set.has(x),
    };
  }

  class MockVideo extends EventTarget {
    isConnected = true;
    _src = '';
    loads = 0;
    plays = 0;
    pauses = 0;
    constructor(host, src) {
      super();
      this.host = host;
      this.parentElement = host;
      this.dataset = { src };
    }
    get src() { return this._src; }
    set src(v) { this._src = v; }
    getAttribute(name) { return name === 'src' ? (this._src || null) : null; }
    removeAttribute(name) { if (name === 'src') this._src = ''; }
    closest() { return this.host; }
    load() { this.loads++; }
    play() { this.plays++; return Promise.resolve(); }
    pause() { this.pauses++; }
  }

  function makeHostWithVideo(src) {
    const btn = Object.assign(new EventTarget(), {
      hidden: true,
      dataset: { labelPlay: 'Play', labelPause: 'Pause' },
      attrs: new Map(),
      setAttribute(k, v) { this.attrs.set(k, v); },
    });
    const host = Object.assign(new EventTarget(), {
      classList: makeClassList(),
      querySelector: (sel) => (sel === '[data-hero-toggle]' ? btn : null),
      contains: () => false,
    });
    const video = new MockVideo(host, src);
    return { host, video, btn };
  }

  try {
    const { syncReels, observeReels } = await import('./hero-reel.ts');

    // 1. Initial mount via observeReels + syncReels
    const first = makeHostWithVideo('/media/a.mp4');
    reels.push(first.video);
    const stop = observeReels(body, doc);
    assert.ok(observers.has(body));
    assert.deepEqual(observers.get(body).options.attributeFilter, ['data-src', 'data-src-small', 'data-reel-sources', 'data-case-reel-sources', 'data-av1', 'data-av1-small']);

    syncReels(doc);
    assert.equal(first.video.dataset.reelLive, 'true');
    assert.equal(first.btn.hidden, false);
    assert.equal(ioActive, 1);

    visibleCallback(true);
    await tick();
    assert.equal(first.video.src, '/media/a.mp4');
    assert.equal(first.host.classList.contains('reel-on'), true);
    assert.equal(first.host.classList.contains('reel-playing'), true);

    // 2. In-place source attribute change (preview morph) disposes & remounts cleanly
    first.video.dataset.src = '/media/b.mp4';
    observers.get(body).cb();
    await tick();
    await tick();
    assert.equal(first.video.dataset.reelLive, 'true');
    assert.equal(ioActive, 1, 'old controller disposed before mounting replacement');

    visibleCallback(true);
    await tick();
    assert.equal(first.video.src, '/media/b.mp4');
    assert.equal(first.host.classList.contains('reel-on'), true);

    // Toggle button should have exactly one active click listener (old one aborted)
    const pausesBefore = first.video.pauses;
    first.btn.dispatchEvent(new Event('click'));
    await tick();
    assert.equal(first.host.classList.contains('reel-playing'), false);
    assert.equal(first.video.pauses, pausesBefore + 1);

    // 3. Section replacement (old video disconnected, new video inserted)
    first.video.isConnected = false;
    reels.length = 0;
    const second = makeHostWithVideo('/media/c.mp4');
    reels.push(second.video);
    observers.get(body).cb();
    await tick();
    await tick();

    assert.equal(first.video.dataset.reelLive, undefined);
    assert.equal(first.host.classList.contains('reel-on'), false);
    assert.equal(first.host.classList.contains('reel-playing'), false);
    assert.equal(first.video.src, '');
    assert.equal(second.video.dataset.reelLive, 'true');
    assert.equal(ioActive, 1);

    visibleCallback(true);
    await tick();
    assert.equal(second.video.src, '/media/c.mp4');
    assert.equal(second.host.classList.contains('reel-on'), true);

    // Cleanup
    second.video.isConnected = false;
    reels.length = 0;
    syncReels(doc);
    stop();
    assert.equal(ioActive, 0);
  } finally {
    for (const [k, d] of Object.entries(saved)) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[k];
    }
  }
});
