// Der Drache (Runde 10b, neu gebaut in Runde 11). Marc 20.11.2026: „im Vergleich mit den Delfinen sieht der Drache mega
// krass 2D aus … In 3D eher diesen Dragon Flying Upward und in 3D+ sowas wie den Aztec Style Dragon Head“, nach der ersten
// Fassung: „Bei den ganzen Drachenmotiven … musst du dir echt mal mehr Mühe machen“ (Kopf bei 300 zu dicht und fischartig,
// Sonnenscheibe raus). Maßstab: Fußballer, Fahrzeuge und Baumstern (catalog-3d/sport.js, technik.js, scenes/schnee.js).
//
// Gebaut wie die Fahrzeuge: jede Form ist eine Seitenkontur auf BEIDEN Seiten (im Profil eine saubere Linie, im Schwenk
// sichtbares Volumen) mit wenigen Querkanten an den markanten Ecken; der Hals als Röhre mit Kammlinie, Reifen erst bei
// mehr Drohnen. Keine Füllung, keine Linie, die nichts sagt.
//
//   dragonRise (3D, ab 200): ein östlicher Drache schraubt sich in Windungen nach oben (Runde 11b neu, Marc: „3D Drache ist
//     noch mega whack“). Der Kopf mit Hörnern, Mähne und Barteln steht ruhig über den Windungen und schaut sich in der
//     Dreiviertelansicht um; die Windungen drehen sich stetig, so dass sie unter ihm aufzusteigen scheinen, eine Welle
//     läuft vom Hals zur Schwanzquaste. Ab 400 Beine mit Krallen, Bauchschuppen, Barteln und die Perle, der er nachjagt;
//     ab 700 vier Beine und eine reichere Mähne.
//   dragonHead (3D+, ab 300): der Drachenkopf mit Feuerstoß, seit Runde 7 (13.12.2026) eigenes Modul nach dem
//     Phönix-/Rentier-Paradigma (modellierte Hülle, Konturlinien, Skelett): catalog-3d/drachenkopf.js.
// Die alten Fassungen (scenes/festival.js dragon3d/dragonStory) bleiben ungespielt im Code. Wächter: scripts/drache.test.mjs.
import { TAU, GOLD, ORANGE, RED, CYAN, WARM, mix, smooth, yaw, pitch } from '../../show-motion.js';
import { curves, assemble } from './kit.js';
import { dragonHead, headModel, headLevel, headLineCount } from './drachenkopf.js';

export { headModel, headLevel, headLineCount };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const addv = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Catmull-Rom durch Kontrollpunkte (2D oder 3D), per Stücke je Abschnitt. */
function spline(ctrl, per = 10) {
  const out = [], D = ctrl[0].length;
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const u = k / per, u2 = u * u, u3 = u2 * u;
      out.push(Array.from({ length: D }, (_, q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * u + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * u2 + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * u3)));
    }
  }
  out.push(ctrl[ctrl.length - 1].slice());
  return out;
}
/** Quadratische Bézierkurve von a nach b mit Kontrollpunkt c (2D), k Stücke. */
const quad = (a, b, c, k = 8) => Array.from({ length: k + 1 }, (_, i) => { const u = i / k, v = 1 - u; return [v * v * a[0] + 2 * u * v * c[0] + u * u * b[0], v * v * a[1] + 2 * u * v * c[1] + u * u * b[1]]; });
/** Umriss eines Bandes um eine 2D-Mittellinie mit halber Breite w(u) (u = 0 … 1): Horn, Feder, Stachel. */
function ribbon(c, w) {
  const L = [], R = [], m = c.length;
  for (let i = 0; i < m; i++) {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(m - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, h = w(i / (m - 1));
    L.push([c[i][0] - (dy / l) * h, c[i][1] + (dx / l) * h]); R.push([c[i][0] + (dy / l) * h, c[i][1] - (dx / l) * h]);
  }
  return [...L, ...R.reverse().slice(1)];
}

// =====================================================================================================================
// 3D: der aufsteigende Drache, Runde 11b neu gedacht (Marc 21.11.2026: „3D Drache ist noch mega whack“). Gebaut nach dem
// Prinzip der Krake (scenes/gross/tintenfisch.js): Körper sind Bänder um eine Mittellinie, jede Drohne sitzt fest an
// ihrer Stelle (s entlang, Seite), Bewegung ändert nur die Mittellinie; so fliegt jede Drohne eine weiche Bahn.
// =====================================================================================================================
const lerpR = (a, b, u) => a + (b - a) * u;
const crossR = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Kubische Bézierkurve (3D) bei e ∈ [0, 1]. */
const bez3 = (a, b, c, d, e, out) => { const v = 1 - e; for (let q = 0; q < 3; q++) out[q] = v * v * v * a[q] + 3 * v * v * e * b[q] + 3 * v * e * e * c[q] + e * e * e * d[q]; return out; };
const dotR = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const share2 = (n, w) => { const s = w.reduce((a, b) => a + b, 0), raw = w.map((x) => (n * x) / s), out = raw.map(Math.floor); let r = n - out.reduce((a, b) => a + b, 0); raw.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (r > 0) { out[i]++; r--; } }); return out; };
/** Detailstufe des aufsteigenden Drachen: 0 bis 399, 1 bis 699, 2 ab 700. */
export const riseLevel = (n) => (n >= 700 ? 2 : n >= 400 ? 1 : 0);

