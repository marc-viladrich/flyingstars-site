// Wächter für die geriggte Chopper-Spielszene (Runde 7 vom 13.12.2026, Marc: „ähnliches Rigging wie beim Rentier, auf ein
// ganz neues Level heben“). Prüft das Rig selbst: weiche Gewichte an höchstens drei Knochen, nichts reißt über die ganze
// Schleife, die Winkhand bleibt neben dem Kopf (erste Fassung klappte den Unterarm übers Gesicht), Chopper hebt wirklich ab
// und fängt den Ball mit dem Maul, die Schleife ist nahtlos, Binnenlinien leuchten ruhiger als die Silhouette.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kidRig, dogRig, KID_DRONES } from './chopper-play.js';
import { chopperMood, MOOD_COUNT } from './chopper-moods.js';
import { CHOPPER_COUNT, chopperBehaviour, dogRig as sharedDogRig } from './chopper.js';

const P = 12.4, D = CHOPPER_COUNT, G = KID_DRONES.girl.body + 2 * KID_DRONES.girl.arm, B = KID_DRONES.boy.body + 2 * KID_DRONES.boy.arm;
const RANGES = { dog: [0, D], girl: [D, D + G], boy: [D + G, D + G + B] };

async function scene() {
  const { count, colors, behaviour } = await chopperMood('play');
  const tx = new Float32Array(count), ty = new Float32Array(count), sw = { w: 740, h: 416, scale: 0.7, retarget() {}, wt: new Float32Array(count) };
  behaviour(1, tx, ty, sw);
  const at = (t) => { behaviour(1 + t, tx, ty, sw); return { x: Float32Array.from(tx), y: Float32Array.from(ty), wt: Float32Array.from(sw.wt) }; };
  return { count, colors, at };
}

test('Drohnenzahl wie bisher, jede Drohne an höchstens drei Knochen mit Gewichten, die sich zu 1 addieren', () => {
  assert.equal(MOOD_COUNT.play, 709);
  for (const pts of [kidRig('girl').pts, kidRig('boy').pts, dogRig().pts]) for (const d of pts) {
    assert.ok(d.b.length >= 1 && d.b.length <= 3, `${d.tag}: ${d.b.length} Knochen`);
    assert.ok(Math.abs(d.w.reduce((s, v) => s + v, 0) - 1) < 1e-9);
  }
  // weiche Übergänge: an Schulter, Ellbogen, Hüfte, Hals und Rute hängen Drohnen an mehreren Knochen
  assert.ok(kidRig('girl').pts.filter((d) => d.b.length > 1).length > 20);
  assert.ok(dogRig().pts.filter((d) => d.b.length > 1).length > 30);
});

test('nichts reißt: benachbarte Drohnen derselben Linie bleiben über die ganze Schleife beieinander', async () => {
  const s = await scene(), rest = s.at(0.1);
  // Nachbarn entlang jeder Bahn (Reihenfolge im Rig = Reihenfolge auf der Bühne: Hund, Mädchen, Junge)
  const pairs = [];
  for (const [off, pts] of [[0, dogRig().pts], [D, kidRig('girl').pts], [D + G, kidRig('boy').pts]]) pts.forEach((d, k) => { if (pts[k + 1]?.line === d.line) pairs.push([off + k, off + k + 1]); });
  const len = (f, [i, j]) => Math.hypot(f.x[i] - f.x[j], f.y[i] - f.y[j]);
  let worst = 0, where = '';
  for (let t = 0; t < P; t += 0.1) {
    const f = s.at(t);
    for (const pr of pairs) {
      if (pr[0] < D && t % (P / 2) > 4.55) continue; // Beim Wenden löst sich der Hund kurz in eine Wolke auf.
      const r = len(f, pr) / Math.max(len(rest, pr), 0.01); if (r > worst) { worst = r; where = `${pr[0]} bei ${t.toFixed(1)} s`; } }
  }
  assert.ok(worst < 1.8, `größte Dehnung ${worst.toFixed(2)} × Ruheabstand (Drohne ${where})`);
});

