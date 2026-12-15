import test from 'node:test';
import assert from 'node:assert/strict';
import { createField } from './show-field.js';
import { prepareQuietLight } from './show-playback-motion.js';

const points = (n) => Array.from({ length: n }, (_, i) => [
  Math.cos(i * 2.399) * Math.sqrt((i + 1) / n),
  Math.sin(i * 2.399) * Math.sqrt((i + 1) / n) * 0.7, 0, 240, 180, 90,
]);
const scene = (n, extra = {}) => ({ beats: [{ pts: points(n), hold: Infinity, ...extra }] });

function fixture(t, options) {
  const saved = new Map();
  const set = (key, value) => { saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value }); };
  t.after(() => { for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } });
  let callback, ms = 0, onReduce;
  const reduced = { matches: false, addEventListener(_type, fn) { onReduce = fn; } };
  const ctx = { setTransform() {}, clearRect() {}, fillRect() {}, createRadialGradient: () => ({ addColorStop() {} }),
    drawImage(_image, ...coords) { assert.ok(coords.every(Number.isFinite), 'every painted coordinate is finite'); } };
  set('window', { __showTrace: [] }); set('devicePixelRatio', 1);
  set('matchMedia', () => reduced);
  set('document', { hidden: false, documentElement: { classList: { contains: () => false } }, addEventListener() {}, createElement: () => ({ getContext: () => ctx }) });
  set('IntersectionObserver', class { observe() {} });
  set('requestAnimationFrame', (fn) => { callback = fn; return 1; });
  set('cancelAnimationFrame', () => { callback = null; });
  const canvas = { dataset: {}, getContext: () => ctx, getBoundingClientRect: () => ({ width: 900, height: 600 }) };
  const field = createField(canvas, options);
  const advance = (frames = 1, delta = 100) => { for (let i = 0; i < frames && callback; i++) { const fn = callback; callback = null; fn(ms += delta); } };
  const complete = (n) => {
    assert.equal(canvas.dataset.lit, String(n));
    const coords = field.screenOf();
    assert.equal(coords.length, n);
    assert.ok(coords.every((p) => p?.length === 2 && p.every(Number.isFinite)));
    assert.equal(new Set(coords.map((p) => p.join(','))).size, n, 'all distinct places are assigned');
  };
  const reduce = (matches) => { reduced.matches = matches; onReduce?.(); };
  return { field, canvas, advance, complete, reduce };
}

test('capacity grows beyond 1,000 twice, renders every point and clears the tail on instant shrink', (t) => {
  const { field, complete } = fixture(t);
  for (const n of [300, 1001, 11761, 100, 1000]) { field.show(scene(n), n, 1, { instant: true }); complete(n); }
});

test('growth during a running flight preserves airborne positions and initializes new drones dark', (t) => {
  const { field, canvas, advance, complete } = fixture(t);
  field.show(scene(300), 300, 1, { instant: true });
  field.show(scene(400), 400, 1, { cloud: true }); advance(5);
  const before = window.__showTrace.at(-1)[1];
  field.show(scene(11761), 11761, 1, { cloud: true });
  assert.ok(Number(canvas.dataset.lit) <= 400, 'new capacity is dark until takeoff');
  advance(1, 0);
  const after = window.__showTrace.at(-1)[1];
  assert.deepEqual(after.slice(0, before.length), before, 'growth preserves positions at the transition boundary');
  assert.ok(after.every(Number.isFinite));
  advance(120); complete(11761);
  field.show(scene(100), 100); advance(120); complete(100);
});

test('future beats reserve capacity and normal large transitions assign every slot', (t) => {
  const { field, advance, complete } = fixture(t);
  field.show({ beats: [{ pts: points(100), segment: 0, hold: Infinity }, { pts: points(1001), segment: 1, hold: Infinity }, { pts: points(11761), segment: 2, hold: Infinity }] }, 100, 1, { instant: true });
  complete(100);
  field.goto(1); advance(120); complete(1001);
  field.goto(2); advance(120); complete(11761);
  field.goto(0); advance(120); complete(100);
});

for (const [label, first, second, cloud] of [
  ['growing group', 1100, 11761, false],
  ['shrinking group', 11761, 1100, false],
  ['partial cloud', 1100, 11761, ['rebuilt']],
]) test(`Hilbert matching covers rectangular ${label} transitions`, (t) => {
  const { field, advance, complete } = fixture(t);
  const beat = (n) => ({ pts: points(n), groups: [{ name: 'kept', count: Math.floor(n / 2) }, { name: 'rebuilt', count: n - Math.floor(n / 2) }], hold: Infinity, cloud });
  field.show({ beats: [{ ...beat(first), segment: 0 }, { ...beat(second), segment: 1 }] }, first, 1, { instant: true });
  field.goto(1); advance(120); complete(second);
  // Automatic changes also exercise partial-cloud matching, unlike goto().
  field.show({ beats: [{ ...beat(first), segment: 0, hold: 0, shimmer: true }, { ...beat(second), segment: 1 }] }, first, 1, { instant: true });
  advance(150); complete(second);
});