// ---- Drachenkopf (Anleihe beim 3D+-Kopf): Profil in der Mittelebene, Auge, Braue, Nüster, Fangzahn auf beiden Seiten,
// zwei Hörner in der Tiefe auseinander. Kopfrahmen: x nach hinten (Schnauze bei −x), y oben, z zur Seite. Länge ≈ 0,62.
const HP_TOP = [[-0.5, 0.0], [-0.52, 0.055], [-0.46, 0.1], [-0.4, 0.095], [-0.36, 0.12], [-0.2, 0.14], [-0.13, 0.205], [-0.07, 0.165], [0.03, 0.19], [0.12, 0.17], [0.17, 0.1], [0.16, 0.0]];
const HP_LIP = [[0.16, 0.0], [0.04, -0.02], [-0.25, -0.02], [-0.46, -0.01], [-0.5, 0.0]];
const HP_JAW = [[0.02, -0.04], [-0.22, -0.04], [-0.44, -0.055], [-0.47, -0.09], [-0.4, -0.12], [-0.18, -0.13], [0.05, -0.11], [0.12, -0.04]];
const hw = (x) => 0.06 + 0.07 * smooth((x + 0.5) / 0.55); // halbe Kopfbreite (breit genug, dass er von vorn ein Gesicht hat)
function headLines(lv) {
  const side = (pts2, k, w = hw, lift = 0) => pts2.map(([x, y]) => [x, y, k * (w(x) + lift)]);
  const lines = [];
  lines.push({ tag: 'kopf', pts: [...HP_TOP, ...HP_LIP.slice(1)].map(([x, y]) => [x, y, 0]), closed: true });
  lines.push({ tag: 'kiefer', pts: HP_JAW.map(([x, y]) => [x, y, 0]) });
  const eye = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU; return [-0.12 + Math.cos(a) * 0.035, 0.11 + Math.sin(a) * 0.02]; });
  for (const k of [-1, 1]) {
    lines.push({ tag: 'auge', pts: side(eye, k, hw, 0.005), closed: true });
    lines.push({ tag: 'braue', pts: side(quad([-0.2, 0.135], [-0.04, 0.15], [-0.12, 0.19], 6), k, hw, 0.008) });
    lines.push({ tag: 'zahn', pts: side([[-0.42, -0.01], [-0.405, -0.075], [-0.39, -0.01]], k, (x) => hw(x) * 0.7) });
    // Horn: vom Scheitel weit nach hinten oben, in der Tiefe nach außen
    const hc = spline([[0.0, 0.18], [0.12, 0.29], [0.26, 0.36], [0.38, 0.37]], 5), hz = (i) => k * (0.05 + 0.09 * (i / (hc.length - 1)));
    if (lv >= 1) { const o = ribbon(hc, (u) => 0.03 * (1 - u) ** 0.9); lines.push({ tag: 'horn', pts: o.map(([x, y], i) => [x, y, hz(i < hc.length ? i : 2 * hc.length - 2 - i)]), closed: true }); }
    else lines.push({ tag: 'horn', pts: hc.map(([x, y], i) => [x, y, hz(i)]) });
  }
  return lines;
}

