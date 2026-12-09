// Showdaten aus echten FlyingStars-Shows (src/scripts/show-data.js): Format der Ausschnitte für Fallstudien und Konfigurator.
// Aufruf: node --test scripts/show-data.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { decodeFsb, encodeFsb } from '../src/scripts/show-data-fsb.js';
import { unpackClip, sampleTrack, createTrackSampler } from '../src/scripts/show-data.js';

test('Differenzen ab dem zweiten Bild werden aufsummiert, Farbe 0 heißt aus, An- und Ausgehen weich', () => {
  // 2 Spuren, 2 Positionsbilder, 2 Farbbilder; Spur 1 geht im zweiten Farbbild aus
  const clip = unpackClip({ id: 't', tracks: 2, q: 250, posFps: 1, colFps: 1, duration: 1, box: [[-250, -250, 0], [250, 250, 0]], lit: 2,
    p: [0, 0, 0, 250, 0, 0, /* Bild 2 als Änderung */ 250, 0, 0, 0, 0, 0], c: [0xf00, 0x0f0, /* Bild 2 */ 0, -0x0f0] });
  const o = new Float32Array(7);
  assert.equal(sampleTrack(clip, 0, 1, o), true); assert.equal(o[0], 1); assert.deepEqual([o[3], o[4], o[5]], [255, 0, 0]);
  assert.equal(sampleTrack(clip, 0, 0.5, o), true); assert.equal(o[0], 0.5);
  // Runde 6: ein helles Licht schaltet wie eine LED in der Mitte zwischen zwei Abtastpunkten (kein Überblenden zweier Posen)
  assert.equal(sampleTrack(clip, 1, 0.4, o), true); assert.equal(o[6], 1, 'hell: bis zur Mitte voll an');
  assert.equal(sampleTrack(clip, 1, 0.6, o), false, 'hell: ab der Mitte aus');
  sampleTrack(clip, 1, 1, o); assert.equal(o[6], 0, 'am Ende aus');
});

test('gedimmte Lichter gehen weich aus, große Farbsprünge schalten hart', () => {
  // Spur 0: dunkles Grün (4 Bit: 0x050) geht aus; Spur 1: Blau springt auf Rot
  const clip = unpackClip({ id: 't', tracks: 2, q: 250, posFps: 1, colFps: 1, duration: 1, box: [[-250, -250, 0], [250, 250, 0]], lit: 2,
    p: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], c: [0x050, 0x00f, -0x050, 0xf00 - 0x00f] });
  const o = new Float32Array(7);
  sampleTrack(clip, 0, 0.5, o, 1); assert.ok(Math.abs(o[6] - 0.5) < 1e-6, 'gedimmt: weich');
  sampleTrack(clip, 1, 0.4, o, 1); assert.deepEqual([o[3], o[4], o[5]], [0, 0, 255], 'vor der Mitte Blau');
  sampleTrack(clip, 1, 0.6, o, 1); assert.deepEqual([o[3], o[4], o[5]], [255, 0, 0], 'danach Rot, kein Violett');
});

test('eigene Lichtuhr (6. Argument): Farbe nach tc, Position nach t', () => {
  // Spur 0 fliegt von x 0 nach 1 und wechselt von Rot zu Grün; ohne tc folgen beide derselben Uhr
  const clip = unpackClip({ id: 't', tracks: 1, q: 250, posFps: 1, colFps: 1, duration: 1, box: [[-250, -250, 0], [250, 250, 0]], lit: 1,
    p: [0, 0, 0, 250, 0, 0], c: [0xf00, -0xf00 + 0x0f0] });
  const sample = createTrackSampler(clip, true), o = new Float32Array(7), ref = new Float32Array(7);
  assert.equal(sample(0.9, 0, ref), true);
  assert.equal(sample(0.9, 0, o, undefined, false, 0.9), true);
  assert.deepEqual([...o], [...ref], 'tc = t ist der Standard');
  assert.equal(sample(0.9, 0, o, undefined, false, 0.1), true);
  assert.equal(o[0], ref[0], 'Position bleibt bei t');
  assert.deepEqual([o[3], o[4], o[5]], [255, 0, 0], 'Farbe aus tc = 0,1 (noch rot)');
  assert.deepEqual([ref[3], ref[4], ref[5]], [0, 255, 0], 'ohne Lichtuhr schon grün');
  // gleiches t, anderes tc: der Zwischenspeicher je Zeit darf die alte Farbe nicht liefern
  assert.equal(sample(0.9, 0, o, undefined, false, 0.9), true);
  assert.deepEqual([o[3], o[4], o[5]], [0, 255, 0]);
});

