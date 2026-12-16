import test from 'node:test';
import assert from 'node:assert/strict';
import { CHOPPER_COUNT, dogRig } from './chopper.js';
import { createPeekMotion, createSequence, PEEK_EDGE, silhouette } from './chopper-peek.js';

const rig = dogRig(), frame = createPeekMotion(rig);
const x = new Float32Array(CHOPPER_COUNT), y = new Float32Array(CHOPPER_COUNT);
const eye = rig.pts.findIndex(p => p.tag === 'eye');
const nose = rig.pts.findIndex(p => p.tag === 'nose');
const paw = rig.pts.findIndex(p => p.tag === 'paw' && p.b.includes('fNlo'));
const rear = rig.pts.findIndex(p => p.tag === 'paw' && p.b.includes('hNlo'));

test('Team: erst warten, dann genau ein Schritt und Salto, Wende und eigener Absprung', () => {
  const advance = createSequence();
  let turned = false, jumped = false, upsideDown = false, stepped = false;
  let previous, ground, idleNose;
  for (let i = 0; i <= 800; i++) {
    const t = i / 100;
    const pose = advance(t, t >= 4 ? 'play' : null);
    if (pose.phase === 'done') {
      assert.ok(t > 7.5 && t <= 8);
      break;
    }
    frame(t, pose, x, y);
    if (i === 100) { ground = y[rear]; idleNose = x[nose]; }
    if (i >= 100 && i < 400) {
      assert.equal(pose.phase, 'idle');
      assert.ok(x[nose] < x[eye] && x[paw] < PEEK_EDGE && x[rear] > PEEK_EDGE);
      assert.ok(Math.abs(x[nose] - idleNose) < 0.06);
    }
    if (pose.phase === 'step' && x[nose] < idleNose - 0.25) stepped = true;
    if (pose.phase === 'flip' && y[eye] > y[paw]) upsideDown = true;
    if (pose.phase === 'turn' && x[nose] - x[eye] > 0.1 && x[eye] < PEEK_EDGE) turned = true;
    if (turned && x[rear] < PEEK_EDGE && y[rear] < ground - 0.1) jumped = true;
    assert.ok(Math.min(...x) >= PEEK_EDGE - 1.16, 'bleibt näher am Rand als in Fassung 1');
    if (previous) assert.ok(x.every((v, j) => Math.abs(v - previous[j]) < 0.08), 'keine Sprünge bei erneutem Auslösen');
    previous = x.slice();
  }
  assert.ok(stepped && upsideDown && turned && jumped);
  assert.ok(Math.min(...x) > PEEK_EDGE, 'auch die Rute ist vor dem Ausblenden draußen');
});

test('Team: Timeout und Wegscrollen führen direkt zur Wende, frühes Tippen wartet den Eintritt ab', () => {
  for (const request of [null, 'leave', 'play']) {
    const advance = createSequence(), phases = new Set();
    for (let i = 0; i < 1100; i++) {
      const t = i / 100;
      const pose = advance(t, i === 20 ? request : null);
      phases.add(pose.phase);
      if (pose.phase === 'done') break;
      frame(t, pose, x, y);
      if (request !== 'play') assert.ok(y[eye] < y[paw]);
    }
    assert.deepEqual([...phases], ['enter', ...(request === null ? ['idle'] : request === 'play' ? ['step', 'flip'] : []), 'turn', 'jump', 'done']);
    assert.ok(Math.min(...x) > PEEK_EDGE);
  }
});

test('Die Blur-Kontur umfasst Ohr, Kappe, Kiefer, Pfoten und Rute, ohne Rotor und Binnenlichter', () => {
  const outline = silhouette(rig);
  rig.pts.forEach((p, i) => {
    if (['hat', 'nose', 'paw', 'ear', 'tail'].includes(p.tag) || p.line === 'jaw') assert.ok(outline.includes(i));
    if (['eye', 'collar', 'stem', 'strap'].includes(p.tag)) assert.ok(!outline.includes(i));
  });
  assert.ok(Math.max(...outline) < rig.pts.length);
});