// ---- Band entlang einer Mittellinie: Lage zur Zeit aus C (Punkte), T (Tangenten), N (Bandnormale), W (halbe Breite)
/** Rahmen entlang einer Mittellinie: T Tangente, N möglichst „oben“ (Rücken), B = T × N. */
function frames(C) {
  const m = C.length, T = [], N = [], B = [];
  for (let i = 0; i < m; i++) {
    const a = C[Math.max(0, i - 1)], b = C[Math.min(m - 1, i + 1)], t = norm(sub(b, a)), up = [0, 1, 0], d = dotR(up, t);
    let nn = norm([up[0] - d * t[0], up[1] - d * t[1], up[2] - d * t[2]]); if (!Number.isFinite(nn[0])) nn = [1, 0, 0];
    T.push(t); N.push(nn); B.push(crossR(t, nn));
  }
  return { T, N, B };
}
/** Punkt auf dem Band: Stelle s ∈ [0, 1] (Index-Interpolation), Querlage q (Vielfaches der halben Breite entlang N), r entlang B. */
function onBand(C, F, W, s, q, r, out) {
  const f = s * (C.length - 1), i = Math.min(C.length - 2, Math.floor(f)), w = f - i;
  for (let k = 0; k < 3; k++) {
    const c = lerpR(C[i][k], C[i + 1][k], w), n = lerpR(F.N[i][k], F.N[i + 1][k], w), b = lerpR(F.B[i][k], F.B[i + 1][k], w), h = lerpR(W[i], W[i + 1], w);
    out[k] = c + n * q * h + b * r * h;
  }
  return out;
}

// ---- Der östliche Drache, der sich als Spirale nach oben schraubt. Verglichen mit einem westlichen Drachen mit großen
// Flügelflächen (Runde 11b, Kontaktbogen): der las sich wie ein Kolibri, die Flächen wirkten steif; die Spirale trägt Raum
// und Bewegung.
const EAST = { RX: 1.25, RZ: 0.85, H: 1.85, top: 0.5, turns: 1.55, M: 240, S0: 0.14 };
/** Kopf: ruhig oben über den Windungen, Dreiviertelansicht zum Publikum; schaut sich langsam um. k = Kopfgröße. */
const eastHead = (t, on, lv) => {
  const a = 0.62 + on * 0.22 * Math.sin((t * TAU) / 13), fwd = norm([-Math.cos(a), 0.22 + on * 0.05 * Math.sin((t * TAU) / 7), Math.sin(a)]);
  const up = norm(sub([0, 1, 0], scale(fwd, fwd[1]))), sd = crossR(fwd, up), k = [1.6, 1.7, 1.8][lv];
  return { o: [-0.42, EAST.top + 0.78 + on * 0.04 * Math.sin((t * TAU) / 6.5), 0.2], fwd, up, sd, k };
};
/** Mittellinie zur Zeit t (Kopf bei s = 0 oben, Schwanz unten). Die Windungen drehen sich stetig um die Hochachse, so dass
 * sie unter dem ruhigen Kopf aufzusteigen scheinen; eine Welle läuft vom Hals zum Schwanz (Nachlauf). Der Hals führt als
 * Bogen vom Hinterkopf in die erste Windung. */
