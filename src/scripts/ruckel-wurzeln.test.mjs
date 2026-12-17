import { fileURLToPath } from 'node:url';
// Wächter für die Ruckel-Wurzeln vom 09.12.2026 (Messung Chromium 6× Drossel, LoAF, und WebKit ohne Drossel):
// 404-Formation im Build statt im Hauptthread, kein document.fonts.ready vor dem ersten Layout, Fotos für die Lichtpunkte
// aus dem Blob dekodiert, WebGL-Renderer der Show-Bühne vorab angelegt, keine :has()-Regel, die bei jeder DOM-Änderung
// die ganze Seite neu stylen lässt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Setzt Globale für einen Test und stellt sie danach wieder her. */
function withGlobals(t, globals) {
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  t.after(() => {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
}

test('404: die im Build gerechnete Formation ergibt dieselben Punkte wie der Planer im Browser', async () => {
  const { CHOPPER_COUNT } = await import('./effects/chopper.js');
  // Planer in einer eigenen Modulinstanz (so wie im Build)
  const planner = await import('./text-formation.js?planer');
  await planner.loadTextEngine();
  const r = planner.textFormation('404', CHOPPER_COUNT);
  assert.ok(r && r.pts.length === CHOPPER_COUNT);
  // so steht der Plan in der Seite (Chopper404.astro): Millimeter, x,y,x,y,…
  const mm = r.pts.flatMap(([x, y]) => [Math.round(x * 1000), Math.round(y * 1000)]);
  const pts = [];
  for (let i = 0; i < mm.length; i += 2) pts.push([mm[i] / 1000, mm[i + 1] / 1000]);
  // die Seite legt ihn in den Zwischenspeicher, formation() nimmt ihn ohne Planer
  const tf = await import('./text-formation.js');
  tf.primeTextFormation('404', CHOPPER_COUNT, pts);
  assert.ok(tf.hasTextFormation('404', CHOPPER_COUNT));
  const { formation } = await import('./formation/index.js');
  const got = await formation({ kind: 'text', text: '404' }, CHOPPER_COUNT); // Einstrich-Text: die Schrift der Seite spielt keine Rolle
  // erwartet: wie strokeText() mit dem ungerundeten Ergebnis des Planers
  const sc = 2 / Math.max(r.size[0], r.size[1]);
  const want = r.pts.map(([x, y]) => ({ x: x * sc, y: -y * sc }));
  assert.equal(got.length, want.length);
  let worst = 0;
  for (const w of want) worst = Math.max(worst, Math.min(...got.map((g) => Math.hypot(g.x - w.x, g.y - w.y))));
  // Bühne rund 2 Einheiten breit; 2e-5 sind auf einer 2560 px breiten Bühne weniger als ein Hundertstel Bildpunkt
  assert.ok(worst < 2e-5, `größte Abweichung ${worst}`);
});

test('scroll-frame fragt document.fonts.ready erst nach dem ersten Layout ab (sonst erzwingt Chromium es im Skript)', async (t) => {
  let readyReads = 0, observed;
  withGlobals(t, {
    window: { addEventListener() {} },
    document: {
      documentElement: { scrollHeight: 1000, clientHeight: 500 }, body: {},
      fonts: { get ready() { readyReads++; return new Promise(() => {}); }, addEventListener() {} },
    },
    requestAnimationFrame() {},
    ResizeObserver: class { constructor(callback) { observed = callback; } observe() {} },
  });
  const { onPageLayout } = await import('./scroll-frame.ts?fonts-after-layout');
  onPageLayout(() => {});
  assert.equal(readyReads, 0, 'kein Zugriff auf document.fonts.ready beim Start');
  observed([]);
  observed([]);
  assert.equal(readyReads, 1, 'genau einmal, im ersten ResizeObserver-Aufruf');
});

test('SliderNav fragt document.fonts.ready nicht beim Start ab', () => {
  const source = readFileSync(new URL('../components/SliderNav.astro', import.meta.url), 'utf8');
  const script = source.slice(source.indexOf('<script>')).split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
  const observer = script.slice(script.indexOf('new ResizeObserver('), script.indexOf('sizes.observe(track)'));
  assert.ok(observer.includes('document.fonts.ready'), 'die Abfrage steht im ResizeObserver');
  assert.equal(script.split('document.fonts.ready').length - 1, 1, 'nirgends sonst');
});

/** Lichtpunkt-Karte wie in dotimage.test.mjs, mit frei wählbarem fetch. Liefert, was createImageBitmap bekam. */
async function prepareCard(t, fetchImpl, tag) {
  const idle = [], intersections = [], bitmaps = [];
  let resize, images = 0;
  const context = { beginPath() {}, arc() {}, fill() {}, fillRect() {}, setTransform() {}, clearRect() {}, drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4 * 4 * 4).fill(100) }) };
  const makeCanvas = () => ({ getContext: () => context, setAttribute() {} });
  const img = { complete: true, naturalWidth: 8, src: 'https://flyingstars.example/_astro/karte.webp', style: { opacity: '' }, after() {}, addEventListener() {} };
  const wrap = { clientWidth: 8, clientHeight: 8, dataset: {}, querySelector: () => img, closest: () => ({ addEventListener() {} }) };
  withGlobals(t, {
    document: { documentElement: { classList: { contains: () => false } }, createElement: makeCanvas },
    matchMedia: (query) => ({ matches: query.startsWith('(hover:') }),
    addEventListener() {},
    getComputedStyle: () => ({ objectPosition: '50% 50%', opacity: '1' }),
    requestIdleCallback(callback) { idle.push(callback); },
    requestAnimationFrame() { return 1; },
    fetch: fetchImpl,
    Image: class { constructor() { images++; } async decode() {} },
    createImageBitmap: async (source) => { bitmaps.push(source); return { width: 8, height: 8, close() {} }; },
    ResizeObserver: class { constructor(callback) { resize = callback; } observe() {} },
    IntersectionObserver: class { constructor(callback) { intersections.push(callback); } observe() {} },
  });
  const { dotImage } = await import(`./effects/dotimage.js?${tag}`);
  dotImage(wrap);
  resize();
  intersections[0]([{ isIntersecting: true }]);
  for (let i = 0; i < 50 && (idle.length || !bitmaps.length); i++) {
    idle.shift()?.({ timeRemaining: () => 10 });
    await new Promise((resolve) => setImmediate(resolve));
  }
  return { bitmaps, images };
}

