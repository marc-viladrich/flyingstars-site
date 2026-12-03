import test from 'node:test';
import assert from 'node:assert/strict';
import { whenNear } from './when-near.mjs';
function mockObserver(t, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
  globalThis.IntersectionObserver = value;
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'IntersectionObserver', previous);
    else delete globalThis.IntersectionObserver;
  });
}

test('optional modules wait for proximity, coalesce interaction triggers and clean up', async (t) => {
  let observer;
  mockObserver(t, class {
    constructor(callback, options) { this.callback = callback; this.options = options; observer = this; }
    observe(element) { this.element = element; }
    disconnect() { this.disconnected = true; }
  });
  const element = new EventTarget();
  let calls = 0;
  const go = whenNear(element, () => { calls++; return 'ready'; });
  assert.equal(calls, 0);
  assert.equal(observer.element, element);
  assert.deepEqual(observer.options, { rootMargin: '600px 0px' });
  observer.callback([{ isIntersecting: false }]);
  assert.equal(calls, 0);
  observer.callback([{ isIntersecting: true }]);
  element.dispatchEvent(new Event('focusin'));
  element.dispatchEvent(new Event('pointerdown'));
  assert.equal(await go(), 'ready');
  assert.equal(calls, 1);
  assert.equal(observer.disconnected, true);
  element.dispatchEvent(new Event('pointerenter'));
  assert.equal(await go(), 'ready');
  assert.equal(calls, 1);
});

test('failed downloads remain retryable', async (t) => {
  mockObserver(t, class { observe() {} disconnect() {} });
  let calls = 0;
  const go = whenNear(new EventTarget(), () => {
    if (++calls === 1) throw new Error('offline');
    return 'retried';
  });
  await assert.rejects(go(), /offline/);
  assert.equal(await go(), 'retried');
  assert.equal(calls, 2);
});

test('browsers without IntersectionObserver still enhance', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
  delete globalThis.IntersectionObserver;
  try {
    let calls = 0;
    const go = whenNear(new EventTarget(), () => ++calls);
    assert.equal(await go(), 1);
    assert.equal(calls, 1);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'IntersectionObserver', previous);
  }
});

test('proximity waits for all disclosure transitions and direct input can still load', async (t) => {
  const { beginLayoutMotion, endLayoutMotion } = await import('./layout-motion.mjs');
  const callbacks = [];
  mockObserver(t, class {
    constructor(callback) { callbacks.push(callback); }
    observe() {}
    disconnect() {}
  });
  const panels = [{}, {}];
  const idleTarget = new EventTarget();
  const activeTarget = new EventTarget();
  let idleCalls = 0, activeCalls = 0;
  let loaded;
  const idleLoaded = new Promise((resolve) => { loaded = resolve; });
  whenNear(idleTarget, () => { idleCalls++; loaded(); });
  const loadActive = whenNear(activeTarget, () => ++activeCalls);
  panels.forEach(beginLayoutMotion);
  t.after(() => panels.forEach(endLayoutMotion));
  callbacks.forEach(callback => callback([{ isIntersecting: true }]));
  await Promise.resolve();
  assert.equal(idleCalls, 0, 'observer must not initialize in the animation frame');
  assert.equal(activeCalls, 0);
  activeTarget.dispatchEvent(new Event('focusin'));
  assert.equal(await loadActive(), 1);
  endLayoutMotion(panels[0]);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(idleCalls, 0, 'another panel is still animating');
  endLayoutMotion(panels[1]);
  assert.equal(idleCalls, 0, 'transition completion must yield before initialization');
  await idleLoaded;
  assert.equal(idleCalls, 1);
  assert.equal(activeCalls, 1);
});