function eastLine(t, on, lv) {
  const { RX, RZ, H, top, turns, M, S0 } = EAST, C = [], W = [], wide = [0.1, 0.12, 0.13][lv];
  const P = (s) => {
    const wave = on * Math.sin(TAU * (1.4 * s - t / 3.2)), th = -0.2 - s * turns * TAU - (t * TAU) / 18, r = (1 - 0.3 * s) * (1 + 0.12 * wave * s);
    return [RX * r * Math.cos(th), top - s * H + 0.16 * wave * Math.min(1, s * 2.5), RZ * r * Math.sin(th)];
  };
  const h = eastHead(t, on, lv), A = addv(h.o, scale(h.fwd, -0.17 * h.k)), D = P(S0), D2 = P(S0 + 0.01), dD = norm(sub(D, D2));
  // der Hals als S: vom Hinterkopf erst nach hinten und zur Seite, dann in einem Bogen in die erste Windung
  const B1 = addv(addv(addv(A, scale(h.fwd, -0.55)), scale(h.sd, -0.35)), [0, -0.05, 0]), B2 = addv(D, scale(dD, 0.9));
  for (let i = 0; i <= M; i++) {
    const s = i / M;
    if (s < S0) C.push(bez3(A, B1, B2, D, s / S0, [0, 0, 0])); else C.push(P(s));
    W.push(wide * (0.55 + 0.45 * smooth(s / 0.12)) * (1 - 0.8 * smooth((s - 0.35) / 0.65)));
  }
  return { C, W };
}
/** Teile als Stellen auf dem Band (Körper) und im Kopfrahmen (Kopf). */
function eastModel(n) {
  const lv = riseLevel(n);
  // Kopf: Linien im Kopfrahmen, gleichmäßig verteilt (assemble)
  const head = headLines(lv), headParts = [...new Set(head.map((l) => l.tag))].map((tag) => curves(tag, head.filter((l) => l.tag === tag).map((l) => (l.closed ? { pts: l.pts, closed: true } : l.pts)), { w: 1.15 }));
  // Längen der Körperteile (Ruhelage) für die Verteilung
  const { C } = eastLine(0, 0, lv), bodyLen = (() => { let L = 0; for (let i = 1; i < C.length; i++) L += Math.hypot(...sub(C[i], C[i - 1])); return L; })();
  const headLen = head.reduce((a, l) => a + (() => { let L = 0; const p = l.closed ? [...l.pts, l.pts[0]] : l.pts; for (let i = 1; i < p.length; i++) L += Math.hypot(...sub(p[i], p[i - 1])); return L; })(), 0) * 1.15;
  const spikes = lv >= 1 ? 18 : 12, spikeLen = spikes * 0.16, scales = lv >= 1 ? 26 : 0, scaleLen = scales * 0.11, legs = lv >= 2 ? 4 : lv >= 1 ? 2 : 0, legLen = legs * 0.62;
  const K = eastHead(0, 0, lv).k, mane = [2, 4, 6][lv], maneLen = mane * 0.5 * K;
  const whisk = lv >= 1 ? 2 : 0, whiskLen = whisk * 0.55 * K, tuft = 3, tuftLen = tuft * 0.22, pearl = lv >= 1 ? 1 : 0, pearlLen = pearl * 0.45 * K;
  const [nBody, nHead, nSpike, nScale, nLeg, nWhisk, nTuft, nPearl, nMane] = share2(n, [2 * bodyLen, headLen * K, spikeLen, scaleLen, legLen, whiskLen, tuftLen, pearlLen, maneLen]);
  const slots = [];
  // Körper: zwei Kanten (Rücken q = +1, Bauch q = −1), gleichmäßig in s; zum Kopf hin beginnt er am Hinterkopf
  const [nb0, nb1] = share2(nBody, [1, 1]);
  for (const [cnt, q] of [[nb0, 1], [nb1, -1]]) for (let i = 0; i < cnt; i++) slots.push({ kind: 'body', s: 0.02 + 0.98 * ((i + (q > 0 ? 0.25 : 0.75)) / cnt), q });
  // Rückenkamm: Zacken über der Rückenkante (zwei Drohnen je Zacke: Spitze und Flanke)
  // mindestens drei Drohnen je Zacke (Flanke, Spitze, Flanke), sonst liegen einzelne Zackenpunkte auf der Rückenkante
  const zk = Math.max(1, Math.min(spikes, Math.floor(nSpike / 3)));
  for (let i = 0; i < nSpike; i++) { const z = Math.floor((i * zk) / nSpike), f = (((i * zk) / nSpike) % 1) + (0.5 * zk) / nSpike; slots.push({ kind: 'spike', s: 0.2 + (0.52 * (z + 0.5)) / zk, f, w: 0.52 / zk }); }
  for (let i = 0; i < nScale; i++) { const z = Math.floor((i * scales) / nScale), f = ((i * scales) / nScale) % 1; slots.push({ kind: 'scale', s: 0.08 + (0.55 * (z + 0.5)) / scales, f }); }
  for (let i = 0; i < nLeg; i++) { const g = Math.floor((i * legs) / nLeg), f = ((i * legs) / nLeg) % 1; slots.push({ kind: 'leg', g, f }); }
  for (let i = 0; i < nWhisk; i++) { const g = Math.floor((i * whisk) / nWhisk), f = ((i * whisk) / nWhisk) % 1; slots.push({ kind: 'whisk', g, f }); }
  for (let i = 0; i < nTuft; i++) { const g = Math.floor((i * tuft) / nTuft), f = ((i * tuft) / nTuft) % 1; slots.push({ kind: 'tuft', g, f }); }
  for (let i = 0; i < nPearl; i++) slots.push({ kind: 'pearl', f: i / nPearl });
  for (let i = 0; i < nMane; i++) { const g = Math.floor((i * mane) / nMane), f = ((i * mane) / nMane) % 1; slots.push({ kind: 'mane', g, f, m: mane }); }
  const hd = assemble(headParts, nHead);
  hd.pts.forEach((p, i) => slots.push({ kind: 'head', p, tag: hd.tags[i] }));
  return { lv, slots };
}
const EAST_LEGS = [0.16, 0.48, 0.3, 0.62];
/** Lage aller Drohnen zur Zeit t. */
function eastScene(model) {
  let at = NaN, C, W, F, H = null;
  const ready = (t) => {
    if (t === at) return; at = t;
    const on = smooth(t / 2); ({ C, W } = eastLine(t, on, model.lv)); F = frames(C); H = eastHead(t, on, model.lv);
  };
  const tmp = [0, 0, 0];
  return (q, t, out) => {
    ready(t);
    if (q.kind === 'body') return onBand(C, F, W, q.s, q.q, 0, out);
    if (q.kind === 'spike') { // Zacke: von der Rückenkante nach oben hinten und zurück
      const a = 0.5 + 0.5 * (q.f < 0.5 ? q.f * 2 : 2 - q.f * 2), ds = 0.7 * q.w * (q.f - 0.5); onBand(C, F, W, Math.min(1, q.s + ds), 1, 0, out);
      const i = Math.round(q.s * (C.length - 1)), h = 0.08 * (1 - 0.5 * q.s) * a; for (let k = 0; k < 3; k++) out[k] += F.N[i][k] * h; return out;
    }
    if (q.kind === 'scale') { const a = Math.PI * (0.18 + 0.64 * q.f); return onBand(C, F, W, q.s + 0.008 * Math.cos(a), -Math.cos(a) * 0.9, Math.sin(a) * 1.1, out); } // Bauchschuppe: Bogen über die Vorderseite
    if (q.kind === 'leg') { // Bein: Oberschenkel vom Bauch nach außen unten, Unterschenkel nach vorn, drei gespreizte Krallen
      const s = EAST_LEGS[q.g], i = Math.round(s * (C.length - 1)), side = q.g % 2 ? 1 : -1, dirO = scale(F.B[i], side), dn = scale(F.N[i], -1), fw = scale(F.T[i], -1);
      const base = onBand(C, F, W, s, -0.5, side * 0.8, tmp).slice(), sw = 0.03 * Math.sin((t * TAU) / 3 + q.g * 1.7);
      const knee = addv(base, addv(scale(dn, 0.13), scale(dirO, 0.12 + sw))), ankle = addv(knee, addv(scale(dn, 0.1), scale(fw, 0.1)));
      const claw = (a) => addv(ankle, addv(scale(fw, 0.07 * Math.cos(a)), addv(scale(dirO, 0.07 * Math.sin(a)), scale(dn, 0.03))));
      if (q.f < 0.55) { const pts = [base, knee, ankle], u = (q.f / 0.55) * 2, k0 = Math.min(1, Math.floor(u)), w = u - k0; for (let k = 0; k < 3; k++) out[k] = lerpR(pts[k0][k], pts[k0 + 1][k], w); return out; }
      const c = Math.min(2, Math.floor(((q.f - 0.55) / 0.45) * 3)), v = ((q.f - 0.55) / 0.45) * 3 - c, tip = claw((c - 1) * 0.75);
      for (let k = 0; k < 3; k++) out[k] = lerpR(ankle[k], tip[k], 0.45 + 0.55 * v); return out;
    }
    if (q.kind === 'tuft') { // Schwanzquaste: drei Flammenblätter an der Schwanzspitze
      const i = C.length - 1, tip = C[i], a = (q.g - 1) * 0.6, d = norm(addv(scale(F.T[i], Math.cos(a)), scale(F.N[i], Math.sin(a)))), L = 0.2, u = q.f, side = u < 0.5 ? 1 : -1, v = 0.25 + 0.75 * (1 - Math.abs(1 - 2 * u));
      for (let k = 0; k < 3; k++) out[k] = tip[k] + d[k] * L * v + F.B[i][k] * 0.04 * side * Math.sin(Math.PI * v) + F.N[i][k] * 0.03 * Math.sin(TAU * v + t);
      return out;
    }
    const h = H;
    if (q.kind === 'head') { const p = q.p, m = h.k; for (let k = 0; k < 3; k++) out[k] = h.o[k] - h.fwd[k] * p[0] * m + h.up[k] * p[1] * m + h.sd[k] * p[2] * m; return out; }
    if (q.kind === 'whisk') { // Bartel: von der Nüster in einer langen Welle nach hinten unten, weht
      const k1 = q.g ? 1 : -1, u = q.f, x = -0.45 + 0.95 * u, y = 0.0 - 0.18 * u - 0.1 * Math.sin(Math.PI * u) + 0.05 * u * Math.sin(TAU * (u - t / 2.2)), z = k1 * (0.06 + 0.16 * u);
      for (let k = 0; k < 3; k++) out[k] = h.o[k] + h.k * (-h.fwd[k] * x + h.up[k] * y + h.sd[k] * z); return out;
    }
    if (q.kind === 'mane') { // Mähne: Strähnen vom Hinterkopf nach hinten, abwechselnd links und rechts, wehen mit Nachlauf
      const sg = q.g % 2 ? 1 : -1, row = Math.floor(q.g / 2) / Math.max(1, q.m / 2 - 1), u = q.f, w = Math.sin(TAU * (1.1 * u - t / 2.4) + q.g * 0.9);
      const x = 0.06 + 0.06 * row + 0.5 * u, y = 0.16 - 0.1 * row + 0.1 * u * (1 - row) + 0.05 * u * w, z = sg * (0.05 + 0.12 * u + 0.04 * u * w);
      for (let k = 0; k < 3; k++) out[k] = h.o[k] + h.k * (-h.fwd[k] * x + h.up[k] * y + h.sd[k] * z); return out;
    }
    if (q.kind === 'pearl') { // die Perle vor dem Kopf: ein Ring, dem er nachjagt
      const a = q.f * TAU, c = addv(h.o, addv(scale(h.fwd, 0.62 * h.k), scale(h.up, 0.05 * h.k))), r = 0.07 * h.k, e1 = h.sd, e2 = norm(addv(h.up, scale(h.fwd, 0.3)));
      for (let k = 0; k < 3; k++) out[k] = c[k] + (e1[k] * Math.cos(a) + e2[k] * Math.sin(a)) * r; return out;
    }
    return out;
  };
}
const eastColour = (q) => {
  if (q.kind === 'head') return { auge: CYAN, zahn: WARM, horn: mix(WARM, GOLD, 0.4), braue: GOLD }[q.tag] ?? mix(GOLD, ORANGE, 0.25);
  if (q.kind === 'body') return q.q > 0 ? mix(ORANGE, RED, 0.25 + 0.45 * q.s) : mix(GOLD, ORANGE, 0.2 + 0.5 * q.s);
  if (q.kind === 'spike') return mix(GOLD, ORANGE, 0.3 * q.s);
  if (q.kind === 'scale') return mix(GOLD, WARM, 0.3);
  if (q.kind === 'whisk' || q.kind === 'tuft') return mix(GOLD, ORANGE, 0.5);
  if (q.kind === 'mane') return mix(WARM, GOLD, 0.3 + 0.5 * q.f);
  if (q.kind === 'pearl') return WARM;
  return mix(ORANGE, GOLD, 0.4);
};
/** Modell des aufsteigenden Drachen (für den Wächter): Detailstufe und Stellen je Drohne. */
export const riseModel = (n) => eastModel(n);
/** Lage aller Drohnen des aufsteigenden Drachen zur Zeit t (ohne Ansicht), für den Wächter. */
export const risePoseAt = (n, t) => { const m = eastModel(n), pose = eastScene(m); return m.slots.map((q) => pose(q, t, [0, 0, 0])); };
function eastBuilder(n, caption) {
  const model = eastModel(n), pose = eastScene(model), col = model.slots.map(eastColour);
  const view = (t, o) => { yaw(o, 0.25 * smooth(t / 3) * Math.sin((t * TAU) / 18), 0, 0); pitch(o, 0.3); return o; };
  const at = (t) => model.slots.map((q, j) => [...view(t, pose(q, t, [0, 0, 0])), ...col[j]]);
  const fitPts = [0, 4, 8, 12, 16].flatMap((t) => at(t)).filter((_, i) => i % 3 === 0);
  return { beats: [{ pts: at(0), caption, hold: 16, fitPts, live: (b, j, t, o) => {
    const q = model.slots[j]; view(t, pose(q, t, o));
    // Licht läuft den Körper vom Kopf zum Schwanz entlang, Augen und Perle glühen
    o[3] = q.kind === 'body' || q.kind === 'spike' ? 1 + 0.35 * Math.exp(-(((((t / 4) % 1.4) - q.s - 0.1) / 0.07) ** 2)) : q.tag === 'auge' ? 1.4 : q.kind === 'pearl' ? 1.25 + 0.25 * Math.sin(t * 2.4 + q.f * TAU) : 1;
  } }] };
}

export const builders = {
  dragonRise: (n, caption) => eastBuilder(n, caption),
  dragonHead: (n) => dragonHead(n),
};
