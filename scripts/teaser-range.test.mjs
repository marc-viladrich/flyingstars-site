// 12.12.2026 (Marc): Ohne 2D/3D/3D+-Unterscheidung zeigen die Teaser wieder eine breite Mischung – sowohl typische
// Einstiegsgrößen (96–300 Drohnen inkl. echter Kundenlogos und 200er-Umbau-Goodies) als auch große Showstopper bis 1.000
// Drohnen (inkl. echter Bokkenrijders-Clips Totenkopf/Flammen/Teufel). Aufruf: node --test scripts/teaser-range.test.mjs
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

test('Teaser start: enthält FlyingStars 100→200→300, echte Kundenlogos, echte Bokkenrijders-Clips und 1.000er-Skyline', async () => {
  const items = REELS.start.items;
  assert.deepEqual(items[0].drones, [100, 200, 300]);
  assert.ok(items.some((it) => it.kind === 'showcaseLogo' && it.logoId === 'puma'));
  assert.ok(items.some((it) => it.kind === 'showcaseLogo' && it.logoId === 'fckoeln'));
  assert.ok(items.some((it) => it.build?.includes('bk-totenkopf')));
  assert.ok(items.some((it) => it.build?.includes('bk-flammen')));
  assert.ok(items.some((it) => it.build?.includes('bk-teufel')));
  assert.ok(items.some((it) => it.drones.includes(1000)));
  // baut vollständig durch (inkl. 3D-Logo mit 2 Schichten, Showcase-Logos, Bokkenrijders-Clips und 1.000-Drohnen-Metropole)
  const built = await buildReel('start');
  assert.ok(built.beats.length >= 16);
  const logo300 = built.beats.find((b) => b.reel?.kind === 'logo' && b.reel?.n === 300);
  assert.equal(logo300?.pts.length, 300);
  assert.ok(logo300?.live, '300er FlyingStars-Logo schwenkt in 3D');
  assert.ok(logo300.pts.some((p) => p[2] > 0.05) && logo300.pts.some((p) => p[2] < -0.05), '300er Logo hat zwei Tiefenebenen');
});

test('Teaser: das Standbild bei reduzierter Bewegung liegt im Ablauf, die Startseite steht auf den Bokkenrijders', () => {
  for (const [reel, { still, items }] of Object.entries(REELS)) assert.ok(still >= 0 && still < items.length, `${reel}: still ${still}`);
  assert.equal(REELS.start.items[REELS.start.still].motif, 'teufel');
});
