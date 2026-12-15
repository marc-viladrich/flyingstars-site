import { t as message } from '../../../i18n/ui.mjs';
// Der Tintenfisch (große Motive, Anlass Stadtfest, 3D und 3D+ ab 400 Drohnen, CAP 680 in scenes/index.js).
// Runde 7 (13.12.2026, Marc: „viel lebendiger, gut geriggt. Gleiches Breakthrough-Paradigma wie Phönix/Rentier“): neu
// gebaut wie das Rentier (gross/rentiersprung.js). Vorher war der Mantel ein flacher Ring, die Arme flache Schleifen,
// die sich vor dem Körper verknäuelten. Jetzt:
//   1. Anatomie als modellierte 3D-Hülle: Mantel (nach hinten geneigter Sack), Kopf mit zwei Augenwülsten und Armkranz
//      als glatte Vereinigung (smooth union) von Volumen. Acht Arme als Röhren, die sich von 0,075 am Ansatz auf 0,007
//      an der Spitze verjüngen.
//   2. Drohnen auf Konturlinien: über Mantel und Kopf Längsbahnen (Strahlen von einer Mittelachse bis zur Hülle), die
//      Silhouette läuft als eine Linie über den Scheitel, die Binnenbahnen ruhiger und mit Luft um die Augen. Jedes Auge:
//      ein goldener Wulst-Ring und ein heller Lichtpunkt (einziger Punkt mit weißem Kern). Jeder Arm: zwei Kanten der
//      Röhre, die zur Spitze zu einer Linie zusammenlaufen; die Unterseite (Mundseite) blasser, ab 520 Drohnen eine Reihe
//      Saugnäpfe auf den vorderen Armen (eine Schwimmhaut zwischen den Ansätzen las sich als Knoten am Kranz, entfallen).
//   3. Rigging: jeder Arm ist eine Kette aus 30 Gelenken (Vorwärtskinematik in 3D). Die Gelenkwinkel setzen sich aus
//      Grundbiegung, Einrollen (Krümmung wächst zur Spitze), einer Welle, die vom Ansatz zur Spitze läuft (je Arm
//      phasenversetzt, in der Bildebene und in die Tiefe), und dem Rückstoß zusammen. Jede Drohne hängt mit linearen
//      Gewichten an den zwei Knochen ihrer Stelle (Linear Blend Skinning); der Mantel hängt weich am Kopf und pulsiert.
//   4. Rückstoß-Zyklus: der Mantel zieht sich zusammen (schmaler und länger), die Arme schlagen nach unten zusammen und
//      strecken sich, der Körper schießt hoch; dann fächern die Arme auf und der Mantel füllt sich wieder.
//   5. Chromatophoren: ein langsames Farbband (8 s) läuft vom Mantel über die Arme von Magenta nach Korallenrot, die
//      Helligkeit bleibt (kein Flackern). Keine Blasen mehr: kein Hintergrund-Ballast, alle Drohnen gehen in den Kraken.
// Vorbild echte Drohnenshows (SeaWorld San Diego „Ocean of Dreams“, 600 Drohnen, Oktopus; Sky Elements „Sky Wars“,
// Kraken-Arme): lesbar durch die großen Augen, die sich verjüngenden Arme mit eingerollten Spitzen und die Bewegung,
// die als Welle durch die Arme läuft; Farbe als Verlauf, nicht als Fläche.
//
//   octopus3d (3D, ab 400): schwebt im Schwimmrhythmus (7 s: Arme ziehen zusammen, Körper steigt, Arme fächern auf),
//     Wellen laufen durch die Arme, die Spitzen rollen sich nacheinander ein und aus, er schwenkt langsam.
//   octopusStory (3D+, ab 400): zusammengerollt → die Arme öffnen sich nacheinander → sie rollen sich nacheinander
//     ein → Rückstoß in zwei Stößen nach oben. In beiden Fassungen rollt sich eine blaue Tintenfahne nach unten aus.
// Steht im Stadtfest direkt hinter dem Delfin (Meer), auf der Startseite in der Himmel-Folge. Wächter:
// scripts/tintenfisch.test.mjs und src/scripts/scenes/octopus-rig.test.mjs.
import { TAU, mix, smooth, yaw, pitch, part, act } from '../../show-motion.js';

const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const DEG = Math.PI / 180;
/** Detailstufe nach Drohnen: 0 bis 519, 1 ab 520 (Saugnapfreihen auf den vorderen Armen, größere Augenringe). */
export const octoLevel = (n) => (n >= 520 ? 1 : 0);

// Palette ohne nearWhite()-Konflikt (show-scenes.js: min > 190 und Spanne < 45 würde umgefärbt)
const MANTLE_TOP = [196, 40, 150];
const MANTLE_LOW = [255, 78, 128];
const ARM_BASE = [240, 56, 138];
const ARM_TIP = [168, 76, 240];
const ORAL = [255, 138, 128];
const SUCKER = [255, 190, 160];
const FLUSH = [255, 104, 48]; // Chromatophoren: Korallenrot
const EYE_RING = [255, 170, 60];
const PUPIL = [255, 236, 186];

// ---------------------------------------------------------------------------------------------------------------------
// Vektor-Helfer
// ---------------------------------------------------------------------------------------------------------------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add3 = (a, d, s) => [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];