test('FSB v1 erhält die JSON-Header und beide Differenzstreams verlustfrei', () => {
  const json = JSON.stringify({
    id: 'frühling', fmt: 3, tracks: 1, q: 1000, bits: 6, posFps: 2, colFps: 2, duration: 1,
    box: [[-1000, -1000, 0], [1000, 1000, 1000]], lit: 1,
    p: [-1000, 0, 700, 63, -64, 64, -65, 2000, -30000],
    c: [262143, -130721, -131422],
  });
  const original = JSON.parse(json);
  const bytes = encodeFsb(original);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  assert.deepEqual(unpackClip(buffer), unpackClip(original));

  const limits = [-2147483648, -32769, -128, 0, 127, 32768, 2147483647];
  const decoded = decodeFsb(encodeFsb({ ...original, p: limits }));
  assert.deepEqual({ ...decoded, p: [...decoded.p], c: [...decoded.c] }, { ...original, p: limits });
  assert.throws(() => decodeFsb(bytes.subarray(0, -1)), /FSB/);
});

test('jede Showfolge einer Fallstudie hat je Szene Daten und Vorschaubild, die Daten passen zur Spurzahl', () => {
  const root = new URL('../public/media/projekte/', import.meta.url);
  for (const slug of readdirSync(root)) {
    const index = new URL(`${slug}/showfolge.json`, root);
    if (!existsSync(index)) continue;
    const { tracks, scenes } = JSON.parse(readFileSync(index, 'utf8'));
    assert.ok(scenes.length >= 3, `${slug}: zu wenige Szenen`);
    for (const { id, storyOnly, part } of scenes) {
      const data = decodeFsb(readFileSync(new URL(`${slug}/showfolge/${id}.fsb`, root)));
      assert.equal(data.tracks, tracks, `${slug}/${id}: Spurzahl`);
      if (data.fmt === 4) {
        assert.equal(data.pCounts.length, tracks, `${slug}/${id}: Positionen`);
        assert.ok(Math.abs(data.FP - 1 - data.duration * data.posFps) < 1.01, `${slug}/${id}: Länge passt zur Bildzahl`);
        assert.ok(existsSync(new URL(`${slug}/showfolge/${id}.fsb.br`, root)), `${slug}/${id}: Brotli-Datei fehlt`);
      } else {
        assert.equal(data.p.length % (3 * tracks), 0, `${slug}/${id}: Positionen`);
        assert.equal(data.c.length % tracks, 0, `${slug}/${id}: Farben`);
        assert.ok(Math.abs(data.p.length / (3 * tracks) - 1 - data.duration * data.posFps) < 1.01, `${slug}/${id}: Länge passt zur Bildzahl`);
      }
      // Szenen nur für die Geschichte und zweite Teile einer Szene stehen auf keiner Karte und brauchen kein Vorschaubild
      if (!storyOnly && !part) assert.ok(existsSync(new URL(`${slug}/showfolge/${id}.webp`, root)), `${slug}/${id}: Vorschaubild fehlt`);
    }
  }
});

test('Showfolgen im gemeinsamen Rahmen: direkt anschließende Ausschnitte setzen nahtlos fort', () => {
  // Marc, Runde 4: der Schriftzug „rastete ein“, weil jeder Ausschnitt einzeln eingepasst war. Im Rahmen „show“ steht jede
  // Drohne am Ende eines Ausschnitts dort, wo sie im nächsten (from = to) beginnt.
  const root = new URL('../public/media/projekte/', import.meta.url);
  let checked = 0;
  for (const slug of readdirSync(root)) {
    const index = new URL(`${slug}/showfolge.json`, root);
    if (!existsSync(index)) continue;
    const { frame, scenes, loopJoined } = JSON.parse(readFileSync(index, 'utf8'));
    if (frame !== 'show') continue;
    const load = (id) => unpackClip(decodeFsb(readFileSync(new URL(`${slug}/showfolge/${id}.fsb`, root))));
    // loopJoined: auch die Schleife vom letzten zum ersten Bild ist nahtlos (E.ON)
    const visible = scenes.filter((s) => !s.storyOnly);
    for (let i = 0; i < visible.length; i++) {
      const a = visible[i], b = visible[(i + 1) % visible.length];
      if (i + 1 === visible.length ? !loopJoined : Math.abs(b.from - a.to) > 0.05) continue;
      const ca = load(a.id), cb = load(b.id), o = new Float32Array(7), q = new Float32Array(7);
      let worst = 0;
      for (let j = 0; j < ca.K; j += 7) { sampleTrack(ca, j, ca.duration, o); sampleTrack(cb, j, 0, q); worst = Math.max(worst, Math.hypot(o[0] - q[0], o[1] - q[1])); }
      assert.ok(worst < 0.02, `${slug}: ${a.id} → ${b.id} springt um ${worst.toFixed(3)}`);
      checked++;
    }
  }
  assert.ok(checked > 5, 'zu wenige Nähte geprüft');
});
