// Vorschau auf allen Größen vom kleinen Kundenlogo bis zur Lichtwelle.
// Aufruf: node --test scripts/teaser-range.test.mjs
import './show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location ??= { pathname: '/' };
const { REELS, buildReel } = await import('../src/scripts/show-teaser.js');

for (const [reel, minLowRatio] of [['start', 0.5], ['marke', 0.65], ['hochzeit', 0.75]]) {
  test(`Teaser ${reel}: ausgewogene Mischung aus Kernbereich (<= 300) und Showstoppern`, () => {
    const items = REELS[reel].items;
    const name = (it) => it.motif ?? it.logoId ?? it.kind;
    const low = items.filter((it) => it.drones.some((n) => n <= 300));
    assert.ok(low.length / items.length >= minLowRatio, `${reel}: nur ${low.length} von ${items.length} Motiven <= 300`);
    assert.ok(new Set(items.map(name)).size >= 6, `${reel}: zu wenige Motive`);
  });
}

test('Teaser start: FlyingStars 100→200→300, Kundenlogos und Originalshow mit echten Punktbudgets', async () => {
  const items = REELS.start.items;
  assert.deepEqual(items[0].drones, [100, 200, 300]);
  assert.ok(items.some((it) => it.kind === 'showcaseLogo' && it.logoId === 'puma'));
  assert.ok(items.some((it) => it.kind === 'showcaseLogo' && it.logoId === 'fckoeln'));
  assert.ok(items.some(it => it.highlight === 'bokkenrijders'));
  const built = await buildReel('start');
  assert.ok(built.beats.length >= 16);
  const logo300 = built.beats.find((b) => b.reel?.kind === 'logo' && b.reel?.n === 300);
  assert.equal(logo300?.pts.length, 300);
  assert.ok(logo300?.live && logo300.original, 'FlyingStars-Logo aus der Originalshow');
  const { poseAt } = await import('../src/scripts/scenes/umbau.js');
  const { prepareScene } = await import('../src/scripts/scenes/index.js');
  const { DRONES_STEP } = await import('../src/content/price-model.mjs');
  const { LIT_MAX } = await import('../src/scripts/scenes/catalog-3d/load.js');
  const gt = built.beats.find(b => b.reel.motif === 'sportwagen');
  assert.ok(gt.reel.n > LIT_MAX && gt.reel.n - DRONES_STEP <= LIT_MAX);
  const configurator = await (await prepareScene({ build: 'tachoCarStory' }, gt.reel.n))();
  const car = configurator.beats.at(-1);
  assert.deepEqual(poseAt(gt, 2), poseAt(car, 2));
  for (const n of [1000, 1200, 800]) {
    const b = built.beats.find(b => b.reel.n === n);
    assert.equal(b?.pts.length, n);
    assert.equal(poseAt(b, b.hold / 2).filter(p => p[3] > 0.05).length, n);
  }
});

test('Teaser: das Standbild bei reduzierter Bewegung liegt im Ablauf, die Startseite steht auf den Bokkenrijders', () => {
  for (const [reel, { still, items }] of Object.entries(REELS)) assert.ok(still >= 0 && still < items.length, `${reel}: still ${still}`);
  assert.equal(REELS.start.items[REELS.start.still].motif, 'teufel');
});

// Runde 7 (Marc, 13.12.2026: „nicht den echten Preis, sondern wie vorher die Preis-Range mit Euro-Zeichen“): Die Teaser
// zeigen acht Euro-Zeichen; wie viele leuchten, folgt aus dem Ab-Preis des Preismodells 2027, nicht aus festen Grenzen.
test('Teaser: Euro-Stufen kommen aus dem Preismodell, von einem € bis zum vollen Satz', async () => {
  const { EURO_LEVELS, euroLevel } = await import('../src/scripts/teaser-euros.mjs');
  const { DRONES_MIN, DRONES_MAX, fromPrice } = await import('../src/content/price-model.mjs');
  const { euros } = await import('../src/scripts/show-teaser.js');
  assert.equal(EURO_LEVELS, 8);
  assert.equal(euroLevel(DRONES_MIN), 1, 'kleinste Show: ein €');
  assert.equal(euroLevel(DRONES_MAX), EURO_LEVELS, 'größte Show im Regler: alle €');
  for (let n = DRONES_MIN; n < DRONES_MAX; n += 10) {
    assert.ok(euroLevel(n + 10) >= euroLevel(n), `${n + 10} Drohnen nicht weniger € als ${n}`);
    assert.equal(euros(n), euroLevel(n), 'show-teaser.js nutzt dieselbe Stufe');
  }
  // der Kernbereich trägt eigene Stufen (100 → 150 → 200 → 300), die Höhepunkte darüber ebenso
  const steps = [100, 150, 200, 300, 400, 600, 1000].map(euroLevel);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] > steps[i - 1], `Stufen ${steps.join(' → ')}`);
  // jede Drohnenzahl der Abläufe hat eine Stufe im Bereich, und eine höhere Zahl nie weniger €
  for (const { items } of Object.values(REELS)) for (const n of items.flatMap((it) => it.drones)) {
    const e = euroLevel(n);
    assert.ok(e >= 1 && e <= EURO_LEVELS, `${n}: ${e}`);
    assert.ok(fromPrice(n) > 0);
  }
  // keine festen Preisgrenzen mehr im Teaser
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/scripts/show-teaser.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /EURO_STEPS|\b\d{4,5}\b\s*,\s*\d{4,5}\b/, 'Preisgrenzen hart kodiert');
});

