// Highlight-Takt der Showfolge (Aufruf: node --test src/scripts/show-sequence-time.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { decodeFsb } from './show-data-fsb.js';
import { unpackClip } from './show-data.js';
import { PACE_CAPS, paceSegments, pacedRate } from './show-sequence-time.mjs';

// Künstlicher Ausschnitt, 1 Bild je Sekunde: 0–4 dunkel, 4–12 steht weiß, 12–16 dreht sich, 16–24 steht rot (neues LED-Bild)
function synthetic() {
  const K = 20, D = 24, FP = D + 1, FC = D + 1, pos = new Float32Array(FP * K * 3), col = new Int32Array(FC * K);
  for (let f = 0; f < FP; f++) for (let j = 0; j < K; j++) {
    const turn = f > 12 ? Math.min(f, 16) - 12 : 0, a = (j / K) * 2 * Math.PI + turn * 0.6;
    pos[3 * (f * K + j)] = Math.cos(a); pos[3 * (f * K + j) + 1] = Math.sin(a);
    col[f * K + j] = f < 4 ? 0 : f < 16 ? 0xffffff : 0xff2000;
  }
  return { K, FP, FC, posFps: 1, colFps: 1, duration: D, pos, col, box: [[-1, -1], [1, 1]] };
}

const realTimes = (clip, segments, natural, holds = []) => {
  const per = segments.map(() => 0), dt = 1 / 30;
  for (let t = 0; t < clip.duration;) {
    const i = Math.max(0, segments.findIndex((s) => t >= s.a && t < s.b));
    per[i] += dt; t += dt * pacedRate(t, natural, holds, segments, 1);
  }
  return per;
};

test('teilt einen Ausschnitt in dunkel, steht, bewegt und trennt ein neues LED-Bild', () => {
  const segs = paceSegments(synthetic());
  assert.deepEqual(segs.map((s) => s.kind), ['dark', 'still', 'move', 'still']);
  assert.ok(Math.abs(segs[1].a - 4) <= 0.7 && Math.abs(segs[3].a - 16) <= 0.7, JSON.stringify(segs));
});

// Flackerndes Motiv (Feuerwerk, funkelnde Taube): jede Probe neue Farben. Das ist EIN stehendes Motiv, kein dunkler Vorlauf
// (07.12.2026: 17 s Taube und 27 s Feuerwerk liefen als „dunkel“ in 0,8 s durch, weil kurze Farbwechsel-Läufe am Dunkel hingen)
test('Flackern bleibt ein Motiv und wird nie dem dunklen Vorlauf zugeschlagen', () => {
  const K = 20, D = 20, F = D * 5 + 1, pos = new Float32Array(F * K * 3), col = new Int32Array(F * K);
  for (let f = 0; f < F; f++) for (let j = 0; j < K; j++) {
    pos[3 * (f * K + j)] = Math.cos(j); pos[3 * (f * K + j) + 1] = Math.sin(j);
    col[f * K + j] = f < 15 ? 0 : (f + j) % 2 ? 0xffd040 : 0x4060ff;
  }
  const segs = paceSegments({ K, FP: F, FC: F, posFps: 5, colFps: 5, duration: D, pos, col, box: [[-1, -1], [1, 1]] });
  assert.deepEqual(segs.map((s) => s.kind), ['dark', 'still'], JSON.stringify(segs));
  assert.ok(Math.abs(segs[1].a - 3) <= 0.4, JSON.stringify(segs));
});

test('kein Abschnitt steht länger als seine Höchstdauer, und nichts wird langsamer als sonst', () => {
  const clip = synthetic(), segs = paceSegments(clip);
  realTimes(clip, segs, 1).forEach((sec, i) => assert.ok(sec <= PACE_CAPS[segs[i].kind] + 0.1, `${segs[i].kind}: ${sec.toFixed(2)} s`));
  assert.equal(pacedRate(5, 50, [], segs, 1), 50);
  // Halbes Tempo der Nutzerin halbiert auch den Takt
  assert.ok(Math.abs(pacedRate(5, 1, [], segs, 0.5) - pacedRate(5, 1, [], segs, 1) / 2) < 1e-9);
});

// Wächter über alle echten Showfolgen: jede Szene der Show oben hält den Takt ein (Marc, 07.12.2026: Böllerciao-Turm, NFL-Schild)
test('alle Showfolgen: kein Motiv länger als der Takt erlaubt', () => {
  const ROOT = new URL('../../public/media/projekte/', import.meta.url);
  let checked = 0;
  for (const slug of readdirSync(ROOT)) {
    const idxUrl = new URL(`${slug}/showfolge.json`, ROOT);
    if (!existsSync(idxUrl)) continue;
    const index = JSON.parse(readFileSync(idxUrl, 'utf8'));
    for (const scene of index.scenes.filter((s) => !s.storyOnly)) {
      const clip = unpackClip(decodeFsb(readFileSync(new URL(`${slug}/showfolge/${scene.id}.fsb`, ROOT))));
      const segs = paceSegments(clip, scene.gaps ?? []);
      realTimes(clip, segs, (index.speed ?? 5) * (scene.speed ?? 1), scene.holds ?? []).forEach((sec, i) =>
        assert.ok(sec <= PACE_CAPS[segs[i].kind] + 0.1, `${slug}/${scene.id} ${segs[i].kind} ${segs[i].a.toFixed(1)}–${segs[i].b.toFixed(1)}: ${sec.toFixed(2)} s`));
      checked++;
    }
  }
  assert.ok(checked > 50, `nur ${checked} Szenen geprüft`);
});
