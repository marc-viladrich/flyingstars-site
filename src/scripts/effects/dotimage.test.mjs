// Wächter für den Lichtpunkt-Versatz (Marc, 31.10.2026): Ein Bildpunkt muss im Foto (object-fit: cover + object-position)
// und in den Lichtpunkten an derselben Stelle des Rahmens landen, für jede Rahmengröße und jede object-position.
// Vorher verrutschten die Lichtpunkte bei srcset (falscher Maßstab), bei object-position ≠ Mitte (Team auf dem Handy)
// und um bis zu eine Zelle (Ausschnitt über das Raster statt über den Rahmen gerechnet).
import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.document ??= { documentElement: { classList: { contains: () => false } } };
globalThis.matchMedia ??= () => ({ matches: false });
const { clipSample, coverCrop } = await import('./dotimage.js');

// Wo landet Bildpunkt (u, v) im Rahmen? Foto: CSS-Regel für object-fit: cover
const photoAt = (nw, nh, W, H, pos, u, v) => { const k = Math.max(W / nw, H / nh); return [(u - (nw - W / k) * pos.x) * k, (v - (nh - H / k) * pos.y) * k]; };
// Lichtpunkte: Zelle des Rasters, aus der der Bildpunkt abgetastet wird
const dotsAt = (c, u, v, step, cols, rows) => [c.gx + ((u - c.sx) / c.sw) * cols * step, c.gy + ((v - c.sy) / c.sh) * rows * step];

const cases = [
  [1920, 1281, 429, 322, { x: 0.5, y: 0.5 }, 8],
  [640, 480, 340, 255, { x: 0.5, y: 0.5 }, 8],
  [800, 1000, 342, 256, { x: 0.5, y: 0.25 }, 6], // Team-Porträt auf dem Handy (4:3-Rahmen, Ausschnitt oben)
  [800, 1000, 120, 120, { x: 0.5, y: 0.22 }, 4], // Gesichter an der Anfrage
  [2544, 1493, 1100, 619, { x: 0, y: 1 }, 10],
];
for (const [nw, nh, W, H, pos, step] of cases) {
  test(`gleiche Stelle in Foto und Lichtpunkten: ${nw}×${nh} in ${W}×${H}, Position ${pos.x}/${pos.y}`, () => {
    const cols = Math.ceil(W / step), rows = Math.ceil(H / step), c = coverCrop(nw, nh, W, H, cols, rows, step, pos);
    for (const [u, v] of [[nw * 0.5, nh * 0.5], [nw * 0.3, nh * 0.4], [nw * 0.62, nh * 0.55]]) {
      const [px, py] = photoAt(nw, nh, W, H, pos, u, v), [dx, dy] = dotsAt(c, u, v, step, cols, rows);
      assert.ok(Math.abs(px - dx) < 0.01 && Math.abs(py - dy) < 0.01, `Foto ${px.toFixed(2)}/${py.toFixed(2)} vs. Lichtpunkte ${dx.toFixed(2)}/${dy.toFixed(2)}`);
    }
  });
}

test('Raster deckt den ganzen Rahmen ab (kein dunkler Rand, kein Schnappen beim Zurückwechseln)', () => {
  for (const [W, H, step] of [[342, 428, 6], [429, 322, 8], [120, 120, 4], [1101, 619, 10]]) {
    const cols = Math.ceil(W / step), rows = Math.ceil(H / step), c = coverCrop(800, 1000, W, H, cols, rows, step);
    assert.ok(c.gx <= 0 && c.gy <= 0, `Raster beginnt innerhalb des Rahmens: ${c.gx}/${c.gy}`);
    assert.ok(cols * step >= W && rows * step >= H);
  }
});