/** Catmull-Rom durch Stützpunkte, per Punkte je Segment. */
function spline(ctrl, per) {
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const u = k / per, u2 = u * u, u3 = u2 * u;
      out.push([0, 1, 2].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * u + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * u3)));
    }
  }
  out.push(ctrl[ctrl.length - 1].slice());
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Hülle von Mantel und Kopf (Bindepose; y oben, z zum Publikum). Der Armkranz liegt um den Ursprung.
// ---------------------------------------------------------------------------------------------------------------------
/** Ellipsoid um c mit Halbachsen r, um die x-Achse um rx gedreht (negativ: die Spitze neigt sich nach hinten). */
function ell(c, r, rx = 0) {
  const cr = Math.cos(rx), sr = Math.sin(rx), mn = Math.min(r[0], r[1], r[2]);
  const sd = (p) => {
    const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2];
    return (Math.hypot(dx / r[0], (dy * cr + dz * sr) / r[1], (-dy * sr + dz * cr) / r[2]) - 1) * mn;
  };
  return { sd, c, R: Math.max(r[0], r[1], r[2]) };
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const TILT = -0.3; // der Mantel neigt sich nach hinten, wie ein Krake schaut
const MANTLE_C = [0, 0.42, -0.06];
const MANTLE_AX = [0, Math.cos(TILT), Math.sin(TILT)];
const EYES = [1, -1].map((s) => ({ c: [s * 0.15, 0.115, 0.115], n: norm([s * 0.62, 0.16, 1]) }));
const BODY = [
  ell(MANTLE_C, [0.315, 0.35, 0.27], TILT), // Mantel
  ell([0, 0.075, 0.03], [0.235, 0.15, 0.195]), // Kopf
  ...EYES.map((e) => ell(e.c, [0.075, 0.07, 0.07])), // Augenwülste
  ell([0, -0.06, 0], [0.19, 0.07, 0.18]), // Armkranz
];
const bodyField = (p) => BODY.reduce((d, q) => (d === Infinity ? q.sd(p) : smin(d, q.sd(p), 0.07)), Infinity);

/** Abstand von o in Richtung d bis zur Hülle, −1 ohne Treffer (o liegt innen). */
function rayHit(o, d, rMax = 0.6) {
  if (bodyField(o) >= 0) return -1;
  let a = 0, b = 0.006;
  while (bodyField(add3(o, d, b)) < 0) { a = b; b += 0.006; if (b > rMax) return -1; }
  for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (bodyField(add3(o, d, m)) >= 0) b = m; else a = m; }
  return (a + b) / 2;
}

// ---------------------------------------------------------------------------------------------------------------------
// Arme (rechte Seite; die linke ist gespiegelt): Abgangswinkel in der Bildebene (0 = rechts), Neigung in die Tiefe,
// Länge, Grundkrümmung (negativ: der Arm hängt erst durch), Phase der Welle. Vorn/hinten wechseln sich ab.
// ---------------------------------------------------------------------------------------------------------------------
const ARMS_R = [
  { a: 20, dz: 0.2, L: 1.32, k0: -0.95, ph: 0.0 },
  { a: -10, dz: -0.34, L: 1.24, k0: -0.5, ph: 1.6 },
  { a: -40, dz: 0.36, L: 1.14, k0: 0.05, ph: 3.0 },
  { a: -70, dz: -0.3, L: 1.04, k0: 0.45, ph: 4.4 },
];
const ARMS = [
  ...ARMS_R.map((p, i) => ({ ...p, sg: 1, ord: 3 - i })),
  ...ARMS_R.map((p, i) => ({ ...p, sg: -1, dz: -p.dz * 0.9, ph: p.ph + 0.9, ord: 4 + i })),
].map((arm) => {
  const a = arm.a * DEG, d0 = norm([Math.cos(a), Math.sin(a), arm.dz]);
  const n0 = norm(sub([-Math.sin(a), Math.cos(a), 0], d0.map((v) => v * dot([-Math.sin(a), Math.cos(a), 0], d0))));
  const base = [0.115 * Math.cos(a), -0.075 + 0.055 * Math.sin(a), 0.07 * Math.sign(arm.dz)];
  // Rückstoß: die Arme legen sich nach unten zusammen (Abgangsrichtung → fast senkrecht)
  const tgt = (-90 - arm.a) * 0.76 * DEG;
  // Die langen äußeren Arme haben mehr Nachlauf. Beim Auffächern löst
  // sich die Vorderseite jedes Paars zuerst.
  const trail = 0.39 + 0.81 * (arm.L - 1);
  const delay = 0.09 * Math.abs(3.5 - arm.ord) + (arm.dz < 0 ? 0.16 : 0) + 0.05 * arm.sg;
  return { ...arm, d0, n0, b0: cross(d0, n0), base, tgt, near: arm.dz > 0, trail, delay };
});
const NJ = 30; // Gelenke je Arm
const CURL_P = 2.3, CURL_TURN = 1.8 * Math.PI;
const radius = (u) => 0.007 + 0.068 * Math.max(0, 1 - u) ** 1.1;
const ORAL_END = 0.78; // bis hier zwei Kanten, danach läuft die Röhre in einer Linie aus
const edgeFade = (u) => 1 - smooth((u - ORAL_END + 0.02) / 0.16);
const SUCKER_END = 0.5;

