// Runde 20f (Marc, 22.11.2026): der Konfigurator-Teaser der Hochzeitsseite zeigt die wichtigsten Hochzeitsmotive aus dem
// Konfigurator mit ihrer Steigerung („die unterschiedliche Range“), auch wenn sie im Seitenkopf schon vorkommen: Herz 2D →
// Herztunnel → Amors Pfeil, Eheringe → Solitär 3D, Ring an der Hand, Sektgläser 2D → 3D, Torte 2D → 3D, Sektflasche 3D →
// Korken 3D+. Wächter: diese Motive in diesen Fassungen sind im Ablauf, und jede Wahl der Art behält genug eigene Motive.
// Aufruf: node --test scripts/hochzeit-reel.test.mjs
import './show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location ??= { pathname: '/' };
const { buildReel } = await import('../src/scripts/show-teaser.js');
const { clipBeat, loadClip } = await import('../src/scripts/scenes/showclip.js');
const { lift } = await import('../src/scripts/show-tempo.js');

const tiersOf = (beats) => {
  const out = {};
  for (const b of beats) if (b.reel?.motif) (out[b.reel.motif] ??= new Set()).add(b.reel.pkg);
  return out;
};

test('Hochzeit-Teaser: die wichtigsten Motive mit ihrer Steigerung', async () => {
  const { beats } = await buildReel('hochzeit');
  const t = tiersOf(beats);
  const want = { herz: ['SPARK', 'HORIZON', 'ODYSSEY'], ring: ['SPARK', 'HORIZON'], antrag: ['ODYSSEY'], glaeser: ['SPARK', 'HORIZON'], torte: ['SPARK', 'HORIZON'], sekt: ['HORIZON', 'ODYSSEY'] };
  for (const [m, tiers] of Object.entries(want)) for (const k of tiers) assert.ok(t[m]?.has(k), `${m} fehlt in ${k}`);
});

test('Hochzeit-Teaser: jede Art der Show behält mindestens vier Motive', async () => {
  for (const art of ['2d', '3d', 'story']) {
    const { beats } = await buildReel('hochzeit', { art });
    const motifs = new Set(beats.map((b) => b.reel?.motif ?? b.reel?.kind));
    assert.ok(motifs.size >= 4, `${art}: nur ${[...motifs].join(', ')}`);
  }
});

test('Hochzeit: Die Originaltaube spielt früh nach dem Auftakt beider Abläufe', async () => {
  const clip = await loadClip('wh-taube');
  const original = clipBeat(clip, 100);
  for (const reel of ['hochzeitHero', 'hochzeit']) {
    const { beats } = await buildReel(reel);
    const dove = beats.find((beat) => beat.reel?.motif === 'taube');
    assert.ok(dove, `${reel}: Taube fehlt`);
    assert.ok(dove.reel.build.startsWith('showclip:wh-taube'));
    assert.equal(dove.segment, 1);
    assert.equal(dove.original, true);
    assert.equal(dove.pts.length, 80);
    assert.equal(typeof dove.live, 'function');
    assert.ok(!beats.some((beat) => beat.reel?.motif === 'doppelherz'));
    let before = 0, after = 0;
    for (const t of [3, 8, 13, 18]) {
      for (let track = 0; track < clip.K; track++) {
        const base = new Float64Array(7), bright = new Float64Array(7);
        original.live(original, track, t, base);
        (dove.steady?.raw ?? dove.live)(dove, track, t, bright);
        assert.deepEqual(bright.subarray(0, 3), base.subarray(0, 3));
        if (!base[3]) assert.equal(bright[3], 0);
        before += lift(base[3]);
        after += lift(bright[3]);
      }
    }
    assert.ok(after >= before * 1.04, `${reel}: Taube bleibt zu dunkel`);
  }
});
