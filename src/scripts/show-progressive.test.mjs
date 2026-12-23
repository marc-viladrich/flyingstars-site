import '../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location ??= { pathname: '/' };
const { buildSequence, StaleBuildError } = await import('./show-scenes.js');
const { OCCASIONS } = await import('../content/show-configurator.js');

const wedding = OCCASIONS.find((o) => o.id === 'hochzeit'), PKG = 'ODYSSEY', N = 500;
const round = (options) => buildSequence(wedding.motifs, PKG, N, null, wedding.id, { continuousPlayback: true, ...options });
const picture = ({ pts, segment, caption, hold, cloud, run }) => ({ pts, segment, caption, hold, cloud, run });

test('Das gewählte Motiv steht zuerst, die Runde danach ist dieselbe wie ohne Vorgriff', async () => {
  const plain = await round({}), target = plain.beats.at(-1).segment;
  let part = null, done = false;
  const full = await round({ first: target, segments: new Map(), onFirst: (beats, segment) => { assert.equal(done, false); part = { beats, segment }; } });
  done = true;
  assert.equal(part.segment, target);
  assert.ok(part.beats.every((b) => b.segment === target) && part.beats.length < full.beats.length);
  assert.deepEqual(full.beats.map(picture), plain.beats.map(picture));
});

test('Eine neuere Auswahl beendet den Aufbau nach dem ersten Motiv', async () => {
  let stale = false, parts = 0;
  await assert.rejects(round({ first: null, stale: () => stale, onFirst: () => { parts += 1; stale = true; } }), StaleBuildError);
  assert.equal(parts, 1);
});

test('Fertige Motive werden für dieselbe Drohnenzahl übernommen, ohne dass die Runden sich Bilder teilen', async () => {
  const segments = new Map();
  const one = await round({ segments }), kept = new Map(segments), two = await round({ segments });
  for (const [key, beats] of kept) assert.equal(segments.get(key), beats, `${key} neu gebaut`);
  assert.deepEqual(two.beats.map(picture), one.beats.map(picture));
  assert.ok(two.beats.every((b, i) => b !== one.beats[i]));
});

test('Freigeschaltete Motive (lead) eröffnen die Runde, das erste steht allein zuerst, jedes meldet sich einmal fertig', async () => {
  const plain = await round({}), segs = [...new Set(plain.beats.map((b) => b.segment))], lead = [segs.at(-1), segs.at(-3)];
  const ready = []; let part = null;
  const full = await round({ lead, first: lead[0], segments: new Map(), onMotif: (_, s) => ready.push(s), onFirst: (__, s) => { part = s; assert.deepEqual(ready, [s]); } });
  assert.equal(part, lead[0]);
  const order = [...new Set(full.beats.map((b) => b.segment))];
  assert.deepEqual(order, [...lead, ...segs.filter((s) => !lead.includes(s))]);
  assert.deepEqual([...new Set(ready)], order);
});