test('die Winkhand bleibt neben dem Kopf, Chopper hebt ab und fängt mit dem Maul', async () => {
  const s = await scene();
  // Kopfmitte aus den Augen (Figurrahmen: Augen 0,05 unter der Mitte), Haare reichen bis ≈ 0,15 seitlich
  for (let t = 1.8; t < 4; t += 0.05) for (const [k, half] of [['boy', 0], ['girl', 1]]) {
    const f = s.at(t + half * P / 2), [a, b] = RANGES[k], arm = k === 'boy' ? [a + 172 + 28, b] : [a + 170, a + 170 + 28];
    const eyes = kidRig(k).pts.map((d, j) => (d.tag === 'eye' ? a + j : -1)).filter((j) => j >= 0);
    const cx = (f.x[eyes[0]] + f.x[eyes[1]]) / 2, cy = (f.y[eyes[0]] + f.y[eyes[1]]) / 2 - 0.86 * 0.05;
    for (let i = arm[0]; i < arm[1]; i++) assert.ok(Math.hypot(f.x[i] - cx, f.y[i] - cy) > 0.86 * 0.15, `${k} ${t.toFixed(2)} s: Arm über dem Gesicht`);
    if (k === 'girl') {
      const hair = kidRig('girl').pts.map((d, j) => (d.tag === 'hair' ? a + j : -1)).filter((j) => j >= 0);
      let gap = Infinity;
      for (let i = arm[0]; i < arm[1]; i++) for (const h of hair) gap = Math.min(gap, Math.hypot(f.x[i] - f.x[h], f.y[i] - f.y[h]));
      assert.ok(gap > 0.02, `Mädchen ${t.toFixed(2)} s: Winkarm zu nah an den Haaren (${gap.toFixed(4)})`);
    }
  }
  const ground = s.at(0.4), air = s.at(2.15);
  const low = (f) => Math.max(...f.y.slice(0, D));
  assert.ok(low(ground) - low(air) > 0.2, `Abheben ${(low(ground) - low(air)).toFixed(3)}`);
  // Ball (13 Drohnen nach den Kindern) sitzt beim Fang am Maul: nah an der Schnauzenspitze
  const ball = D + G + B, bx = air.x[ball + 9], by = air.y[ball + 9];
  const dist = Math.min(...Array.from({ length: D }, (_, d) => Math.hypot(air.x[d] - bx, air.y[d] - by)));
  assert.ok(dist < 0.06, `Ball ${dist.toFixed(3)} vom Hund`);
});

test('nahtlose Schleife und ruhige Binnenlinien', async () => {
  const s = await scene(), a = s.at(1.3), b = s.at(1.3 + P);
  let m = 0; for (let i = 0; i < s.count; i++) m = Math.max(m, Math.hypot(a.x[i] - b.x[i], a.y[i] - b.y[i]));
  assert.ok(m < 1e-4, `Sprung ${m}`);
  // Licht: Silhouette 1, Binnenlinien darunter, nur Augen über 1 (heller Kern)
  const hot = []; a.wt.forEach((v, i) => { if (v > 1) hot.push(i); });
  assert.equal(hot.length, 1 + 2 + 2, 'nur die Augen von Hund und Kindern funkeln');
  assert.ok(a.wt.filter((v) => v < 0.7).length > 40, 'Binnenlinien leuchten ruhiger');
});