test('growth retains drones still leaving after an interrupted shrink', (t) => {
  const { field, advance, complete } = fixture(t);
  field.show(scene(1001), 1001, 1, { instant: true });
  field.show(scene(100), 100); advance(4);
  assert.equal(window.__showTrace.at(-1)[4], 1001, 'the old tail is still airborne');
  field.show(scene(11761), 11761); advance(120); complete(11761);
  field.show(scene(300), 300); advance(120); complete(300);
});

test('a scene without pictures leaves the current picture standing and keeps the clock running', (t) => {
  const { field, advance, complete } = fixture(t);
  assert.doesNotThrow(() => field.show({ beats: [] }, 100), 'nothing shown yet');
  field.show(scene(120), 120, 1, { instant: true }); complete(120);
  assert.doesNotThrow(() => { field.show({ beats: [] }, 100); field.show(undefined, 100); advance(30); });
  complete(120);
});

// Runde 7 (Marc, 13.12.2026): Die erste Ansicht (instant) steht im laufenden Ablauf genau auf dem verlangten Bild, nicht am
// Ende seines Motivs. Bei Winter & Silvester begann der Konfigurator sonst mit dem Stern am Ende der Geschichte
// Schneeflocke → Lichterbaum → Stern. Angehalten (oder bei reduzierter Bewegung) steht weiter das Ende des Motivs.
test('instant shows the requested beat while playing and the end of its motif only when held', (t) => {
  const { field, canvas } = fixture(t);
  const story = () => ({ beats: [0, 0, 0, 1].map((segment) => ({ pts: points(120), segment, hold: 2 })), loopTo: 0 });
  field.show(story(), 120, 1, { instant: true, at: 0 });
  assert.equal(canvas.dataset.beat, '0', 'erste Ansicht beim ersten Bild des ersten Motivs');
  field.setPaused(true);
  field.show(story(), 120, 1, { instant: true, at: 0 });
  assert.equal(canvas.dataset.beat, '2', 'angehalten: das fertige Motiv');
});

test('the configurator starts the authored clock at zero and pauses the exact frame', (t) => {
  const { field, advance, reduce } = fixture(t, { playFromStart: true });
  const beat = { pts: points(24), hold: 3 };
  beat.quietLight = prepareQuietLight(beat);
  const scene = { beats: [beat], loopTo: 0 };
  field.show(scene, 24, 1, { instant: true });
  const start = field.drones(24);
  advance(9);
  const moving = field.drones(24);
  assert.notDeepEqual(moving, start);
  assert.ok(field.timeline().frac > 0 && field.timeline().frac < 0.4);
  field.setPaused(true);
  advance(10);
  assert.deepEqual(field.drones(24), moving);
  field.setPaused(false);
  advance(3);
  assert.notDeepEqual(field.drones(24), moving);
  reduce(true);
  const still = field.drones(24);
  advance(10);
  assert.deepEqual(field.drones(24), still);
  assert.deepEqual(still, start, 'reduced motion presents the base lighting');
});

test('the field skips an automatic flight between matching authored chapter poses', (t) => {
  const { field, canvas, advance } = fixture(t, { playFromStart: true });
  const base = points(24);
  const first = { pts: base, hold: 1, live: (p, j, time, out) => { out[0] += 0.05 * Math.min(1, time); } };
  const second = { pts: base.map(([x, ...other]) => [x + 0.05, ...other]), seamless: true, hold: 1 };
  field.show({ beats: [first, second] }, 24, 1, { instant: true });
  advance(13);
  assert.equal(canvas.dataset.beat, '1');
  assert.equal(canvas.dataset.flight, '0.00');
});

test('Vorschau hebt dunkle Farben und Halbtöne an, Schwarz und Weiß bleiben erhalten', t => {
  const { field } = fixture(t, { balanceLights: true });
  const blue = [30, 60, 255];
  const levels = [0, 0.025, 0.3, 0.4, 0.6, 1, 1];
  const pts = points(levels.length).map((p, i) => [...p.slice(0, 3), ...(i === 6 ? [255, 255, 255] : blue)]);
  field.show({ beats: [{ pts, live(_p, j, _t, out) { out[3] = levels[j]; } }] }, pts.length, 1, { instant: true });
  const light = field.drones(pts.length).map(p => p[2]);
  assert.equal(light[0], 0);
  assert.ok(Math.abs(light[1] - levels[1]) < 1e-6);
  assert.ok(light[2] > 0.45 && light[2] < light[3] && light[3] < light[4]);
  assert.ok(light[5] > 1.15 && light[5] < 1.5);
  assert.equal(light[6], 1);
});

test('Originalspuren bekommen in den Vorschauen mehr Licht, dunkle LED-Pixel bleiben aus', t => {
  const { field } = fixture(t, { balanceLights: true });
  const pts = points(3).map((p, i) => [...p.slice(0, 3), ...(i === 2 ? [255, 255, 255] : [100, 0, 255])]);
  const sample = original => {
    const live = (_p, j, _t, out) => { out[3] = [0, 0.38, 1][j]; };
    field.show({ beats: [{ pts, original, live }] }, pts.length, 1, { instant: true });
    return field.drones(pts.length).map(p => p[2]);
  };
  const generated = sample(false);
  const clip = sample(true);
  assert.equal(clip[0], 0);
  assert.ok(clip[1] > 1.2 && clip[1] > generated[1]);
  assert.equal(clip[2], 1);
});