/** Gelenkkette eines Arms zum Zustand st: Lage und Rahmen (T, N, B) jedes Knochens. */
function armChain(arm, st, out) {
  const { L } = arm, ds = L / NJ, C = (CURL_TURN * (CURL_P + 1)) / L;
  // Ansatz und Spitze folgen derselben Bewegung zu unterschiedlichen Zeiten.
  // Nur die Differenz der Tangenten geht ins nächste Gelenk ein, damit sich
  // die Welle entlang der Kette fortsetzt, ohne den ganzen Arm zu drehen.
  let previousTurn = 0, previousDepth = 0;
  // Abgangsrichtung um die Normale der Armebene gedreht (head)
  const ch = Math.cos(st.head), sh = Math.sin(st.head);
  let T = [arm.d0[0] * ch + arm.n0[0] * sh, arm.d0[1] * ch + arm.n0[1] * sh, arm.d0[2] * ch + arm.n0[2] * sh];
  let N = [arm.n0[0] * ch - arm.d0[0] * sh, arm.n0[1] * ch - arm.d0[1] * sh, arm.n0[2] * ch - arm.d0[2] * sh];
  let B = arm.b0.slice();
  let P = arm.base.slice();
  for (let i = 0; i <= NJ; i++) {
    const u = Math.min(1, (i + 0.5) / NJ);
    const phase = st.ph - 7.6 * u;
    const turn = st.drag * smooth(u) + st.wave * u * (
      Math.sin(phase) + 0.36 * Math.sin(st.swell - 4.2 * u));
    const depth = st.wave * u * 0.59 * Math.cos(phase + 0.5 * arm.ph);
    const kap = arm.k0 * st.bend * (1 - u) ** 1.2 + st.curl * C * u ** CURL_P;
    const th = kap * ds + turn - previousTurn, be = depth - previousDepth;
    previousTurn = turn;
    previousDepth = depth;
    const c1 = Math.cos(th), s1 = Math.sin(th);
    const T1 = [T[0] * c1 + N[0] * s1, T[1] * c1 + N[1] * s1, T[2] * c1 + N[2] * s1];
    N = [N[0] * c1 - T[0] * s1, N[1] * c1 - T[1] * s1, N[2] * c1 - T[2] * s1];
    const c2 = Math.cos(be), s2 = Math.sin(be);
    T = [T1[0] * c2 + B[0] * s2, T1[1] * c2 + B[1] * s2, T1[2] * c2 + B[2] * s2];
    B = [B[0] * c2 - T1[0] * s2, B[1] * c2 - T1[1] * s2, B[2] * c2 - T1[2] * s2];
    const o = i * 12;
    out[o] = P[0]; out[o + 1] = P[1]; out[o + 2] = P[2];
    out[o + 3] = T[0]; out[o + 4] = T[1]; out[o + 5] = T[2];
    out[o + 6] = N[0]; out[o + 7] = N[1]; out[o + 8] = N[2];
    out[o + 9] = B[0]; out[o + 10] = B[1]; out[o + 11] = B[2];
    P = add3(P, T, ds);
  }
  return out;
}
const chainBuf = () => new Float64Array((NJ + 1) * 12);

/** Drohne auf dem Arm: Stelle s, Versatz in der Armebene (cn · r, + = Mundseite) und zum Publikum (cb · r). Linear
 * Blend Skinning an den zwei Knochen der Stelle (Gewichte 1 − w und w), rechte Seite vor der Spiegelung. */
function onArm(arm, ch, s, cn, cb, o) {
  const f = Math.max(0, Math.min(NJ - 1e-6, (s / arm.L) * NJ)), i = Math.floor(f), w = f - i, ds = arm.L / NJ, r = radius(s / arm.L);
  let x = 0, y = 0, z = 0;
  for (const [k, wt, along] of [[i, 1 - w, w * ds], [i + 1, w, -(1 - w) * ds]]) {
    const q = k * 12;
    x += wt * (ch[q] + ch[q + 3] * along + (ch[q + 6] * cn + ch[q + 9] * cb) * r);
    y += wt * (ch[q + 1] + ch[q + 4] * along + (ch[q + 7] * cn + ch[q + 10] * cb) * r);
    z += wt * (ch[q + 2] + ch[q + 5] * along + (ch[q + 8] * cn + ch[q + 11] * cb) * r);
  }
  o[0] = arm.sg * x; o[1] = y; o[2] = z;
  return o;
}

/** Ruhepose zum Binden und Zuschneiden. */
const REST = { curl: 0.5, bend: 1, head: 0, wave: 0, ph: 0, swell: 0, drag: 0 };