test('Runde 8: eine Quelle für happy (Danke/Team) und 404, nahtloser Salto ohne Risse und ohne Abschneiden', async () => {
  assert.equal(dogRig(), sharedDogRig(), 'chopper-play.js und chopper.js liefern dasselbe Rig');
  const rig = sharedDogRig(), pairs = [];
  rig.pts.forEach((d, k) => { if (rig.pts[k + 1]?.line === d.line) pairs.push([k, k + 1]); });
  const len = (x, y, [i, j]) => Math.hypot(x[i] - x[j], y[i] - y[j]);

  // happy (Danke/Team): 5-s-Schleife mit Rückwärtssalto
  const { count, behaviour } = await chopperMood('happy');
  assert.equal(count, CHOPPER_COUNT);
  const tx = new Float32Array(count), ty = new Float32Array(count), sw = { w: 600, h: 450, scale: 0.68, retarget() {}, wt: new Float32Array(count) };
  behaviour(0, tx, ty, sw);
  const restX = Float32Array.from(tx), restY = Float32Array.from(ty);
  assert.equal([...sw.wt].filter((v) => v > 1).length, 1, 'happy: nur das Auge leuchtet als Kern');
  assert.ok([...sw.wt].filter((v) => v < 0.7).length >= 25, 'happy: Binnenlinien ruhiger');
  const eyeIdx = rig.pts.findIndex((d) => d.tag === 'eye');
  const restEyeY = restY[eyeIdx];
  let worst = 0, maxX = 0, maxY = 0, eyeBelowCenter = false;
  for (let k = 0; k <= 100; k++) {
    behaviour(1 + k * 0.05, tx, ty, sw);
    for (let i = 0; i < count; i++) { maxX = Math.max(maxX, Math.abs(tx[i])); maxY = Math.max(maxY, Math.abs(ty[i])); }
    if (ty[eyeIdx] > restEyeY + 0.15) eyeBelowCenter = true; // im Salto kopfüber
    for (const pr of pairs) worst = Math.max(worst, len(tx, ty, pr) / Math.max(len(restX, restY, pr), 0.01));
  }
  assert.ok(eyeBelowCenter, 'happy: Chopper dreht im Salto wirklich über Kopf');
  assert.ok(worst < 1.8, `happy: Dehnung ${worst.toFixed(2)}`);
  assert.ok(maxX < 0.9 && maxY < 0.7, `happy: bleibt in der Danke-Bühne (${maxX.toFixed(3)}, ${maxY.toFixed(3)})`);
  const aX = new Float32Array(count), aY = new Float32Array(count), bX = new Float32Array(count), bY = new Float32Array(count);
  behaviour(1, aX, aY, sw); behaviour(6, bX, bY, sw);
  let seam = 0; for (let i = 0; i < count; i++) seam = Math.max(seam, Math.hypot(aX[i] - bX[i], aY[i] - bY[i]));
  assert.ok(seam < 1e-4, `happy: Schleifen-Sprung ${seam}`);

  // 404: Patrouille, Aufmerksamkeit, Wende über retarget(3200), keine Risse
  let att = false, turns = 0;
  const b404 = await chopperBehaviour(() => att);
  const sw4 = { w: 740, h: 555, scale: 0.46, retarget(ms) { if (ms === 3200) turns++; }, wt: new Float32Array(count) };
  b404(0, tx, ty, sw4);
  const r4X = Float32Array.from(tx), r4Y = Float32Array.from(ty);
  assert.equal([...sw4.wt].filter((v) => v > 1).length, 1, '404: nur das Auge leuchtet als Kern');
  let worst4 = 0;
  for (let k = 0; k < 450; k++) {
    if (k === 250) att = true;
    b404(1 + k * 0.03, tx, ty, sw4);
    for (const pr of pairs) worst4 = Math.max(worst4, len(tx, ty, pr) / Math.max(len(r4X, r4Y, pr), 0.01));
  }
  assert.ok(worst4 < 1.8, `404: Dehnung ${worst4.toFixed(2)}`);
  assert.ok(turns >= 1, '404: Wende startet die Wolke über retarget(3200)');
});

test('Choppers Silhouette hat lange Läufe, ein kurzes Kippohr und zwei Geschirrgurte', () => {
  const { pts, bones } = dogRig();
  const ear = pts.filter(p => p.tag === 'ear');
  const eye = pts.find(p => p.tag === 'eye');
  assert.ok(Math.max(...ear.map(p => p.y)) > eye.y);
  assert.ok(Math.min(...ear.map(p => p.y)) > eye.y - 0.1);
  for (const key of ['fN', 'fF', 'hN', 'hF']) {
    assert.ok(bones.find(b => b.name === key).at[1] > 0.24);
    assert.ok(pts.some(p => p.tag === 'paw' && p.b.includes(key + 'lo') && p.y < 0.02));
  }
  for (const tag of ['strap', 'collar']) assert.ok(pts.filter(p => p.tag === tag).length >= 4);
});