test('Lichtpunkte: das Foto wird aus dem Blob dekodiert (im Hintergrund), nicht aus einer <img>-Kopie', async (t) => {
  const blob = { kind: 'blob' }, requests = [];
  const { bitmaps, images } = await prepareCard(t, async (url, options) => { requests.push([url, options?.cache]); return { ok: true, blob: async () => blob }; }, 'blob');
  assert.deepEqual(requests, [['https://flyingstars.example/_astro/karte.webp', 'force-cache']]);
  assert.equal(bitmaps[0], blob);
  assert.equal(images, 0);
});

test('Lichtpunkte: scheitert das Laden, dekodiert die <img>-Kopie wie bisher', async (t) => {
  const { bitmaps, images } = await prepareCard(t, async () => { throw new TypeError('blocked'); }, 'fallback');
  assert.equal(images, 1);
  assert.equal(bitmaps.length, 1);
  assert.notEqual(bitmaps[0]?.kind, 'blob');
});

/** WebGL2-Attrappe: jede Methode ist ein No-op, Konstanten sind Zahlen. */
function fakeCanvas(webgl = true) {
  const calls = [], listeners = {};
  const gl = new Proxy({}, { get: (_, key) => (typeof key === 'string' && /^[A-Z0-9_]+$/.test(key) ? 1 : () => ({})) });
  const ctx2d = { clearRect() {}, drawImage() {} };
  const canvas = {
    width: 300, height: 150, ownerDocument: { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) },
    getContext(type) { calls.push(type); return type === 'webgl2' ? (webgl ? gl : null) : ctx2d; },
    addEventListener(type, fn) { listeners[type] = fn; },
  };
  return { canvas, calls, listeners, ctx2d };
}

test('Show-Bühne: ein vorbereiteter WebGL-Renderer wird übernommen, Kontext und Shader nur einmal', async () => {
  const { prepareFieldRenderer, createFieldRenderer } = await import('./show-field-renderer.js');
  const { canvas, calls, listeners } = fakeCanvas();
  prepareFieldRenderer(canvas);
  prepareFieldRenderer(canvas);
  assert.deepEqual(calls, ['webgl2']);
  let restored = 0;
  const renderer = createFieldRenderer(canvas, () => restored++);
  assert.deepEqual(calls, ['webgl2'], 'kein zweiter Kontext');
  assert.equal(typeof renderer.begin, 'function');
  listeners.webglcontextrestored();
  assert.equal(restored, 1, 'Wiederherstellung meldet sich beim Feld, das den Renderer übernommen hat');
  prepareFieldRenderer(canvas);
  assert.deepEqual(calls, ['webgl2'], 'eine Leinwand in Gebrauch wird nicht noch einmal vorbereitet');
});

test('Show-Bühne: ohne WebGL2 bleibt der 2D-Rückweg, auch nach der Vorbereitung', async () => {
  const { prepareFieldRenderer, createFieldRenderer } = await import('./show-field-renderer.js');
  const { canvas, calls } = fakeCanvas(false);
  prepareFieldRenderer(canvas);
  const renderer = createFieldRenderer(canvas, () => {});
  assert.deepEqual(calls, ['webgl2', '2d']);
  assert.equal(renderer.begin(10, 10), true);
});

test('keine :has()-Regel mit reinem Elementtyp in :not() (Chromium stylte dafür bei jeder DOM-Änderung die ganze Seite neu)', () => {
  // Gemessen auf der Startseite: .eco-proof:not(:has(img)) machte jede Klassen- oder Textänderung im Show-Teaser zu einer
  // Neuberechnung von 1173 Elementen (4,8 ms statt 0,8 ms ohne Drossel, bei jedem Beat)
  const root = fileURLToPath(new URL('..', import.meta.url)), offenders = [];
  const walk = (dir) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else if (/\.(css|astro)$/.test(name)) { const text = readFileSync(path, 'utf8'); for (const m of text.matchAll(/:not\(\s*:has\(\s*[a-z][a-z0-9-]*\s*\)\s*\)/g)) offenders.push(`${path.slice(root.length)}: ${m[0]}`); } } };
  walk(root);
  assert.deepEqual(offenders, []);
});
