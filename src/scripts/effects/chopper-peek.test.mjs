import test from 'node:test';
import assert from 'node:assert/strict';
import { CHOPPER_COUNT, dogRig } from './chopper.js';
import { createPeekMotion, PEEK_DURATION, PEEK_EDGE } from './chopper-peek.js';

test('Team: halber Chopper am Rand, Salto, Wende und eigener Absprung', () => {
  const rig = dogRig(), frame = createPeekMotion(rig);
  const x = new Float32Array(CHOPPER_COUNT), y = new Float32Array(CHOPPER_COUNT);
  const eye = rig.pts.findIndex(p => p.tag === 'eye');
  const nose = rig.pts.findIndex(p => p.tag === 'nose');
  const paw = rig.pts.findIndex(p => p.tag === 'paw' && p.b.includes('fNlo'));
  const rear = rig.pts.findIndex(p => p.tag === 'paw' && p.b.includes('hNlo'));
  assert.ok(PEEK_DURATION <= 2.5);
  frame(0.45, x, y);
  assert.ok(x[nose] < x[eye] && x[paw] < PEEK_EDGE && x[rear] > PEEK_EDGE);
  const ground = y[rear];
  frame(1.19, x, y);
  assert.ok(y[eye] > y[paw], 'Salto über Kopf');

  let previous, turned = false, jumped = false;
  for (let i = 0; i <= 250; i++) {
    const t = PEEK_DURATION * i / 250;
    frame(t, x, y);
    assert.ok(Math.min(...x) >= PEEK_EDGE - 0.72, `zu weit im Bild bei ${t} s`);
    if (t >= 1.7) {
      const direction = x[nose] - x[eye];
      if (previous !== undefined) assert.ok(Math.abs(direction - previous) < 0.05, 'Wende ohne Schnitt');
      if (direction > 0.1 && x[eye] < PEEK_EDGE) turned = true;
      if (turned && x[rear] < PEEK_EDGE && y[rear] < ground - 0.1) jumped = true;
      previous = direction;
    }
  }
  assert.ok(turned, 'Blick nach rechts noch vor dem Rand');
  assert.ok(jumped, 'Chopper springt nach rechts');
  assert.ok(Math.min(...x) > PEEK_EDGE, 'auch die Rute ist vor dem Ausblenden draußen');
});