// Runde 7 (Marc, 13.12.2026: „Übergang FlyingStars-Logo → PUMA-Logo netter machen, die lebendige Wolke funktioniert da
// nicht“): Das Logo setzt sich ohne Wolke zum PUMA-Logo zusammen (handover, scenes/umbau.js). Geprüft: Umbau statt Wolke,
// er beginnt genau im stehenden Logo (der Schwenk ist zur Haltezeit ausgeklungen) und endet genau auf dem PUMA-Logo, die
// Drohnen fliegen geordnet (links nach links), das PUMA-Bild danach beginnt nahtlos. Alle übrigen Einträge behalten ihre
// Übergänge (nur dieser Eintrag trägt via: "umbau").
test('Teaser start: FlyingStars-Logo → PUMA als geordneter Umbau statt lebendiger Wolke', async () => {
  const { poseAt } = await import('../src/scripts/scenes/umbau.js');
  assert.deepEqual(Object.values(REELS).flatMap((r) => r.items).filter((it) => it.via).map((it) => it.logoId), ['puma']);
  const { beats } = await buildReel('start');
  const k = beats.findIndex((b) => b.reel?.logoId === 'puma');
  const logo = beats[k - 1], morph = beats[k], puma = beats[k + 1];
  assert.equal(logo.reel?.kind, 'logo'); assert.equal(logo.reel?.n, 300);
  assert.deepEqual(morph.writes, ['umbau'], 'Umbau-Bild zwischen den Logos');
  assert.equal(morph.cloud, false); assert.equal(puma.cloud, false); assert.ok(puma.seamless);
  assert.equal(puma.reel.logoId, 'puma');
  // der Schwenk des 300er-Logos steht zur Haltezeit still (sonst schöbe die Engine eine Mindestflugzeit davor)
  const end = poseAt(logo, logo.hold), later = poseAt(logo, logo.hold + 1);
  end.forEach((o, j) => assert.ok(Math.hypot(o[0] - later[j][0], o[2] - later[j][2]) < 1e-9, `Logo steht zur Haltezeit (Drohne ${j})`));
  const start = poseAt(morph, 0), stop = poseAt(morph, morph.hold);
  end.forEach((o, j) => assert.ok(Math.hypot(o[0] - start[j][0], o[1] - start[j][1], o[2] - start[j][2]) < 1e-9, `Umbau beginnt im Logo (Drohne ${j})`));
  const target = poseAt(puma, 0), lit = stop.map((o, j) => [o, j]).filter(([o]) => o[3] > 0.05);
  assert.equal(lit.length, puma.pts.length, 'genau so viele leuchtende Drohnen wie PUMA-Punkte');
  for (const [o] of lit) assert.ok(target.some((q) => Math.hypot(q[0] - o[0], q[1] - o[1]) < 1e-9), 'leuchtende Drohne steht auf dem PUMA-Logo');
  // geordnet: die Reihenfolge links → rechts bleibt (Rangkorrelation der x-Lage vorher/nachher deutlich positiv)
  const xs = lit.map(([o, j]) => [start[j][0], o[0]]), rank = (v) => { const s = [...v].sort((a, b) => a - b); return v.map((x) => s.indexOf(x)); };
  const a = rank(xs.map((p) => p[0])), b = rank(xs.map((p) => p[1])), n = a.length;
  const rho = 1 - (6 * a.reduce((s, r, i) => s + (r - b[i]) ** 2, 0)) / (n * (n * n - 1));
  assert.ok(rho > 0.8, `links bleibt links (Spearman ${rho.toFixed(2)})`);
  // die überzähligen Drohnen verlöschen an ihrem Platz, über den Durchgang gestaffelt (nicht alle zugleich)
  const fades = stop.map((o, j) => j).filter((j) => stop[j][3] <= 0.05 && start[j][3] > 0.05);
  // Bereits dunkle LEDs der Originalshow gehören nicht zu den ausblendenden Punkten.
  const sourceLit = end.filter(o => o[3] > 0.05).length;
  assert.ok(sourceLit > puma.pts.length);
  assert.equal(fades.length, sourceLit - puma.pts.length);
  const half = poseAt(morph, morph.hold * 0.45), dark = fades.filter((j) => half[j][3] < 0.05).length;
  assert.ok(dark > fades.length * 0.1 && dark < fades.length * 0.9, `Mitte des Umbaus: ${dark} von ${fades.length} schon aus`);
});