// ---------------------------------------------------------------------------------------------------------------------
// Konturbahnen über Mantel und Kopf (einmal gebaut)
// ---------------------------------------------------------------------------------------------------------------------
let SHAPE = null;
function shape() {
  if (SHAPE) return SHAPE;
  // Arme in Ruhepose: Mittellinien als Kapseln, damit die Körperbahnen dort aussetzen, wo ein Arm vor dem Körper liegt
  const restArms = ARMS.map((arm) => { const ch = armChain(arm, REST, chainBuf()); return Array.from({ length: 41 }, (_, k) => { const s = (k / 40) * arm.L; return [...onArm(arm, ch, s, 0, 0, [0, 0, 0]), radius(s / arm.L)]; }); });
  const inArm = (p, m = 0.012) => restArms.some((line, k) => ARMS[k].near && line.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < q[3] + m));
  const eyeDist = (p) => Math.min(...EYES.map((e) => len(sub(p, e.c))));

  // Mittelachse vom Armkranz durch Kopf und Mantel bis unter den Scheitel
  const ctrl = [[0, -0.12, 0], [0, 0.0, 0.02], [0, 0.14, 0.02], [0, 0.3, -0.02], [0, 0.46, -0.08], [0, 0.6, -0.125], [0, 0.66, -0.145]];
  const axis = spline(ctrl, 10).map((p, i, all) => { const T = norm(sub(all[Math.min(all.length - 1, i + 1)], all[Math.max(0, i - 1)])); return { p, T, F: norm(cross([1, 0, 0], T)) }; });
  const dir = (st, th, bend = 0) => { const c = Math.cos(th), s = Math.sin(th), cb = Math.cos(bend), sb = Math.sin(bend); return norm([c * cb + st.T[0] * sb, st.F[1] * s * cb + st.T[1] * sb, st.F[2] * s * cb + st.T[2] * sb]); };
  const hit = (st, th, bend) => { const d = dir(st, th, bend), h = rayHit(st.p, d); return h < 0 ? null : add3(st.p, d, h); };

  const curves = [];
  const push = (pts, tag, o = {}) => { if (pts.length < 3) return; let L = 0; for (let i = 1; i < pts.length; i++) L += len(sub(pts[i], pts[i - 1])); if (L > 0.05) curves.push({ pts, L, tag, ...o }); };
  /** Folge von Punkten in Teilstücke trennen, wo keep() nein sagt. */
  const split = (pts, keep) => { const segs = [[]]; for (const p of pts) { if (p && keep(p)) segs[segs.length - 1].push(p); else if (segs[segs.length - 1].length) segs.push([]); } return segs.filter((s) => s.length > 2); };

  // Silhouette: rechts hinauf, über den Scheitel, links hinunter (eine Linie)
  const top = axis[axis.length - 1];
  const right = axis.map((st) => hit(st, 0)), left = axis.map((st) => hit(st, Math.PI));
  const capR = Array.from({ length: 12 }, (_, k) => hit(top, 0, ((k + 1) / 12) * (Math.PI / 2)));
  const capL = Array.from({ length: 11 }, (_, k) => hit(top, Math.PI, ((11 - k) / 12) * (Math.PI / 2)));
  const rim = [...right, ...capR, ...capL, ...left.reverse()];
  for (const s of split(rim, (p) => p[1] > -0.1 && !inArm(p))) push(s, 'rim', { light: 1 });
  // Binnenbahnen: gleichmäßig im Bild verteilt (x-Anteil), ruhiger, mit Luft um die Augen; enden unter dem Scheitel
  for (const xf of [0, 0.5, -0.5]) {
    const th = Math.acos(xf), pts = axis.map((st) => hit(st, th));
    for (const s of split(pts, (p) => p[1] > -0.02 && p[1] < 0.62 && eyeDist(p) > 0.105 && !inArm(p))) push(s, 'inner', { light: 0.48 });
  }
  // Augen: Wulst-Ring um jeden Augapfel, Lichtpunkt in der Mitte
  const eyes = [], rings = [];
  for (const e of EYES) {
    const u = norm(cross(e.n, [0, 1, 0])), v = cross(u, e.n);
    eyes.push(add3(e.c, e.n, rayHit(e.c, e.n) + 0.006));
    rings.push((m) => Array.from({ length: m }, (_, k) => { const a = (k / m) * TAU + 0.3, d = norm(add3(add3(e.n.map((x) => x * Math.cos(0.92)), u, Math.cos(a) * Math.sin(0.92)), v, Math.sin(a) * Math.sin(0.92))); return add3(e.c, d, rayHit(e.c, d) + 0.004); }));
  }
  SHAPE = { curves, eyes, rings };
  return SHAPE;
}

/** Verteilt genau m Drohnen auf Linien mit Länge L und Gewicht mult (gemeinsamer Abstand, Rest nach größtem Bruchteil). */
function allot(lines, m) {
  const want = (rho) => lines.map((c) => c.L * rho * (c.mult ?? 1));
  const count = (w) => w.reduce((s, v) => s + Math.max(c2(v), 0), 0), c2 = (v) => Math.max(2, Math.round(v));
  let lo = 0, hi = 4000;
  for (let it = 0; it < 50; it++) { const mid = (lo + hi) / 2; if (count(want(mid)) > m) hi = mid; else lo = mid; }
  const w = want(lo), k = w.map(c2);
  let diff = m - k.reduce((s, v) => s + v, 0);
  const order = w.map((v, i) => [v - Math.round(v), i]).sort((a, b) => b[0] - a[0]);
  for (let q = 0; diff !== 0 && q < order.length * 4; q++) {
    const i = order[q % order.length][1];
    if (diff > 0) { k[i]++; diff--; } else if (k[i] > 2) { k[i]--; diff++; }
  }
  return k;
}
/** m Punkte in gleichem Bogenabstand auf einer Polylinie. */
function resample(P, m) {
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + len(sub(P[i], P[i - 1])));
  const L = cum[cum.length - 1], out = [];
  let j = 1;
  for (let k = 0; k < m; k++) {
    const d = ((k + 0.5) / m) * L;
    while (j < P.length - 1 && cum[j] < d) j++;
    const u = (d - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1);
    out.push([lerp(P[j - 1][0], P[j][0], u), lerp(P[j - 1][1], P[j][1], u), lerp(P[j - 1][2], P[j][2], u)]);
  }
  return out;
}

