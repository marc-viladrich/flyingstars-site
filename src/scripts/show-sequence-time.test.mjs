// Highlight-Takt der Showfolge (Aufruf: node --test src/scripts/show-sequence-time.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { decodeFsb } from './show-data-fsb.js';
import { unpackClip } from './show-data.js';
import { PACE_CAPS, lightAt, pacedRate, standAt } from './show-sequence-time.mjs';
import { paceSegments } from './show-sequence-pace.mjs';
import { loadShow, measure } from '../../tools/showfolge-takt/messen.mjs';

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

// Echtzeit je Abschnitt, getrennt nach Standzeit und Rest (Anflug, Auflösen, Bewegung, Dunkel)
const realTimes = (clip, segments, natural, holds = [], userSpeed = 1, caps = PACE_CAPS) => {
  const per = segments.map(() => ({ stand: 0, rest: 0 })), dt = 1 / 240;
  for (let t = 0; t < clip.duration;) {
    const i = Math.max(0, segments.findIndex((s) => t >= s.a && t < s.b));
    per[i][standAt(segments, t) ? 'stand' : 'rest'] += dt; t += dt * pacedRate(t, natural, holds, segments, userSpeed, caps);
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

test('kein Abschnitt läuft länger als seine Höchstdauer, jede Standzeit dauert 1,5 s', () => {
  const clip = synthetic(), segs = paceSegments(clip);
  assert.ok(segs[1].stand && segs[3].stand, JSON.stringify(segs));
  realTimes(clip, segs, 1).forEach(({ stand, rest }, i) => {
    assert.ok(rest <= PACE_CAPS[segs[i].kind] + 0.1, `${segs[i].kind}: ${rest.toFixed(2)} s`);
    if (segs[i].stand) assert.ok(Math.abs(stand - PACE_CAPS.stand) < 0.05, `Standzeit ${stand.toFixed(2)} s`);
  });
  // Außerhalb der Standzeit wird nichts langsamer als sonst; in ihr zählt allein die Standzeit, auch wenn das langsamer ist
  assert.equal(pacedRate(14, 50, [], segs, 1), 50);
  const [f, e] = segs[1].stand;
  assert.ok(Math.abs(pacedRate(8, 50, [], segs, 1) - (e - f) / PACE_CAPS.stand) < 1e-9);
  // Halbes Tempo der Nutzerin halbiert auch den Takt (Standzeit 3 s)
  for (const t of [2, 8, 14]) assert.ok(Math.abs(pacedRate(t, 0.5, [], segs, 0.5) - pacedRate(t, 1, [], segs, 1) / 2) < 1e-9, `t=${t}`);
});

// Marc, 09.12.2026: „dass jedes Motiv etwa 1,5 Sekunden bekommt, nachdem es fertig geformt wurde und nicht mehr in
// Wolken-transition ist“. Künstlicher Anflug: 0–3 dunkel, 3–9 fliegen die Drohnen leuchtend ein und bremsen ab, ab 9 steht
// das Motiv bis 15, dann dunkel. Die Standzeit beginnt erst nach dem Abbremsen; der Anflug behält sein Tempo.
function arrival() {
  const K = 30, D = 18, fps = 5, F = D * fps + 1, pos = new Float32Array(F * K * 3), col = new Int32Array(F * K);
  for (let f = 0; f < F; f++) for (let j = 0; j < K; j++) {
    const t = f / fps, u = Math.min(1, Math.max(0, (t - 3) / 6)), ease = 1 - (1 - u) ** 3, a = (j / K) * 2 * Math.PI;
    pos[3 * (f * K + j)] = Math.cos(a) * (1 + 2 * (1 - ease)); pos[3 * (f * K + j) + 1] = Math.sin(a) * (1 + 2 * (1 - ease));
    col[f * K + j] = t < 3 || t >= 15 ? 0 : 0xffffff;
  }
  return { K, FP: F, FC: F, posFps: fps, colFps: fps, duration: D, pos, col, box: [[-1, -1], [1, 1]] };
}

test('Standzeit beginnt, wenn das Motiv fertig geformt ist; Anflug und Auflösen behalten ihr Tempo', () => {
  const clip = arrival(), segs = paceSegments(clip), seg = segs.find((s) => s.stand);
  assert.ok(seg, JSON.stringify(segs));
  // fertig geformt: Restgeschwindigkeit unter SETTLE, also nach dem Hauptteil des Abbremsens, nicht schon beim Aufleuchten
  assert.ok(seg.stand[0] >= 7.5 && seg.stand[0] <= 9.2 && seg.stand[1] >= 14.6, JSON.stringify(seg));
  const natural = 4, now = realTimes(clip, segs, natural), before = realTimes(clip, segs.map(({ stand, ...s }) => s), natural);
  const k = segs.indexOf(seg);
  assert.ok(Math.abs(now[k].stand - PACE_CAPS.stand) < 0.05, `steht ${now[k].stand.toFixed(2)} s`);
  // Anflug und Auflösen innerhalb des still-Abschnitts: dieselbe Echtzeit wie ohne Standzeit (anteilig am alten Tempo)
  const oldRate = Math.max(natural, (seg.b - seg.a) / PACE_CAPS.still), outside = (seg.stand[0] - seg.a) + (seg.b - seg.stand[1]);
  assert.ok(Math.abs(now[k].rest - outside / oldRate) < 0.02, `${now[k].rest.toFixed(3)} gegen ${(outside / oldRate).toFixed(3)}`);
  // alle anderen Abschnitte unverändert
  segs.forEach((s, i) => { if (i !== k) assert.ok(Math.abs(now[i].rest - before[i].rest) < 0.01, `${s.kind} ${s.a}`); });
});

test('keine Standzeit für Ruhepunkte einer Schwingung (Bokkenrijders b14) und fürs Abblenden am Ausschnittanfang (b02)', () => {
  const ROOT = new URL('../../public/media/projekte/bokkenrijders/showfolge/', import.meta.url);
  const segs = paceSegments(unpackClip(decodeFsb(readFileSync(new URL('b14.fsb', ROOT)))), [[25, 35.8]]);
  assert.ok(segs.filter((s) => s.kind === 'move').length >= 3, JSON.stringify(segs));
  assert.deepEqual(segs.filter((s) => s.stand), [], JSON.stringify(segs));
  const b02 = paceSegments(unpackClip(decodeFsb(readFileSync(new URL('b02.fsb', ROOT)))));
  assert.ok(!b02[0].stand && b02.at(-1).stand, JSON.stringify(b02));
});

const SLUGS = (() => {
  const ROOT = new URL('../../public/media/projekte/', import.meta.url);
  return readdirSync(ROOT).filter((slug) => existsSync(new URL(`${slug}/showfolge.json`, ROOT)));
})();

// Standzeit einer Szene: scene.stand, sonst index.stand, sonst 1,5 s (Marc legt sie je Show fest, 09.12.2026: Porträts,
// Countdown, Field Goal kürzer, Erdkugel länger)
const standOf = (index, scene) => scene.stand ?? index.stand ?? PACE_CAPS.stand;

// Wächter über alle echten Showfolgen: jede Szene der Show oben hält den Takt ein (Marc, 07.12.2026: Böllerciao-Turm, NFL-Schild)
test('alle Showfolgen: Anflug, Bewegung und Dunkel nie länger als der Takt erlaubt, Standzeit 1,5 s bzw. scene.stand', () => {
  const ROOT = new URL('../../public/media/projekte/', import.meta.url);
  let checked = 0, stands = 0;
  for (const slug of SLUGS) {
    const index = JSON.parse(readFileSync(new URL(`${slug}/showfolge.json`, ROOT), 'utf8'));
    for (const scene of index.scenes.filter((s) => !s.storyOnly)) {
      const clip = unpackClip(decodeFsb(readFileSync(new URL(`${slug}/showfolge/${scene.id}.fsb`, ROOT))));
      const segs = paceSegments(clip, scene.gaps ?? []);
      const want = standOf(index, scene);
      realTimes(clip, segs, (index.speed ?? 5) * (scene.speed ?? 1), scene.holds ?? [], 1, { ...PACE_CAPS, stand: want }).forEach(({ stand, rest }, i) => {
        const where = `${slug}/${scene.id} ${segs[i].kind} ${segs[i].a.toFixed(1)}–${segs[i].b.toFixed(1)}`;
        assert.ok(rest <= PACE_CAPS[segs[i].kind] + 0.1, `${where}: ${rest.toFixed(2)} s`);
        if (segs[i].stand) { stands++; assert.ok(Math.abs(stand - want) < 0.05, `${where}: steht ${stand.toFixed(2)} s statt ${want} s`); }
      });
      checked++;
    }
  }
  assert.ok(checked > 50 && stands > 150, `nur ${checked} Szenen, ${stands} Standzeiten geprüft`);
});

// Über die Uhr des Players (Glättung, Überblendung, nahtlose Anschlüsse): jedes Motiv steht sichtbar mindestens 1,4 s
// (bzw. 93 % seiner scene.stand) ohne Überblendung darüber, und Anflug/Auflösen bleiben so lang wie vorher.
test('alle Showfolgen, Player-Uhr: jedes Motiv steht seine Standzeit fertig geformt, Übergänge unverändert', () => {
  for (const slug of SLUGS) {
    const show = loadShow(slug), now = measure(show), before = new Map(measure(show, { legacy: true }).motifs.map((m) => [m.key, m]));
    assert.ok(now.motifs.length >= 5, `${slug}: ${now.motifs.length} Motive`);
    for (const m of now.motifs) {
      const want = standOf(show.index, show.scenes.find((s) => s.id === m.scene));
      assert.ok(m.steht >= 0.93 * want && m.steht <= want + 0.2, `${slug}/${m.scene} ${m.at}: steht ${m.steht.toFixed(2)} s statt ${want} s`);
      const o = before.get(m.key);
      if (!o || o.steht < 0.1) continue;
      // Aufbau wie vorher; Auflösen höchstens um das Anlaufen aus der langsamen Standzeit länger (Tempo-Glättung 0,12 s)
      const near = (x, y) => Math.abs(x - y) <= Math.max(0.15, 0.12 * y);
      assert.ok(near(m.aufbau, o.aufbau), `${slug}/${m.scene} ${m.at}: Aufbau ${o.aufbau.toFixed(2)} → ${m.aufbau.toFixed(2)} s`);
      if (show.index.source === 'show') assert.ok(Math.abs(m.aufloesen - o.aufloesen) <= Math.max(0.2, 0.12 * o.aufloesen), `${slug}/${m.scene} ${m.at}: Auflösen ${o.aufloesen.toFixed(2)} → ${m.aufloesen.toFixed(2)} s`);
    }
  }
});

test('Standzeit je Szene (scene.stand) und Tempo der Nutzerin', () => {
  const show = loadShow('bokkenrijders');
  const slow = { ...show, scenes: show.scenes.map((s) => (s.id === 'b09' ? { ...s, stand: 2.5 } : s)) };
  const b09 = measure(slow).motifs.find((m) => m.scene === 'b09');
  assert.ok(Math.abs(b09.steht - 2.5) < 0.1, `b09 steht ${b09.steht.toFixed(2)} s`);
  for (const m of measure(show, { userK: 2 }).motifs) assert.ok(m.steht >= 0.7 && m.steht <= 0.85, `${m.scene} bei 2×: ${m.steht.toFixed(2)} s`);
});

test('Lichtuhr (scene.lightPace): im Fenster langsamer, am Ende Sprung um skip, sonst Ausschnittzeit', () => {
  const pace = [[2, 6, 3], [8, 9, 0.5]];
  assert.equal(lightAt(undefined, 4.2), 4.2);
  assert.equal(lightAt(pace, 1), 1);
  assert.equal(lightAt(pace, 2), 2);
  assert.equal(lightAt(pace, 4), 2.5, 'Faktor (6 − 2 − 3) / 4 = 0,25');
  assert.equal(lightAt(pace, 6 - 1e-9) < 3 + 1e-6, true, 'kurz vor dem Ende b − skip');
  assert.equal(lightAt(pace, 6), 6, 'ab b wieder synchron');
  assert.equal(lightAt(pace, 8.5), 8.25);
});

test('Lichtuhr ändert den Takt nicht: Abschnitte und Standzeiten von Extraschicht und Triple Z wie ohne lightPace', () => {
  for (const slug of ['extraschicht-duisburg', 'fruehlingsshow-triple-z']) {
    const show = loadShow(slug), paced = show.scenes.filter((s) => s.lightPace);
    assert.ok(paced.length > 0, `${slug} ohne lightPace`);
    const withPace = measure(show);
    for (const s of paced) delete s.lightPace;
    assert.deepEqual(measure(show), withPace);
  }
});