// Runde 7 (Marc, 19.11.2026: „wenn wir diesen Effekt schon ohne Hover haben, macht es keinen Sinn, auch noch den
// Hover-Effekt zu nehmen“): Bilder hinter der festen Punktmaske (ecke-punkte.svg) bekommen keinen Lichtpunkt-Hover.
test('Bildkachel mit fester Punktmaske hat keinen Lichtpunkt-Hover', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const root = new URL('../../components/', import.meta.url);
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(new URL(`${e.name}/`, dir)) : e.name.endsWith('.astro') ? [new URL(e.name, dir)] : []);
  const masked = walk(root).filter((f) => readFileSync(f, 'utf8').includes('ecke-punkte.svg'));
  assert.ok(masked.length > 0, 'keine Komponente mit Punktmaske gefunden');
  for (const f of masked) assert.doesNotMatch(readFileSync(f, 'utf8'), /data-dot-(img|host)/, f.pathname);
});

test('Bitmap-Ausschnitt bleibt innerhalb der Bildkanten, auch wenn das Raster übersteht', () => {
  const crop = coverCrop(640, 480, 317, 238, 40, 30, 8);
  assert.ok(crop.sx < 0 && crop.sy < 0);
  const [x, y, w, h, dx, dy, dw, dh] = clipSample(crop, 640, 480, 160, 120);
  assert.deepEqual([x, y, w, h], [0, 0, 640, 480]);
  assert.ok(dx > 0 && dy > 0);
  assert.ok(dx + dw < 160 && dy + dh < 120);
  assert.ok(Math.abs(dw / w - 160 / crop.sw) < 1e-12);
  assert.ok(Math.abs(dh / h - 120 / crop.sh) < 1e-12);
});

test('Kalter Hover übernimmt die vorbereiteten Ebenen, ohne im Eingabe-Handler zu messen oder zu zeichnen', async (t) => {
  const idle = [], frames = [], events = {}, intersections = [];
  let reads = 0, sampled = 0, draws = 0, resize;
  const context = {
    beginPath() {}, arc() {}, fill() {}, fillRect() {}, setTransform() {}, clearRect() {},
    getImageData() { sampled++; return { data: new Uint8ClampedArray(4 * 4 * 4).fill(100) }; },
    drawImage() { draws++; },
  };
  const makeCanvas = () => ({ getContext: () => context, setAttribute() {} });
  const canvas = makeCanvas();
  const img = {
    complete: true, naturalWidth: 8, src: 'card.jpg', style: { opacity: '' },
    after() {}, addEventListener() {},
  };
  const host = { addEventListener(event, fn) { events[event] = fn; } };
  const wrap = {
    clientWidth: 8, clientHeight: 8, dataset: {},
    querySelector: () => img, closest: () => host,
  };
  const globals = {
    document: { documentElement: { classList: { contains: () => false } }, createElement: () => contextReady ? makeCanvas() : canvas },
    matchMedia: (query) => ({ matches: query.startsWith('(hover:') }),
    addEventListener() {},
    getComputedStyle() { reads++; return { objectPosition: '50% 50%', opacity: '1' }; },
    requestIdleCallback(callback) { idle.push(callback); },
    requestAnimationFrame(callback) { frames.push(callback); return frames.length; },
    Image: class { async decode() {} },
    createImageBitmap: async () => ({ width: 8, height: 8, close() {} }),
    ResizeObserver: class { constructor(callback) { resize = callback; } observe() {} },
    IntersectionObserver: class { constructor(callback) { intersections.push(callback); } observe() {} },
  };
  let contextReady = false;
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  t.after(() => {
    for (const key of Object.keys(globals)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else delete globalThis[key];
    }
  });
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const { dotImage } = await import('./dotimage.js?cold-hover');
  dotImage(wrap);
  contextReady = true;
  resize();
  intersections[0]([{ isIntersecting: true }]);
  assert.equal(idle.length, 1);

  events.pointerenter({ pointerType: 'mouse' });
  assert.equal(sampled, 0);
  assert.equal(reads, 0);
  assert.equal(frames.length, 0);

  while (idle.length) {
    idle.shift()({ timeRemaining: () => 10 });
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(sampled, 1);
  assert.ok(reads > 0);
  assert.equal(canvas.width, 8);
  assert.equal(frames.length, 1);
  const preparationDraws = draws;
  frames.shift()(16);
  assert.ok(draws > preparationDraws);
});