// Wo die Röhre aus dem Armkranz tritt (Bindepose): erst ab hier tragen die Kanten Drohnen
const armStart = (() => { let memo = null; return () => memo ??= ARMS.map((arm) => { const ch = armChain(arm, REST, chainBuf()); let s = 0; while (s < 0.4 && [1, -1].some((cn) => bodyField(onArm(arm, ch, s, cn, 0, [0, 0, 0])) < 0.004)) s += 0.005; return s; }); })();

/** Das Modell: Drohnen der Arme und des Körpers, je mit Bindung, Farbe, Licht und Farbspiel-Stelle. */
export function octoModel(n) {
  const lv = octoLevel(n), S = shape(), s0 = armStart();
  const lines = [];
  ARMS.forEach((arm, k) => {
    const near = arm.near;
    lines.push({ kind: 'arm', k, cn: -1, cb: 0, from: s0[k], to: arm.L, L: arm.L - s0[k], mult: 1, light: near ? 1 : 0.45, edge: 'aboral' });
    lines.push({ kind: 'arm', k, cn: 1, cb: 0, from: s0[k], to: arm.L * ORAL_END, L: arm.L * ORAL_END - s0[k], mult: 1, light: near ? 1 : 0.42, edge: 'oral' });
    if (lv >= 1 && near) lines.push({ kind: 'arm', k, cn: 0.42, cb: 0.88, from: s0[k] + 0.04, to: arm.L * SUCKER_END, L: arm.L * SUCKER_END - s0[k] - 0.04, mult: 0.62, light: 0.4, edge: 'sucker' });
  });
  // drei Binnenbahnen in jeder Stufe (fünf lasen sich bei 680 Drohnen als Raster statt als Linien)
  const body = S.curves.map((c) => ({ kind: 'body', ...c, mult: c.tag === 'inner' ? 0.72 : 1 }));
  const ringN = lv >= 1 ? 9 : 8;
  // Die Tinte bekommt eine eigene Bahn, keine zusätzlichen Drohnen.
  // An der kleinsten Stufe reichen 28 Punkte für den ganzen Strahl.
  const inkN = Math.round(n * 0.07);
  const counts = allot([...lines, ...body], n - 2 * ringN - S.eyes.length - inkN);

  const arms = [], bodyD = [];
  const all = [...lines, ...body];
  all.forEach((c, ci) => {
    const m = counts[ci];
    if (c.kind === 'arm') {
      const arm = ARMS[c.k];
      for (let q = 0; q < m; q++) {
        const s = lerp(c.from, c.to, ((q + 0.5) / m) * (c.edge === 'aboral' ? 0.985 : 1)), u = s / arm.L;
        const cn = c.edge === 'aboral' ? -edgeFade(u) : c.cn;
        const col = c.edge === 'sucker' ? SUCKER : c.edge === 'oral' ? mix(ORAL, ARM_TIP, 0.55 * u) : mix(ARM_BASE, ARM_TIP, 0.85 * u);
        arms.push({ kind: 'arm', k: c.k, s, cn, cb: c.cb, side: c.edge === 'aboral' ? -1 : 1, edge: c.edge, light: c.light, col, g: 0.75 + u * 1.1 });
      }
    } else {
      for (const p of resample(c.pts, m)) {
        const yM = smooth((p[1] - 0.1) / 0.3);
        bodyD.push({ kind: 'body', p, wM: yM, tag: c.tag, line: ci, light: c.light, col: mix(MANTLE_LOW, MANTLE_TOP, smooth((p[1] - 0.05) / 0.6)), g: Math.max(0, (0.72 - p[1]) / 0.8) });
      }
    }
  });
  for (const mk of S.rings) for (const p of mk(ringN)) bodyD.push({ kind: 'body', p, wM: 0, tag: 'auge', light: 0.9, col: EYE_RING, g: -1 });
  for (const p of S.eyes) bodyD.push({ kind: 'body', p: p.slice(), wM: 0, tag: 'pupille', light: 1.32, col: PUPIL, g: -1 });
  // Chromatophoren: zweite Farbe je Drohne (Augen ausgenommen)
  for (const d of [...arms, ...bodyD]) d.col2 = d.g < 0 ? d.col : mix(d.col, FLUSH, d.edge === 'sucker' ? 0.25 : 0.62);
  // In der Tiefe vor den Armen: der Strahl löst sich am Trichter, wird
  // breiter und rollt sich an der äußeren Kante ein. Gleicher Bogenabstand
  // bis in den Wirbel, mit zusätzlicher Fahne ab der zweiten Detailstufe.
  const ink = [];
  const trail = (ctrl, n, branch) => resample(spline(ctrl, 10), n).forEach((p,i) => {
    const u = (i + 0.5) / n;
    ink.push({ kind: 'ink', p, u: branch ? 0.28 + u * 0.56 : u, branch, col: mix([68, 173, 255], [111, 58, 240], u) });
  });
  const split = lv ? Math.round(inkN * 0.32) : 0;
  trail([[-0.03,0,0.28],[-0.12,-0.36,0.48],[-0.27,-0.66,0.68],
    [-0.58,-0.93,0.84],[-0.81,-1.23,0.92],[-0.72,-1.47,1.02],
    [-0.48,-1.51,1.08],[-0.41,-1.33,1.14],[-0.54,-1.28,1.21]], inkN - split, 0);
  if (split) trail([[-0.146,-0.56,0.66],[-0.26,-0.8,0.78],[-0.51,-1.04,0.92],
    [-0.55,-1.19,1.02],[-0.35,-1.23,1.11],[-0.18,-1.15,1.14]], split, 1);
  return { lv, inkN, drones: [...arms, ...bodyD, ...ink], slots: arms, A: arms.length, Bd: bodyD.length, body: { tags: bodyD.map((d) => d.tag), pts: bodyD.map((d) => d.p) } };
}

