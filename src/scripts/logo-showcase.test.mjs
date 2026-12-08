// Logo-Schaufenster (08.12.2026): Daten vollständig und gültig, Reihenfolge wie bestellt, jedes Logo aufrecht und mittig
// auf der echten Bühne (show-field.js mit derselben Platzierung wie im Konfigurator, logo-stage.mjs).
// Aufruf: node --test src/scripts/logo-showcase.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { SHOWCASE_FILTERS, SHOWCASE_URL, DRAFTS_URL, orderShowcase, filterShowcase, inFilter, badgeKind, decodeLogo, loadShowcase } from './logo-showcase.mjs';
import { logoFrame, LOGO_AREA } from './logo-stage.mjs';
import { createField } from './show-field.js';

const file = new URL('../../public/media/logo-modus/showcase-logos.json', import.meta.url);
const text = fs.readFileSync(file, 'utf8'), data = JSON.parse(text);

test('Schaufenster: kuratierte Logos mit gültigen Punkten, Farben und Drohnenzahlen, klein genug zum sofortigen Laden', () => {
  assert.equal(data.version, 1);
  assert.equal(data.logos.length, 36);
  assert.equal(new Set(data.logos.map((l) => l.id)).size, data.logos.length, 'Ids eindeutig');
  assert.ok(!data.logos.some((l) => ['oslofjord', 'vercel', 'facc', 'afdtonne', 'keinherzfuernazis', 'nike', 'apple', 'adidas', 'ikea', 'mcdonalds', 'wwf', 'cupra', 'berlin', 'bremen', 'erfurt', 'frankfurt', 'kiel', 'magdeburg', 'nrw', 'rlp', 'sachsen', 'sachsenanhalt', 'schleswigholstein', 'thueringen'].includes(l.id)), 'fremde & unveröffentlichte Entwurfs-Logos bleiben weg');
  assert.ok(gzipSync(text).length < 40 * 1024, `gzip ${gzipSync(text).length} B`);
  for (const l of data.logos) {
    assert.ok(l.label && typeof l.label === 'string', `${l.id}: Name`);
    assert.ok(['real', 'city', 'brand'].includes(l.category), `${l.id}: Kategorie ${l.category}`);
    assert.ok(Number.isInteger(l.n) && l.n >= 50 && l.n <= 300, `${l.id}: Drohnenzahl ${l.n}`);
    assert.equal(l.pts.length, l.n * 3, `${l.id}: n = Zahl der Punkte`);
    assert.ok(l.palette.length > 0 && l.palette.every((c) => /^#[0-9a-f]{6}$/i.test(c)), `${l.id}: Palette`);
    let long = 0;
    for (let i = 0; i < l.pts.length; i += 3) {
      const [x, y, c] = [l.pts[i], l.pts[i + 1], l.pts[i + 2]];
      assert.ok(Number.isInteger(x) && Number.isInteger(y) && Math.abs(x) <= 1000 && Math.abs(y) <= 1000, `${l.id}: Punkt ${i / 3}`);
      assert.ok(Number.isInteger(c) && c >= 0 && c < l.palette.length, `${l.id}: Farbindex ${c}`);
      long = Math.max(long, Math.abs(x), Math.abs(y));
    }
    assert.ok(long >= 990, `${l.id}: lange Seite füllt [-1, 1] (${long})`);
  }
});

test('Durchlauf: FlyingStars zuerst, dann echte Shows A–Z, dann Beispiele & Städte A–Z; Filter decken alles ab', async () => {
  const ordered = await loadShowcase(async () => ({ ok: true, json: async () => data }));
  assert.equal(ordered[0].id, 'flyingstars');
  const realCount = ordered.filter((l) => l.category === 'real').length;
  assert.equal(realCount, 32);
  assert.ok(ordered.slice(0, realCount).every((l) => l.category === 'real'), 'alle echten Shows stehen vorn');
  assert.ok(ordered.slice(realCount).every((l) => l.category !== 'real'), 'alle übrigen stehen danach');
  const cmp = (a, b) => a.label.localeCompare(b.label, 'de', { sensitivity: 'base' });
  for (let i = 2; i < realCount; i++) assert.ok(cmp(ordered[i - 1], ordered[i]) <= 0, `Echte Shows A–Z: ${ordered[i - 1].label} <= ${ordered[i].label}`);
  for (let i = realCount + 1; i < ordered.length; i++) assert.ok(cmp(ordered[i - 1], ordered[i]) <= 0, `Beispiele A–Z: ${ordered[i - 1].label} <= ${ordered[i].label}`);
  assert.equal(ordered.length, data.logos.length);
  assert.deepEqual(new Set(ordered.map((l) => l.id)), new Set(data.logos.map((l) => l.id)));
  assert.deepEqual(orderShowcase(data.logos).map((l) => l.id), ordered.map((l) => l.id));
  for (const f of SHOWCASE_FILTERS) assert.ok(ordered.some((l) => inFilter(l, f)), `Filter ${f} leer`);
  assert.equal(filterShowcase(ordered, 'all').length, data.logos.length);
  assert.equal(filterShowcase(ordered, 'real').length, 32);
  assert.equal(filterShowcase(ordered, 'city').length, 5);
  const cities = filterShowcase(ordered, 'city');
  for (let i = 1; i < cities.length; i++) assert.ok(cmp(cities[i - 1], cities[i]) <= 0, `Städte & Länder A–Z: ${cities[i - 1].label} <= ${cities[i].label}`);
  for (const l of ordered) assert.ok(['real', 'city'].some((f) => inFilter(l, f)), `${l.id} in keinem Filter`);
  const nieheim = ordered.find((l) => l.id === 'nieheim');
  assert.ok(inFilter(nieheim, 'real') && inFilter(nieheim, 'city'), 'nieheim: Echte Show und Stadt');
  for (const freeSym of ['bayern', 'franken', 'hamburg', 'hessen']) {
    const entry = ordered.find((l) => l.id === freeSym);
    assert.ok(entry && entry.category === 'city' && !inFilter(entry, 'real') && inFilter(entry, 'city'), `${freeSym}: unten bei Städte & Länder`);
  }
  for (const realBrand of ['bosch', 'dkb', 'eon', 'puma', 'sparkasse', 'spotify', 'volkswagen', 'duisburg', 'ruhrort', 'amazon', 'fckoeln', 'joynext']) {
    assert.equal(ordered.find((l) => l.id === realBrand)?.category, 'real', `${realBrand}: Echte Show`);
    assert.equal(badgeKind(ordered.find((l) => l.id === realBrand)), 'real', `${realBrand}: Badge Echte Show`);
  }
  assert.equal(badgeKind(ordered.find((l) => l.id === 'flyingstars')), 'real');
  assert.equal(badgeKind(ordered.find((l) => l.id === 'hamburg')), 'city');
});

test('Entwürfe: separate Datei bleibt ohne ?entwurf außen vor, ?entwurf=<id> lädt nur dieses Motiv, ?entwurf=alle lädt alle 12', async () => {
  const draftFile = new URL('../../public/media/logo-modus/showcase-entwuerfe.json', import.meta.url);
  const draftData = JSON.parse(fs.readFileSync(draftFile, 'utf8'));
  assert.equal(draftData.logos.length, 12);
  const fakeFetch = async (url) => ({ ok: true, json: async () => (url === DRAFTS_URL ? draftData : data) });
  const onlyFfm = await loadShowcase(fakeFetch, 'frankfurt');
  assert.equal(onlyFfm.length, data.logos.length + 1);
  assert.ok(onlyFfm.some((l) => l.id === 'frankfurt') && !onlyFfm.some((l) => l.id === 'kiel'));
  const withAll = await loadShowcase(fakeFetch, 'alle');
  assert.equal(withAll.length, data.logos.length + 12);
});

test('decodeLogo: Bildkoordinaten (y nach unten) werden Himmelskoordinaten (y nach oben), Farben aus der Palette', () => {
  const pts = decodeLogo({ palette: ['#ff8000', '#0000ff'], pts: [-1000, -500, 0, 250, 1000, 1] });
  assert.deepEqual(pts, [[-1, 0.5, 0, 255, 128, 0], [0.25, -1, 0, 0, 0, 255]]);
});

// gemessen auf der echten Bühne wie in logo-stage.test.mjs (Logo-Modus: Steuerleiste ausgeblendet, view oben 8 px)
function screenOf(t, pts, st) {
  const saved = new Map(), set = (k, v) => { saved.set(k, Object.getOwnPropertyDescriptor(globalThis, k)); Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: v }); };
  t.after(() => { for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } });
  const ctx = { setTransform() {}, clearRect() {}, fillRect() {}, createRadialGradient: () => ({ addColorStop() {} }), drawImage() {} };
  set('window', {}); set('devicePixelRatio', 1); set('matchMedia', () => ({ matches: false, addEventListener() {} }));
  set('document', { hidden: false, documentElement: { classList: { contains: () => false } }, addEventListener() {}, createElement: () => ({ getContext: () => ctx }) });
  set('IntersectionObserver', class { observe() {} }); set('requestAnimationFrame', () => 1); set('cancelAnimationFrame', () => {});
  const field = createField({ dataset: {}, getContext: () => ctx, getBoundingClientRect: () => ({ width: st.W, height: st.H }) }, { view: () => ({ top: 8, bottom: 0 }), fitProjected: true });
  field.show({ beats: [{ pts, hold: Infinity, ...logoFrame(pts, st) }] }, pts.length, 1, { instant: true });
  return field.screenOf();
}

