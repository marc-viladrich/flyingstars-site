import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTrackSampler, unpackClip } from './show-data.js';
import { createWeddingEffect } from './show-wedding-reel.mjs';

function load(id) {
  const project = id.startsWith('h') ? 'hochzeit-recklinghausen' : 'heiratsantrag-hugenpoet';
  const file = new URL(`../../public/media/projekte/${project}/showfolge/${id}.fsb`, import.meta.url);
  const clip = unpackClip(readFileSync(file));
  const paint = createWeddingEffect(clip);
  const track = createTrackSampler(clip, true);
  return u => {
    const t = u * clip.duration;
    const frame = new Float32Array(clip.K * 6), p = new Float32Array(7);
    for (let j = 0; j < clip.K; j++) {
      const on = track(t, j, p, 1);
      frame.set([p[0], p[1], p[3], p[4], p[5], on ? p[6] : 0], j * 6);
    }
    const original = frame.slice();
    paint(t, frame);
    assert.ok(frame.every(Number.isFinite));
    return Array.from({ length: clip.K }, (_, j) => {
      const o = 6 * j;
      return { x:frame[o], y:frame[o+1], r:frame[o+2], g:frame[o+3], b:frame[o+4], a:frame[o+5], original:original.slice(o,o+6) };
    });
  };
}

test('Andere Motive erhalten keine Nachbearbeitung', () => {
  for (const id of ['a02','h02','h04','n03','u09']) assert.equal(createWeddingEffect({ id }),null);
});

for (const id of ['a01','a05']) test(id + ' · Licht läuft weich in Leserichtung und erreicht den vollständigen Text', () => {
  const sample = load(id);
  const first = sample(0);
  const start = first.map(() => -1);
  let prev = first;
  for (let i = 1; i <= 65; i++) {
    const frame = sample(i/100);
    frame.forEach((p,j) => {
      assert.equal(p.x,p.original[0]);
      assert.equal(p.y,p.original[1]);
      assert.ok(p.a >= prev[j].a && p.a - prev[j].a < .15);
      if (p.a >= .5 && start[j] < 0) start[j] = i;
    });
    prev = frame;
  }
  assert.ok(start.every(t => t > 0 && t < 55));
  assert.ok(new Set(start).size >= 30);
  function meanTime(matches) {
    const times = start.filter((_,j) => matches(first[j]));
    return times.reduce((a,b) => a+b,0)/times.length;
  }
  assert.ok(meanTime(p=>p.x<-.5) + 15 < meanTime(p=>p.x>.5));
  if (id === 'a05') assert.ok(meanTime(p=>p.y>0) + 8 < meanTime(p=>p.y<0));
  for (const p of sample(1)) assert.deepEqual([p.r,p.g,p.b,p.a],Array.from(p.original.slice(2)));
});

for (const id of ['a07','h03']) test(id + ' · intakter Pfeil, freie Kontur und ein ruhiger Treffer', () => {
  const sample = load(id);
  const shaft = frame => frame.filter(p => p.a>.5 && p.b===255);
  const start = sample(.21), reference = shaft(start);
  assert.equal(reference.length,43);
  const contour = start.filter(p=>p.r===255 && p.a>.5);
  assert.ok(contour.length >= 73);
  // Auch am späteren Durchstoß hat jeder Herzpunkt zwei nahe Nachbarn.
  for (const p of contour) assert.ok(contour.filter(q=>q!==p && Math.hypot(p.x-q.x,p.y-q.y)<.06).length>=2);
  let dx = 0;
  for (let i=21; i<=100; i++) {
    const frame = sample(i/100), arrow = shaft(frame);
    assert.equal(arrow.length,reference.length);
    assert.ok(frame.every(p=>!p.a || (Math.abs(p.x)<1 && Math.abs(p.y)<.522)));
    const shift = arrow[0].x - reference[0].x, lift = arrow[0].y - reference[0].y;
    assert.ok(shift >= dx);
    dx = shift;
    arrow.forEach((p,j) => {
      assert.ok(Math.abs(p.x-reference[j].x-shift)<1e-6);
      assert.ok(Math.abs(p.y-reference[j].y-lift)<1e-6);
    });
    for (const p of frame.filter(p=>p.r===255 && p.a>.5)) {
      assert.ok(arrow.every(q=>Math.hypot(q.x-p.x,q.y-p.y)>.045));
    }
  }
  assert.ok(dx>.39);
  assert.deepEqual(sample(.21),start);
});