// ---------------------------------------------------------------------------------------------------------------------
// Szene: Zustand über die Zeit (je Arm curl, bend, head, wave, ph; Körper dx, dy, Mantelpuls, Schwenk)
// ---------------------------------------------------------------------------------------------------------------------
function scene(model, state) {
  const chains = ARMS.map(chainBuf);
  let at = NaN, st = null;
  const ready = (T) => { if (T === at) return; at = T; st = state(T); ARMS.forEach((arm, k) => armChain(arm, st.arms[k], chains[k])); };
  const pose = (j, T, o) => {
    ready(T);
    const d = model.drones[j];
    if (d.kind === 'arm') onArm(ARMS[d.k], chains[d.k], d.s, d.cn, d.cb, o);
    else if (d.kind === 'ink') {
      // Die Welle wandert nach unten. Je älter die Tinte, desto weniger
      // folgt sie dem Körper beim nächsten Schub.
      const u = d.u;
      const wave = T * TAU / 3.5 - u * 7;
      o[0] = d.p[0] + 0.083 * u * Math.sin(wave);
      o[1] = d.p[1] + 0.048 * u * Math.cos(wave) - u * st.dy * 0.85;
      o[2] = d.p[2];
    } else {
      const p = d.p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      if (d.wM > 0) {
        // Mantelpuls: am Mantelmittelpunkt quer schmaler, längs länger (zieht er sich zusammen, streckt er sich)
        const k = st.squeeze, rel = sub(p, MANTLE_C), ax = dot(rel, MANTLE_AX), lon = ax * (1 + 0.55 * (1 - k)), rad = sub(rel, MANTLE_AX.map((v) => v * ax));
        for (let c = 0; c < 3; c++) o[c] = lerp(p[c], MANTLE_C[c] + MANTLE_AX[c] * lon + rad[c] * k, d.wM);
      }
    }
    // die ganze Figur: Lage und Schwenk
    o[0] += st.dx; o[1] += st.dy;
    yaw(o, st.yaw, st.dx, 0); pitch(o, 0.06);
    // Die Nahaufnahme folgt dem ganzen Tier einschließlich der Tinte. Alle
    // drei Achsen teilen denselben Maßstab, damit die Armform erhalten bleibt.
    if (st.close) {
      o[0] *= st.close; o[1] = o[1] * st.close + st.follow; o[2] *= st.close;
    }
    return o;
  };
  return { pose, state: (T) => { ready(T); return st; } };
}

/** Licht und Farbspiel: Helligkeit fest je Rolle (Silhouette klar, Binnenbahnen ruhiger, nur die Augen funkeln), die
 * Farbe wandert langsam als Band vom Mantel über die Arme (Chromatophoren, 8 s, ohne Helligkeitswechsel). */
