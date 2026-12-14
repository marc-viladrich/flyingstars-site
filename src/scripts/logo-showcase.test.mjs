// Logo-Schaufenster (08.12.2026): Daten vollständig und gültig, Reihenfolge wie bestellt, jedes Logo aufrecht und mittig
// auf der echten Bühne (show-field.js mit derselben Platzierung wie im Konfigurator, logo-stage.mjs).
// Aufruf: node --test src/scripts/logo-showcase.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createTranslator } from '../i18n/ui.mjs';
import { SHOWCASE_FILTERS, SHOWCASE_URL, DRAFTS_URL, orderShowcase, filterShowcase, inFilter, badgeKind, decodeLogo, loadShowcase, showcaseLogoMotion, PUMA_JUMP_HOLD, PUMA_JUMP_PHASES } from './logo-showcase.mjs';
import { LIMITS } from './show-flight.js';
import { logoFrame, LOGO_AREA } from './logo-stage.mjs';
import { createField } from './show-field.js';

const file = new URL('../../public/media/logo-modus/showcase-logos.json', import.meta.url);
const text = fs.readFileSync(file, 'utf8'), data = JSON.parse(text);

test('Schaufenster: kuratierte Logos mit gültigen Punkten, Farben und Drohnenzahlen, klein genug zum sofortigen Laden', () => {
  assert.equal(data.version, 1);
  assert.equal(data.logos.length, 37);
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
  assert.equal(realCount, 33);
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
  assert.equal(filterShowcase(ordered, 'real').length, 33);
  assert.equal(filterShowcase(ordered, 'city').length, 6);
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

// Die 250 Leuchtpunkte stammen aus der FlyingStars-Abbildung „Stadtwappen Drohnenshow“,
// Stadtteilzeitung bunt und komplex 3/2025, PDF-Seite 6 (Bildobjekt 130, 315 × 254 px).
// https://www.eisenhuettenstadt.de/media/custom/2852_6701_1.PDF#page=6
test('Eisenhüttenstadt: Stadtwappen aus der Jubiläumsshow mit 250 Drohnen und lokalisiertem Bühnenlabel', async () => {
  const id = 'eisenhuettenstadt';
  const fetcher = async (url) => ({ ok: true, json: async () => (url === SHOWCASE_URL ? data : { logos: [] }) });
  const ordered = await loadShowcase(fetcher, id);
  const logo = ordered.find((item) => item.id === id);
  assert.equal(logo.label, 'Eisenhüttenstadt');
  assert.equal(badgeKind(logo), 'real');
  for (const filter of SHOWCASE_FILTERS) assert.ok(filterShowcase(ordered, filter).includes(logo));

  const points = decodeLogo(logo);
  assert.equal(points.length, 250);
  assert.ok(logo.aspect > 0.8 && logo.aspect < 0.9, 'Hochformat des Schilds');
  const groupCounts = [0, 0, 0, 0];
  for (let i = 2; i < logo.pts.length; i += 3) groupCounts[logo.pts[i]]++;
  assert.deepEqual(groupCounts, [47, 138, 43, 22], 'Schildrand, Stadtmotiv und beide Blautöne');
  const coords = points.map(([x, y]) => `${x},${y}`);
  assert.equal(new Set(coords).size, points.length);

  for (const [locale, caption] of Object.entries({ de: 'mit 250 Drohnen', en: 'with 250 drones', nl: 'met 250 drones' })) {
    assert.equal(createTranslator(locale)('logoShowcase.caption', { name: logo.label, n: logo.n }), `${logo.label} ${caption}`);
  }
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

// Runde 8 (Marc, 14.12.2026: „Der Puma von der PUMA-Show macht so einen Sprung … auch direkt im Konfigurator-Teaser
// und im Logo-Konfigurator einbauen“): Wächter für den geriggten PUMA-Sprung (puma-jump.mjs).
test('PUMA-Sprung: ≥ 3 Phasen, Abdruck aus dem Stand, exakte Endpose, begrenzte Geschwindigkeit/Beschleunigung, reduced-motion steht, andere Logos statisch', (t) => {
  const puma = data.logos.find((l) => l.id === 'puma');
  const pts = decodeLogo(puma);
  const motion = showcaseLogoMotion('puma', pts, { reducedMotion: () => false });
  assert.ok(motion, 'PUMA erhält Sprung-Animation');
  assert.equal(motion.hold, PUMA_JUMP_HOLD);
  assert.ok(PUMA_JUMP_PHASES.length >= 3, `mindestens 3 Sprungphasen (${PUMA_JUMP_PHASES.length})`);
  for (let i = 0; i < PUMA_JUMP_PHASES.length; i++) {
    const ph = PUMA_JUMP_PHASES[i];
    assert.ok(ph.to > ph.from && ph.from > 0 && ph.to < motion.hold, `Phase ${ph.id}: gültiges Zeitfenster`);
    if (i > 0) assert.equal(ph.from, PUMA_JUMP_PHASES[i - 1].to, `Phase ${ph.id} schließt lückenlos an`);
  }
  // Andere Showcase-Logos bleiben unverändert statisch
  for (const otherId of ['flyingstars', 'eon', 'bmw', 'fckoeln', 'sparkasse', 'nfl']) {
    assert.equal(showcaseLogoMotion(otherId, pts), null, `${otherId} bleibt statisch`);
  }
  // Der Umbau endet direkt im Stand, der Sprung erst im Markenbild.
  const entry = motion.poseAt(0);
  assert.deepEqual(motion.poseAt(-1),entry);
  assert.deepEqual(motion.poseAt(PUMA_JUMP_PHASES[0].from),entry);
  assert.ok(entry[8][0] > pts[8][0]+0.3 && entry[8][1] < pts[8][1]-0.45);
  // Kein Zwischenstopp beim Übergang vom Abdruck zur Streckung.
  for (let t=0.25; t<PUMA_JUMP_PHASES.at(-1).to-0.45; t+=0.05) {
    const a=motion.poseAt(t), b=motion.poseAt(t+0.1);
    const travel=a.reduce((s,[x,y],j)=>s+Math.hypot(x-b[j][0],y-b[j][1]),0)/a.length;
    assert.ok(travel>0.004,'Sprung stockt bei '+t);
  }
  for (const tCheck of [PUMA_JUMP_PHASES.at(-1).to, motion.hold, motion.hold + 1]) {
    const p = motion.poseAt(tCheck);
    assert.equal(p.length, pts.length);
    for (let j = 0; j < pts.length; j++) {
      assert.equal(p[j][0], pts[j][0], `t=${tCheck} Punkt ${j} x unverändert`);
      assert.equal(p[j][1], pts[j][1], `t=${tCheck} Punkt ${j} y unverändert`);
      assert.equal(p[j][2], pts[j][2], `t=${tCheck} Punkt ${j} z unverändert`);
    }
  }
  // Standpose (f133): Vorder- und Hinterpfoten auf gemeinsamer Bodenlinie, Schwanz tief, kompakte Hüllbox
  const standStart = motion.poseAt(PUMA_JUMP_PHASES[0].from);
  const frontPawY = Math.min(...[49, 50, 51, 5, 4].map((i) => standStart[i][1]));
  const hindPawY = Math.min(...[1, 24, 25, 23].map((i) => standStart[i][1]));
  assert.ok(Math.abs(frontPawY - hindPawY) <= 0.05, `gemeinsame Bodenlinie: Vorderpfote ${frontPawY.toFixed(3)} vs. Hinterpfote ${hindPawY.toFixed(3)}`);
  assert.ok(pts[85][1] - standStart[85][1] > 0.55, `Schwanz im Stand tief (${standStart[85][1].toFixed(2)} vs. Logo ${pts[85][1].toFixed(2)})`);
  const fxs = motion.fitPts.map((p) => p[0]), fys = motion.fitPts.map((p) => p[1]);
  assert.ok(Math.max(...fxs) - Math.min(...fxs) <= 2.2, `Hüllbox-Breite kompakt (${(Math.max(...fxs) - Math.min(...fxs)).toFixed(3)})`);
  assert.ok(Math.max(...fys) - Math.min(...fys) <= 1.65, `Hüllbox-Höhe kompakt (${(Math.max(...fys) - Math.min(...fys)).toFixed(3)})`);
  // Alle drei Phasen bewegen die Figur deutlich (Stand → Absprung → Streckung: diagonal nach links-oben)
  const centroid = (list) => [list.reduce((s, p) => s + p[0], 0) / list.length, list.reduce((s, p) => s + p[1], 0) / list.length];
  const stand = motion.poseAt(PUMA_JUMP_PHASES[0].to);
  const push = motion.poseAt(PUMA_JUMP_PHASES[1].to);
  const end = motion.poseAt(PUMA_JUMP_PHASES[2].to);
  const cStand = centroid(stand), cPush = centroid(push), cEnd = centroid(end);
  assert.ok(cStand[0] > cPush[0] && cPush[0] > cEnd[0], `Sprung wandert nach vorn-links (${cStand[0].toFixed(2)} → ${cPush[0].toFixed(2)} → ${cEnd[0].toFixed(2)})`);
  assert.ok(cStand[1] < cPush[1] && cPush[1] < cEnd[1], `Sprung steigt nach oben (${cStand[1].toFixed(2)} → ${cPush[1].toFixed(2)} → ${cEnd[1].toFixed(2)})`);
  // Geschwindigkeit und Beschleunigung im gesamten Ablauf (60 Hz) unter den Fluggrenzen (keine Teleports)
  const dt = 1 / 60;
  let maxSpeed = 0, maxAccel = 0, prev2 = null, prev1 = null;
  for (let s = 0; s <= Math.round(motion.hold / dt); s++) {
    const cur = motion.poseAt(s * dt);
    if (prev1) {
      for (let j = 0; j < cur.length; j++) {
        const vx = (cur[j][0] - prev1[j][0]) / dt, vy = (cur[j][1] - prev1[j][1]) / dt;
        maxSpeed = Math.max(maxSpeed, Math.hypot(vx, vy));
        if (prev2) {
          const pvx = (prev1[j][0] - prev2[j][0]) / dt, pvy = (prev1[j][1] - prev2[j][1]) / dt;
          maxAccel = Math.max(maxAccel, Math.hypot(vx - pvx, vy - pvy) / dt);
        }
      }
    }
    prev2 = prev1; prev1 = cur;
  }
  assert.ok(maxSpeed > 0.2 && maxSpeed <= LIMITS.speed, `max. Geschwindigkeit ${maxSpeed.toFixed(3)} u/s (Grenze ${LIMITS.speed})`);
  assert.ok(maxAccel <= LIMITS.accel, `max. Beschleunigung ${maxAccel.toFixed(3)} u/s² (Grenze ${LIMITS.accel})`);
  // prefers-reduced-motion: Logo steht zu jedem Zeitpunkt (auch bei t = 2,5 s wie in show-field.js settle())
  const stillMotion = showcaseLogoMotion('puma', pts, { reducedMotion: () => true });
  for (const tCheck of [0, 2.5, 3.20, 4.70, 5.95, motion.hold]) {
    const p = stillMotion.poseAt(tCheck);
    for (let j = 0; j < pts.length; j++) {
      assert.equal(p[j][0], pts[j][0], `reduced-motion t=${tCheck} Punkt ${j} x`);
      assert.equal(p[j][1], pts[j][1], `reduced-motion t=${tCheck} Punkt ${j} y`);
    }
  }
  // Ganze Sprungbahn bleibt auf Desktop- und Mobilbühne innerhalb der Grenzen
  for (const st of [{ name: '1440', W: 844, H: 600 }, { name: '390', W: 390, H: 422 }]) {
    const saved = new Map(), set = (k, v) => { saved.set(k, Object.getOwnPropertyDescriptor(globalThis, k)); Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: v }); };
    const ctx = { setTransform() {}, clearRect() {}, fillRect() {}, createRadialGradient: () => ({ addColorStop() {} }), drawImage() {} };
    set('window', {}); set('devicePixelRatio', 1); set('matchMedia', () => ({ matches: false, addEventListener() {} }));
    set('document', { hidden: false, documentElement: { classList: { contains: () => false } }, addEventListener() {}, createElement: () => ({ getContext: () => ctx }) });
    set('IntersectionObserver', class { observe() {} }); set('requestAnimationFrame', () => 1); set('cancelAnimationFrame', () => {});
    const field = createField({ dataset: {}, getContext: () => ctx, getBoundingClientRect: () => ({ width: st.W, height: st.H }) }, { view: () => ({ top: 8, bottom: 0 }), fitProjected: true });
    for (const tCheck of [0, 1, 2, 2.5, 3, 3.5, 4, motion.hold]) {
      field.show({ beats: [{ pts: motion.poseAt(tCheck), hold: Infinity, ...logoFrame(motion.fitPts, st) }] }, pts.length, 1, { instant: true });
      for (const [x, y] of field.screenOf()) {
        assert.ok(x >= 0 && x <= st.W && y >= 0 && y <= st.H, `PUMA-Sprung ${st.name} t=${tCheck} außerhalb (${x.toFixed(1)}, ${y.toFixed(1)})`);
      }
    }
    for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
  }
});