for (const st of [{ name: '1440', W: 844, H: 600 }, { name: '390', W: 390, H: 422 }]) {
  test(`Schaufenster ${st.name}: jedes Logo aufrecht, mittig und ganz in der Bühne`, (t) => {
    for (const logo of data.logos) {
      const pts = decodeLogo(logo), xy = screenOf(t, pts, st), tag = `${logo.id} ${st.name}`;
      const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
      const box = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
      // aufrecht und nicht gespiegelt: Bildschirm-y wächst mit Daten-y (nach unten), Bildschirm-x mit Daten-x
      let sy = 0, sx = 0;
      xy.forEach((p, i) => { sy += (p[1] - (box.top + box.bottom) / 2) * logo.pts[i * 3 + 1]; sx += (p[0] - (box.left + box.right) / 2) * logo.pts[i * 3]; });
      assert.ok(sy > 0, `${tag}: steht auf dem Kopf`);
      assert.ok(sx > 0, `${tag}: gespiegelt`);
      assert.ok(box.left >= 0 && box.right <= st.W && box.top >= 0 && box.bottom <= st.H, `${tag}: außerhalb der Bühne`);
      const top = LOGO_AREA.top * st.H, bottom = LOGO_AREA.bottom * st.H;
      assert.ok(Math.abs((box.top - top) - (bottom - box.bottom)) <= 0.03 * st.H + 2, `${tag}: nicht mittig (oben ${(box.top - top).toFixed(0)}, unten ${(bottom - box.bottom).toFixed(0)})`);
      assert.ok(Math.abs((box.left + box.right) / 2 - st.W / 2) <= 0.03 * st.W + 2, `${tag}: seitlich nicht mittig`);
    }
  });
}