function lightOf(model, j, T, o, story = false) {
  const d = model.drones[j];
  if (d.kind === 'ink') {
    // Erst leuchtet der Ansatz, dann löst sich die Fahne vom Kraken.
    const u = d.u;
    const age = story ? T - (T < JET.st2[0] + 1.05 ? JET.st1[0] + 1.25 : JET.st2[0] + 1.05) : (T + 0.13) % SWIM;
    const arrival = age - 1.65 * u;
    o[3] = (d.branch ? 0.48 : 0.87) * smooth(arrival / 0.4) * (1 - smooth((arrival - 0.88) / 1.05));
    return o;
  }
  o[3] = d.light;
  if (d.g >= 0) {
    const w = (0.5 + 0.5 * Math.sin((T * TAU) / 8 - 2.4 * d.g)) ** 2;
    o[4] = Math.round(lerp(d.col[0], d.col2[0], w)); o[5] = Math.round(lerp(d.col[1], d.col2[1], w)); o[6] = Math.round(lerp(d.col[2], d.col2[2], w));
  }
  return o;
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Schwimmrhythmus (7 s), Wellen, die Spitzen rollen sich nacheinander ein und aus, langsamer Schwenk
// ---------------------------------------------------------------------------------------------------------------------
const SWIM = 7;
/** Zusammenziehen 0 → 1 in 30 % des Zyklus, Auffächern 1 → 0 im Rest (rein periodisch). */
const swimPulse = (T) => { const q = (((T + 1.2) / SWIM) % 1 + 1) % 1; return q < 0.3 ? smooth(q / 0.3) : 1 - smooth((q - 0.3) / 0.7); };
// Große, langsame Biegung und kleinere wandernde Gegenwelle. Die
// Längen der Kettenglieder ändern sich dabei nie. Alle Frequenzen der
// Armbewegung schließen nach 14 s nahtlos an den Anfang an.
function ripple(arm, T, head, delayed, curl, bend, wave) {
  const phase = arm.ph + (arm.sg < 0 ? 1.13 : 0);
  const ph = T * TAU / 3.5 + phase;
  const swell = T * TAU / 7 + 1.4 * phase;
  return {
    curl: curl + wave * (0.25 * Math.sin(swell) + 0.075 * Math.cos(ph - 1.6)),
    head: head + wave * 0.17 * Math.sin(swell + 0.3),
    drag: delayed - head, wave, ph, swell, bend,
  };
}
const state3d = (T) => {
  const c = swimPulse(T), drift = swimPulse(T - 0.87);
  return {
    arms: ARMS.map(arm => {
      const t = T - arm.delay;
      const head = time => arm.tgt * 0.42 * swimPulse(time);
      const curl = 0.52 + 0.22 * Math.sin((t * TAU) / SWIM + arm.ord * 0.78) - 0.29 * swimPulse(t - arm.trail);
      return ripple(arm, T, head(t), head(t - arm.trail), curl, 1 - 0.35 * drift, 0.56 - 0.23 * c);
    }),
    dx: 0.075 * Math.sin(T * TAU / 14), dy: 0.56 * drift - 0.28, squeeze: 1.03 - 0.15 * c, yaw: 0.32 * Math.sin((T * TAU) / 14),
  };
};

// ---------------------------------------------------------------------------------------------------------------------
// 3D+: eingerollt → öffnen → einrollen → Rückstoß
// ---------------------------------------------------------------------------------------------------------------------
const ACT = [0, 2.5, 8, 13.5, 22.5];
const HIDE = { curl: 1.35, bend: 0.25, dy: -0.34, squeeze: 0.94 };
const OPEN0 = 2.6, OPEN_DUR = 2.28, OPEN_STEP = 0.42;
const CURL0 = 8.3, CURL_DUR = 2.25, CURL_STEP = 0.33;
// Rückstoß wie beim echten Kraken: Stoß (der Mantel presst das Wasser aus, die Arme ziehen sich nach unten zusammen und
// strecken sich, der Körper schießt hoch), dann fächern die Arme auf und der Mantel füllt sich; zweimal. Erst Stoß, dann
// Auffächern: umgekehrt wäre das Auffächern ein Ausholen vor dem Stoß (Finten-Wächter)
// Der Körper schießt hoch, wenn die Arme zusammen sind, und gleitet, während sie auffächern (lag: Verzug des Schubs nach
// Beginn des Stoßes); stiege er schon während des Schlags, wäre der Weg der Arme im Stoß viel kürzer als beim Auffächern,
// und der Finten-Wächter läse das als Ausholen
const JET = { st1: [13.8, 2.4], fan1: [16.3, 1.8], st2: [18.2, 2.1], fan2: [20.4, 2.08], rise: [0.42, 0.39], lag: [2.1, 2.12], spread: 0.3 };
const bump = (x, w) => (x <= 0 || x >= w ? 0 : Math.sin((Math.PI * x) / w) ** 2);
const prog = ([t0, d], T) => ease((T - t0) / d);
// Der Ansatz nimmt den Wasserstoß kurz vor dem Mantelschub auf. Der
// mittlere Abschnitt folgt, die Spitze löst sich zuletzt.
function stroke(time, initial, narrow, wide, finish = wide) {
  let x = lerp(initial, narrow, prog(JET.st1, time + 0.29));
  x = lerp(x, wide, prog(JET.fan1, time + 0.43));
  x = lerp(x, narrow, prog(JET.st2, time + 0.5));
  return lerp(x, finish, prog(JET.fan2, time + 0.43));
}
function stateStory(T) {
  const f1 = prog(JET.fan1, T), f2 = prog(JET.fan2, T);
  const wake = 0.13 + 0.185 * (1 - smooth((T - 1.3) / 1.3)) + 0.045 * bump(T - 11.15, 2.85);
  const arms = ARMS.map(arm => {
    const t0 = OPEN0 + arm.ord * OPEN_STEP, t1 = CURL0 + arm.ord * CURL_STEP;
    const open = time => ease((time - t0) / OPEN_DUR);
    const o = open(T), c = ease((T - t1) / CURL_DUR);
    const t = T - arm.delay;
    const head = time => stroke(time, arm.tgt * 0.22 * (1 - open(time + arm.delay)), arm.tgt, lerp(arm.tgt, JET.spread, 0.85));
    let coil = lerp(HIDE.curl, 0.42 + 0.10 * Math.cos(arm.ph + arm.sg), o);
    if (arm.ord === 1) coil -= 0.59 * bump(T - 0.2, 2.3);
    const curl = stroke(t - 0.6 * arm.trail, lerp(coil, 1.08, c), 0.02, 0.41, 0.42);
    const bend = stroke(t - 0.24, lerp(HIDE.bend, 1, o), 0.15, 0.7);
    // Auch beim Einrollen läuft die Welle weiter. Jeder Arm verstärkt sie
    // rund um seine eigene Öffnung, beim Zusammenziehen bleibt sie kleiner.
    const unfurl = 0.14 * bump(T - t0 + 0.35, OPEN_DUR + 0.7);
    const recoil = 0.055 * bump(T - t1 + 0.35, CURL_DUR + 0.7);
    const wave = stroke(t, wake + unfurl + recoil, 0.21, 0.54);
    return ripple(arm, T, head(t), head(t - arm.trail), curl, bend, wave);
  });
  const rise = ease((T - OPEN0) / 3.2);
  let sq = lerp(HIDE.squeeze, 1, rise);
  sq = lerp(sq, 0.84, prog(JET.st1, T + 0.32)); sq = lerp(sq, 1.06, f1); sq = lerp(sq, 0.84, prog(JET.st2, T + 0.32)); sq = lerp(sq, 1.04, f2);
  const lift = JET.rise[0] * ease((T - JET.st1[0] - JET.lag[0]) / 2.0) + JET.rise[1] * ease((T - JET.st2[0] - JET.lag[1]) / 2.0);
  // Die leichte Strömung trägt Kopf und Armkranz auch zwischen den Schüben.
  const drift = T * TAU / 9;
  // Zuerst braucht nur der eingerollte Krake Platz. Den ersten Anstieg
  // beim Öffnen abfangen, dann vor dem ersten Wasserstoß sanft zurückgehen.
  // Die gleiche Szenenuhr läuft ohne Kameraschnitt über alle vier Akte.
  const near = 1 - ease((T - (JET.st1[0] - 1.65)) / 3.75);
  const close = 1 + near * 0.5;
  const follow = near * lerp(0.56, 0.02, rise);
  return { arms, close, follow, dx: 0.065 * Math.sin(drift), dy: lerp(HIDE.dy, 0, rise) + lift + 0.055 * Math.cos(drift), squeeze: sq, yaw: 0.2 * Math.sin((T * TAU) / 17) * rise };
}

function build(n, state) {
  const model = octoModel(n), sc = scene(model, state);
  const at = (T) => model.drones.map((d, j) => [...sc.pose(j, T, [0, 0, 0]), ...d.col]);
  return { model, sc, at };
}
const groupsOf = (model, pts) => [
  part('arme', pts.slice(0, model.A), { rigid: true }),
  part('koerper', pts.slice(model.A, -model.inkN), { rigid: true }),
  part('tinte', pts.slice(-model.inkN), { rigid: true }),
];
// Nur die Silhouette von Kopf und Armen bestimmt die Kamera. Die Tinte
// strömt frei über den unteren Bildrand, auch im Startseiten-Reel.
function framing(b, times) {
  const fitCount = b.model.A + b.model.Bd;
  const fitPts = [];
  for (const t of times) for (let j = 0; j < fitCount; j += 3) {
    fitPts.push(b.sc.pose(j, t, [0, 0, 0]));
  }
  return { fitCount, fitPts, zoom: 1.08 };
}

export const builders = {
  octopus3d: (n, caption) => {
    const b = build(n, state3d), hold = 14;
    return { beats: [{ ...act(groupsOf(b.model, b.at(0)), { caption, hold, shimmer: false, live: (p, j, t, o) => { b.sc.pose(j, t, o); lightOf(b.model, j, t, o); } }), ...framing(b, [0, 1, 2, 3, 4, 5, 6, 7, 8.5, 10, 11.5, 13, 14]) }] };
  },
  octopusStory: (n) => {
    const b = build(n, stateStory);
    const camera = framing(b, [0, 2, 3.5, 5, 6.5, 8, 9, 10, 11, 12, 13.5,
      14.5, 15.4, 16.3, 17.2, 18.1, 18.8, 19.6, 20.4, 21.4, 22.5]);
    const caps = ['tintenfisch.inTheReef', 'tintenfisch.armsOpen', 'tintenfisch.armsCurl', 'tintenfisch.jet'];
    return { beats: caps.map((key, a) => ({ ...act(groupsOf(b.model, b.at(ACT[a])), { caption: message(key), clock: 'authored', seamless: a > 0, hold: ACT[a + 1] - ACT[a], shimmer: false, live: (p, j, t, o) => {
      const T = Math.min(ACT[a + 1], ACT[a] + Math.max(0, t)); b.sc.pose(j, T, o); lightOf(b.model, j, T, o, true);
      // eingerollt: die Augen leuchten zuerst, die Arme kommen nach (es regt sich etwas)
      if (a === 0 && j < b.model.A) o[3] *= 0.75 + 0.25 * smooth((T - 0.8) / 1.5);
    } }), ...camera, ...(a === 3 ? { frame: 'aufstieg' } : {}) })) };
  },
};
