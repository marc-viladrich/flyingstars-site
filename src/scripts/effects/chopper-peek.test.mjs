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

test('Schweben, Landung, ein Salto und genau eine stufenlose Drehung im Hopser', () => {
  const advance = createSequence();
  let previous, airborne = false, landed = false, upsideDown = false, jumped = false;
  let min = Infinity, max = -Infinity, switches = 0, width, end;
  const phases = new Set();
  for (let i = 0; i <= 880; i++) {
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
      if (x[nose] > x[eye] && previous[nose] <= previous[eye]) { // in der Mitte der Drehung liegen Nase und Auge kurz übereinander
        switches++;
        assert.ok(airborne && y[rear] < 0.41 && x[nose] < PEEK_EDGE);
      }
    }
    if (pose.phase === 'jump' && y[rear] < 0.36 && x[rear] < PEEK_EDGE) jumped = true;
    assert.ok(Math.min(...x) >= PEEK_EDGE - 1.16);
    // Auch die Drehung läuft über viele Frames: kein Punkt springt (vorher wechselte die Seite in einem Frame).
    if (previous) assert.ok(x.every((v, j) => Math.abs(v - previous[j]) < 0.05), 'keine Sprünge, auch nicht beim Drehen'); // vorher 1,03 beim Drehen
    previous = x.slice();
  }
  assert.deepEqual([...phases], ['enter', 'idle', 'land', 'flip', 'turn', 'jump', 'done']);
  assert.ok(max - min > 0.05 && max - min < 0.08);
  assert.deepEqual({ landed, upsideDown, jumped, switches }, { landed: true, upsideDown: true, jumped: true, switches: 1 });
  assert.ok(end >= 8.55 && end < 8.57);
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

test('Chopper bleibt, bis der Titel des zweiten Folgeeintrags ganz sichtbar ist, und geht stufenlos', () => {
  const stage = { top: 585, bottom: 819, left: 156, right: 390, height: 234 };
  const team = { top: -600 }, vh = 844;
  // zweizeilige Überschrift, 80 px hoch, in Section-Koordinaten; offset = Oberkante der Section im Fenster
  const heading = (left = 20, right = 370) => [{ top: 40, bottom: 80, left, right }, { top: 80, bottom: 120, left, right: right - 100 }];
  const room = (offset, h = heading()) => peekRoom(stage, team, h, offset, vh);
  assert.equal(room(900), 1);                 // Überschrift noch unter dem Fenster
  assert.equal(room(812), 1);                 // Oberkante erreicht gerade den Rand
  assert.equal(room(772), 0.5);               // halb im Bild
  assert.equal(room(732), 0);                 // 8 px vor vollständig sichtbar: draußen
  assert.equal(room(600, heading(20, 150)), 1); // Desktop: Überschrift links neben der Bühne
  assert.equal(peekRoom(stage, { top: 600 }, []), 0); // Section noch unterhalb: nicht über dem Team davor
  // einzeilige Zeile (30 px) mit Mindestweg 72 px: draußen 8 px bevor sie ganz sichtbar ist
  const line = [{ top: 40, bottom: 70, left: 20, right: 370 }];
  assert.equal(peekRoom(stage, team, line, 854, vh, 72), 1);
  assert.equal(peekRoom(stage, team, line, 818, vh, 72), 0.5);
  assert.equal(peekRoom(stage, team, line, 782, vh, 72), 0);
  const advance = createSequence();
  assert.equal(advance(1, null, room(900)).phase, 'idle');
  const half = advance(1.02, null, room(772));
  assert.equal(half.phase, 'idle');           // stufenlos: noch kein Rückzug-Start, nur halb draußen
  assert.equal(half.enter, 0.5);
  assert.equal(advance(1.03, null, room(732)).phase, 'done');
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
