import test from 'node:test';
import assert from 'node:assert/strict';
import { Swarm } from './swarm.js';
import { CHOPPER_COUNT, dogRig } from './chopper.js';
import { createPeekMotion, createSequence, PEEK_EDGE, peekRoom, silhouette } from './chopper-peek.js';

const rig = dogRig(), frame = createPeekMotion(rig);
const x = new Float32Array(CHOPPER_COUNT), y = new Float32Array(CHOPPER_COUNT);
const eye = rig.pts.findIndex(p => p.tag === 'eye');
const nose = rig.pts.findIndex(p => p.tag === 'nose');
const paw = rig.pts.findIndex(p => p.tag === 'paw' && p.b.includes('fNlo'));
const rear = rig.pts.findIndex(p => p.tag === 'paw' && p.b.includes('hNlo'));

test('Schweben, Landung, ein Salto und genau ein Seitenwechsel am Scheitel des Hopsers', () => {
  const advance = createSequence();
  let previous, airborne = false, landed = false, upsideDown = false, jumped = false;
  let min = Infinity, max = -Infinity, switches = 0, width, end;
  const phases = new Set();
  for (let i = 0; i <= 850; i++) {
    const t = i / 100;
    const pose = advance(t, t >= 4 ? 'play' : null);
    phases.add(pose.phase);
    if (pose.phase === 'done') { end = t; break; }
    frame(t, pose, x, y);
    if (pose.phase === 'idle') {
      assert.ok(x[nose] < x[eye] && x[paw] < PEEK_EDGE && x[rear] > PEEK_EDGE);
      min = Math.min(min, y[rear]);
      max = Math.max(max, y[rear]);
      width = x[rear] - x[paw];
    }
    if (pose.phase === 'land' && y[rear] > max + 0.08 && x[rear] - x[paw] < width - 0.07) landed = true;
    if (pose.phase === 'flip' && y[eye] > y[paw]) upsideDown = true;
    if (pose.phase === 'turn') {
      if (y[rear] < 0.42) airborne = true;
      if (x[nose] > x[eye] && previous[nose] < previous[eye]) {
        switches++;
        assert.ok(airborne && y[rear] < 0.41 && x[nose] < PEEK_EDGE);
        // Gespiegelt als Ganzes, ohne die Kontur zusammenzufalten.
        assert.ok(x.every((v, j) => Math.abs(v + previous[j] - x[eye] - previous[eye]) < 0.02));
        previous = null;
      }
    }
    if (pose.phase === 'jump' && y[rear] < 0.36 && x[rear] < PEEK_EDGE) jumped = true;
    assert.ok(Math.min(...x) >= PEEK_EDGE - 1.16);
    if (previous) assert.ok(x.every((v, j) => Math.abs(v - previous[j]) < 0.08), 'keine weiteren Sprünge');
    previous = x.slice();
  }
  assert.deepEqual([...phases], ['enter', 'idle', 'land', 'flip', 'turn', 'jump', 'done']);
  assert.ok(max - min > 0.05 && max - min < 0.08);
  assert.ok(landed && upsideDown && jumped && switches === 1);
  assert.ok(end >= 8.37 && end < 8.39);
  assert.ok(Math.min(...x) > PEEK_EDGE, 'auch die Rute ist vor dem Ausblenden draußen');
});

test('Timeout und Abbruch kehren den Einflug ohne Wende um, auch mitten im Einflug', () => {
  for (const stop of [0.35, 2, 8.3]) {
    const advance = createSequence();
    const before = advance(stop, stop < 8.3 ? 'leave' : null);
    assert.equal(before.phase, 'retreat');
    for (let i = 0; i < Math.min(stop, 0.8) * 100; i++) {
      const t = stop + i / 100;
      const pose = advance(t, 'play');
      assert.ok(Math.abs(pose.enter - createSequence()(Math.min(0.8, stop) - i / 100).enter) < 1e-6);
      frame(t, pose, x, y);
      assert.ok(x[nose] < x[eye] && y[eye] < y[paw]);
    }
    assert.equal(advance(stop + 0.81).phase, 'done');
    assert.ok(Math.min(...x) > PEEK_EDGE);
  }
  const early = createSequence();
  assert.equal(early(0.2, 'play').phase, 'enter');
  assert.equal(early(0.81).phase, 'land');
});

test('Nur Text unter der Bühne begrenzt den Auftritt, auch bei Sprüngen und während der Nummer', () => {
  const stage = { top: 585, bottom: 819, left: 156, right: 390, height: 234 };
  const team = { top: -600 };
  const room = (top, left = 20, right = 370) => peekRoom(stage, team, [{ top, bottom: top + 40, left, right }]);
  assert.equal(room(926.25), 1);
  assert.equal(room(887.25), 0.5);
  assert.equal(room(848.25), 0);
  assert.equal(room(700), 0);                 // Zeile reicht in die Bühne
  assert.equal(room(700, 20, 150), 1);        // Desktop: Überschrift links neben Chopper
  assert.equal(room(300), 1);                 // Zeile liegt schon ganz über der Bühne
  assert.equal(peekRoom(stage, team, [{ top: 100, bottom: 140, left: 20, right: 370 }], 748.25), 0); // Section-Versatz
  assert.equal(peekRoom(stage, { top: 600 }, []), 0); // Section noch unterhalb: nicht über dem Team davor
  const advance = createSequence();
  assert.equal(advance(1, null, room(960)).phase, 'idle');
  assert.equal(advance(1.02, null, room(887.25)).enter, 0.5);
  assert.equal(advance(1.03, 'play', room(960)).phase, 'retreat');
  for (const t of [0.4, 1, 2, 4, 4.7]) {
    const play = createSequence();
    play(0.1, 'play');
    assert.equal(play(t, 'play', room(700)).phase, 'done');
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

test('Safari: Lichtpunkte wandern in Viertelpixeln auch bei ganzzahligem drawImage', () => {
  const prior = globalThis.document;
  const centers = [];
  // Wie im Simulator auf ganze Rasterpixel runden. Der Rest muss im
  // vorberechneten Farbverlauf stecken, auch bei erneutem Cache-Treffer.
  const g = {
    setTransform() {}, clearRect() {},
    drawImage(sprite, x) { centers.push(Math.round(x) + sprite.center); },
  };
  globalThis.document = {
    createElement() {
      const sprite = { getContext: () => ({
        createRadialGradient(cx) { sprite.center = cx; return { addColorStop() {} }; },
        fillRect() {},
      }) };
      return sprite;
    },
  };
  try {
    const sw = { n: 1, w: 200, h: 200, scale: 1, d: 3, g, cv: {}, precise: true,
      dot: 2.25, b: [1], col: [255, 222, 163], y: [0] };
    for (let i = 0; i <= 8; i++) Swarm.prototype.draw.call({ ...sw, x: [i / 2400] });
    assert.deepEqual(centers, Array.from({ length: 9 }, (_, i) => 300 + i / 4));
  } finally {
    if (prior === undefined) delete globalThis.document;
    else globalThis.document = prior;
  }
});
