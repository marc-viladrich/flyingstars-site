// Fünfzehnte Fassung (Marc, 30.10.2026, 22 Uhr): Wächter für die Motiv-Änderungen dieser Runde (ohne Browser).
//   - FLYINGSTARS als Formation ohne Querstrich im A (Glyphe „Λ“ des Textplaners)
//   - Raketenflamme hängt an der Düse (Start und, seit 02.12.2026, Oberstufe nach der Stufentrennung), statt als Säule bis zum Boden
//   - QR-Code in ODYSSEY: die Scanlinie läuft von oben nach unten über den Code
//   - Antrag: die Hand aus FlyingStars' eigener Show (Foto), mit Armband, der Ring sitzt am Ende auf dem Ringfinger
import './show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { OCCASIONS } = await import('../src/content/show-configurator.js');
const { buildSequence } = await import('../src/scripts/show-scenes.js');
const { brandText } = await import('../src/scripts/scenes/text.js');
const { loadTextEngine, textFormation } = await import('../src/scripts/text-formation.js');

const motif = (o, id) => OCCASIONS.find((x) => x.id === o).motifs.find((m) => m.id === id);
const at = (b, j, t) => { const p = b.pts[j], o = [p[0], p[1], p[2] || 0, 1]; b.live?.(p, j, t, o); return o; };

test('FLYINGSTARS steht wie im Logo ohne Querstrich im A', async () => {
  assert.equal(brandText('FlyingStars'), 'FLYINGSTΛRS');
  assert.equal(brandText('Danke, flying stars!'), 'Danke, FLYINGSTΛRS!');
  assert.equal(brandText('Anna & Ben'), 'Anna & Ben');
  await loadTextEngine();
  const r = textFormation(brandText('FlyingStars'), 200);
  assert.ok(r && r.pts.length === 200 && !r.unknown.length, 'der Textplaner kennt die Glyphe');
});

// 02.12.2026: die Rakete nach Katalog Nr. 148 (scenes/rakete.js). Die Flamme der Unterstufe hängt an ihrer Düse, nach der
// Stufentrennung zündet die Oberstufe ihre eigene Flamme an ihrer Düse (vorher: Rampe, Orbit, Mondlandung).
test('Raketenflamme: hängt an der Düse, wächst beim Start, keine Säule; nach der Stufentrennung an der Oberstufe', async () => {
  for (const n of [300, 450, 600]) {
    const seq = await buildSequence([motif('launch', 'rakete')], 'ODYSSEY', n, [255, 255, 255], 'launch');
    const go = seq.beats.find((b) => b.caption.startsWith('Zündung'));
    const range = (name) => { let s = 0; for (const g of go.groups) { if (g.name === name) return Array.from({ length: g.count }, (_, k) => s + k); s += g.count; } return []; };
    const check = (t, stage, flameName, minLength) => {
      const body = range(stage).map((j) => at(go, j, t)), flame = range(flameName).map((j) => at(go, j, t)).filter((o) => o[3] > 0.3);
      const nozzle = Math.min(...body.filter((p) => Math.abs(p[0]) < 0.12).map((p) => p[1]));
      const top = Math.max(...flame.map((p) => p[1])), bottom = Math.min(...flame.map((p) => p[1])), L = top - bottom;
      assert.ok(flame.length > 5, `n ${n}, t ${t}: ${flameName} leuchtet`);
      assert.ok(Math.abs(top - nozzle) < 0.12, `n ${n}, t ${t}: Flamme beginnt an der Düse (${top.toFixed(2)} / ${nozzle.toFixed(2)})`);
      assert.ok(L < 0.75, `n ${n}, t ${t}: Flamme ${L.toFixed(2)} lang, keine Säule`);
      if (minLength) assert.ok(L > minLength, `n ${n}, t ${t}: nach der Zündung eine lange Flamme (${L.toFixed(2)})`);
      // Flammenform: am breitesten nah an der Düse, zur Spitze hin schmal
      const width = (a, b) => { const xs = flame.filter((p) => p[1] <= top - a * L && p[1] >= top - b * L).map((p) => p[0]); return xs.length ? Math.max(...xs) - Math.min(...xs) : 0; };
      assert.ok(width(0.15, 0.5) > 1.4 * width(0.75, 1), `n ${n}, t ${t}: oben ${width(0.15, 0.5).toFixed(2)} breit, Spitze ${width(0.75, 1).toFixed(2)}`);
    };
    for (const t of [0, 1.5, 3, 4.5]) check(t, 'stage1', 'trail', t >= 3 ? 0.3 : 0);
    for (const t of [7.5, 9.5]) check(t, 'stage2', 'flame2', 0.15);
  }
});

test('QR-Code in ODYSSEY: eine Scanlinie läuft von oben nach unten über den Code', async () => {
  // seit 96cb94b2 (02.12.2026) ist die 3D+-Fassung des QR-Codes der Anfang der Logo-Geschichte (qrLogoStory)
  // Runde 11 (Marc 16.12.2026): Handy, Code und „Scan me“ erst ab QR_SCAN_FROM (340), darunter steht nur das Logo
  const low = await buildSequence([motif('launch', 'logo')], 'ODYSSEY', 300, [255, 255, 255], 'launch');
  assert.ok(!low.beats.some((b) => /Scan me|Handy|QR/i.test(b.caption ?? '')), 'unter 340 kein QR-Code und kein „Scan me“');
  const seq = await buildSequence([motif('launch', 'logo')], 'ODYSSEY', 340, [255, 255, 255], 'launch');
  const scan = seq.beats.find((b) => b.caption.startsWith('„Scan me“'));
  const phone = scan.groups[0].count, ends = [phone - 2, phone - 1], code = Array.from({ length: scan.pts.length - phone }, (_, k) => phone + k);
  const ys = code.map((j) => scan.pts[j][1]), top = Math.max(...ys), bottom = Math.min(...ys);
  const y = (t) => at(scan, ends[0], t)[1];
  assert.ok(y(0) > top && y(3.4) < bottom, `die Enden der Linie fahren über den ganzen Code (${y(0).toFixed(2)} → ${y(3.4).toFixed(2)})`);
  for (let t = 0; t < 3.2; t += 0.1) assert.ok(y(t + 0.1) <= y(t) + 1e-9, 'der erste Durchgang läuft nur nach unten');
  assert.equal(at(scan, ends[1], 1.7)[1], y(1.7), 'beide Enden auf einer Höhe');
  // der Code steht still und wird nur heller, wo die Linie ist
  const lit = (t) => code.map((j) => at(scan, j, t));
  for (const t of [0.8, 1.6, 2.4]) for (const o of lit(t)) assert.ok(o[3] >= 1);
  const row = (t) => { const L = lit(t), near = L.filter((o) => Math.abs(o[1] - y(t)) < 0.05); return near.length ? Math.min(...near.map((o) => o[3])) : 2; };
  assert.ok(row(1.6) > 1.5, 'die Reihe unter der Linie leuchtet auf');
});

test('Antrag: die Hand aus FlyingStars’ Foto mit Armband, der Ring endet auf dem Ringfinger', async () => {
  for (const n of [300, 450, 600]) { // Runde 10: der Antrag spielt ab dem Einstieg in 3D+ (300)
    const seq = await buildSequence([motif('hochzeit', 'antrag')], 'ODYSSEY', n, [255, 255, 255], 'hochzeit');
    const b = seq.beats.find((x) => x.caption.startsWith('eine Hand')), ring = b.groups.find((g) => g.name === 'ring').count, body = b.groups.find((g) => g.name === 'body').count;
    assert.equal(b.pts.length, n);
    const gold = b.pts.slice(ring, ring + body).filter((p) => p[3] > p[5] + 60).length; // das Armband in Gold
    // das Armband bekommt 14 % der Hand, höchstens die 46 Drohnen des Fotos (bei 300 Drohnen 32, Kontaktbogen Runde 10)
    const want = Math.min(46, Math.round(body * 0.14));
    assert.ok(Math.abs(gold - want) <= 4, `${gold} Armband-Drohnen (erwartet ${want}, Foto: 46)`);
    // die Hand füllt das Bild von −1 bis 1 (Foto-Einheiten), der Ring sitzt am Ende auf dem Ringfinger
    const hand = b.pts.slice(ring, ring + body), xs = hand.map((p) => p[0]), yH = hand.map((p) => p[1]);
    assert.ok(Math.max(...yH) - Math.min(...yH) > 1.9 && Math.max(...xs) - Math.min(...xs) > 1.9);
    const end = Array.from({ length: ring }, (_, j) => at(b, j, 7.4)), cx = end.reduce((s, o) => s + o[0], 0) / ring, cy = end.reduce((s, o) => s + o[1], 0) / ring;
    const nearest = Math.min(...hand.map((p) => Math.hypot(p[0] - cx, p[1] - cy)));
    assert.ok(nearest < 0.2 && cx > -0.75 && cx < -0.2 && cy > -0.7 && cy < 0, `Ring bei (${cx.toFixed(2)}, ${cy.toFixed(2)}), nächste Handlinie ${nearest.toFixed(2)}`);
  }
});
