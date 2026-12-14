import { t as message } from '../../i18n/ui.mjs';
// festival motifs (Reise, Papierflieger, Drache) of the eleventh version (see src/content/show-configurator.js for the build names).
// Reise: a compass rose whose needle settles on north; in the story (round 7) a map of Europe lies tilted, pins light
// up, route arcs join them, a modelled paper plane flies pin to pin and lands (see „Reise · Geschichte“). Papierflieger
// (Runde 8): eigenes Bild ohne Karte und Pins — der Flieger zieht groß eine räumliche liegende Acht mit Leuchtspur durch
// den Himmel und landet. Drache: an own, friendly dragon drawn as a
// line (head, a body of two strands, wings, a spade tail); in the story it rises from sparks along a path, circles
// once and breathes a firework. Everything that moves is a smooth path; fire and sparkle are light.
import { TAU, WARM, GOLD, PINK, CYAN, ORANGE, RED, GREEN, mix, paint, frac, smooth, hash, yaw, roll, pitch, breathe, glint, sparkle, chase, trace, burstLight, lightRank, share, part, act } from "../show-motion.js";
import { sampleOutline } from "../show-geometry.js";
import { sample3d } from "../show-shapes.js";

export const builders = {};

// ---------- shared helpers ----------
const line = (...pts) => ({ pts, closed: false });
const poly = (...pts) => ({ pts, closed: true });
const arcPts = (cx, cy, r, a0, a1, k = 24) => Array.from({ length: k + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / k; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const lengthOf = (paths) => paths.reduce((s, { pts, closed = true }) => { let L = 0; for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0)); } return s + L; }, 0);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Corners of a box, so a beat whose live motion travels keeps the whole journey in view (fitPts). */
const box = (x0, x1, y0, y1) => [[x0, y0, 0], [x1, y0, 0], [x0, y1, 0], [x1, y1, 0]];

/**
 * A smooth path through 3D control points (Catmull-Rom), measured by arc length: at(σ) is the point σ along it, tan(σ)
 * the unit direction; beyond either end it continues straight. knot(i) is the length up to control point i.
 */
function pathOf(ctrl, per = 64) {
  const pts = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const u = k / per, u2 = u * u, u3 = u2 * u;
      pts.push([0, 1, 2].map((q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * u + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * u2 + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * u3)));
    }
  }
  pts.push(ctrl[ctrl.length - 1].slice());
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(...sub(pts[i], pts[i - 1])));
  const length = cum[cum.length - 1], end = (i) => unit(sub(pts[i + 1], pts[i]));
  const t0 = end(0), t1 = end(pts.length - 2);
  const at = (s) => {
    if (s <= 0) return [pts[0][0] + t0[0] * s, pts[0][1] + t0[1] * s, pts[0][2] + t0[2] * s];
    if (s >= length) { const d = s - length, p = pts[pts.length - 1]; return [p[0] + t1[0] * d, p[1] + t1[1] * d, p[2] + t1[2] * d]; }
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const u = (s - cum[lo]) / (cum[hi] - cum[lo] || 1), a = pts[lo], b = pts[hi];
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  };
  const tan = (s, e = 0.14) => unit(sub(at(s + e), at(s - e))); // a wide window smooths the bends between control points, so rigid pieces turn without a jolt
  // the side of a flying body that faces the sky (square to the path; on a climb it leans back), taken from the
  // heading over a body length, so wings turn gradually rather than at a bend
  const ups = cum.map((c) => { const T = tan(c, 0.3); return unit([-T[1] * T[0], 1 - T[1] * T[1], -T[1] * T[2]]); });
  const up = (s) => {
    const c = Math.max(0, Math.min(length, s)); let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= c) lo = m; else hi = m; }
    const u = (c - cum[lo]) / (cum[hi] - cum[lo] || 1), a = ups[lo], b = ups[hi], T = tan(s), v = [0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * u), d = v[0] * T[0] + v[1] * T[1] + v[2] * T[2];
    return unit([v[0] - d * T[0], v[1] - d * T[1], v[2] - d * T[2]]);
  };
  return { length, at, tan, up, knot: (i) => cum[Math.min(cum.length - 1, i * per)] };
}

// ---------- Reise · Kompass ----------
/**
 * The needle finding north. Vierzehnte Fassung (Marc: die Reise hatte eine Finte): Die Nadel schwang über Norden
 * hinaus, zurück und wieder hinaus (gedämpftes Pendeln) und drehte sich am Ende der Periode wieder weg. Jetzt dreht sie
 * aus ihrer Anfangslage in einer Richtung auf Norden und steht dort, mit einem kaum sichtbaren Zittern (±0,015 rad).
 * swing und decay sind ohne Wirkung und bleiben nur für die Aufrufe stehen.
 */
function needleAngle(t, { start = 0.2, amp = 0.6, settle = 2.8 } = {}) {
  const u = Math.max(0, t - start);
  return amp * (1 - smooth(u / settle)) + 0.015 * smooth((u - settle) / 1.5) * Math.sin((u * TAU) / 3.1);
}
/** The needle as a slim rhombus: north half and south half (for their colours). */
const needleHalves = (len = 0.6, w = 0.075) => [line([-w, 0], [0, len], [w, 0]), line([w, 0], [0, -len], [-w, 0])];

/** SPARK compass: a ring with four spikes reaching outward (north the longest) and the needle. kind: 0 ring,
 * 1 spike, 2 north spike, 3 needle north, 4 needle south. */
function compassFlat(n) {
  const R = 0.78, spike = (d, tip) => line([Math.cos(d - 0.22) * R, Math.sin(d - 0.22) * R], [Math.cos(d) * tip, Math.sin(d) * tip], [Math.cos(d + 0.22) * R, Math.sin(d + 0.22) * R]);
  const groups = [[{ pts: arcPts(0, 0, R, 0, TAU, 72).slice(0, 72), closed: true }], [spike(0, 1.08), spike(Math.PI, 1.08), spike(-Math.PI / 2, 1.08)], [spike(Math.PI / 2, 1.32)], [needleHalves()[0]], [needleHalves()[1]]];
  const counts = share(n, groups.map(lengthOf)), pts = [], kind = [];
  groups.forEach((g, k) => sampleOutline(g, counts[k]).forEach(([x, y]) => { pts.push([x, y, 0]); kind.push(k); }));
  return { pts, kind };
}

/**
 * A pocket compass as a body: the case as two rings (front and back) joined by short struts, a bow on top, four
 * markers pointing inward from the rim (north larger), small ticks between them, and the needle a little in front.
 * Returns groups so that the story can fly them as its own parts: { case, rose, needle } with the needle split into
 * north and south half (needleNorth = how many of the needle's points are the north half).
 */
function compassBody(nCase, nRose, nNeedle, R = 0.85, depth = 0.18) {
  const ring = (z) => ({ pts: arcPts(0, 0, R, 0, TAU, 72).slice(0, 72).map(([x, y]) => [x, y, z]), closed: true });
  const struts = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU + TAU / 16; return line([Math.cos(a) * R, Math.sin(a) * R, depth / 2], [Math.cos(a) * R, Math.sin(a) * R, -depth / 2]); });
  const bow = { pts: arcPts(0, R + 0.13, 0.1, -Math.PI / 2 - 0.9, 1.5 * Math.PI + 0.9, 20).map(([x, y]) => [x, y, 0]) };
  const casePts = sample3d([ring(depth / 2), ring(-depth / 2), ...struts, bow], nCase);
  const marker = (d, tip, w) => line([Math.cos(d - w) * R * 0.97, Math.sin(d - w) * R * 0.97, 0], [Math.cos(d) * tip, Math.sin(d) * tip, 0], [Math.cos(d + w) * R * 0.97, Math.sin(d + w) * R * 0.97, 0]);
  const ticks = [1, 3, 5, 7].map((i) => { const a = (i / 8) * TAU; return line([Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95, 0], [Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78, 0]); });
  const [north, rest] = share(nRose, [1.3, 3.6]);
  const rose = [...sample3d([marker(Math.PI / 2, R * 0.58, 0.2)], north), ...sample3d([marker(0, R * 0.66, 0.14), marker(Math.PI, R * 0.66, 0.14), marker(-Math.PI / 2, R * 0.66, 0.14), ...ticks], rest)];
  const [nN, nS] = share(nNeedle, [1, 1]), [hn, hs] = needleHalves(R * 0.7, 0.08);
  const needle = [...sampleOutline([hn], nN).map(([x, y]) => [x, y, 0.07]), ...sampleOutline([hs], nS).map(([x, y]) => [x, y, 0.07])];
  return { casePts, rose, roseNorth: north, needle, needleNorth: nN };
}
const compassColours = ({ casePts, rose, roseNorth, needle, needleNorth }) => [
  ...paint(casePts, GOLD), ...paint(rose, (p, i) => (i < roseNorth ? GOLD : WARM)), ...paint(needle, (p, i) => (i < needleNorth ? CYAN : WARM)),
];

builders.compass2d = (n, caption) => {
  const { pts, kind } = compassFlat(n);
  const colour = [WARM, WARM, GOLD, CYAN, WARM];
  return { beats: [{ pts: pts.map((p, j) => [...p, ...colour[kind[j]]]), caption, live: (b, j, t, o) => {
    const k = kind[j];
    if (k >= 3) { roll(o, needleAngle(t), 0, 0); o[3] = k === 3 ? 1 + 0.35 * Math.max(0, b[1] / 0.6) : 0.95; }
    else if (k === 2) o[3] = 1.05 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.2)) * Math.max(0, (b[1] - 0.7) / 0.6); // light at the north tip
    else o[3] = glint(Math.atan2(b[1], b[0]), t, 5, 0.3, -Math.PI, Math.PI);
  } }] };
};

builders.compass3d = (n, caption) => {
  const [c, r] = share(n, [4.6, 3.4]), nNeedle = Math.max(26, Math.round(n * 0.13)), body = compassBody(c, r - nNeedle, nNeedle);
  const pts = compassColours(body), nc = body.casePts.length, needleFrom = nc + body.rose.length;
  // the compass lies tilted and turned away, then turns into the frontal view while the needle finds north
  return { beats: [{ pts, caption, live: (b, j, t, o) => {
    if (j >= needleFrom) { roll(o, needleAngle(t, { start: 1.2, amp: 0.55, swing: 1.9 }), 0, 0); o[3] = j - needleFrom < body.needleNorth ? 1.25 : 0.95; }
    else if (j >= nc && j < nc + body.roseNorth) o[3] = 1.1 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2));
    else if (j < nc) o[3] = glint(Math.atan2(b[1], b[0]), t, 4.5, 0.35, -Math.PI, Math.PI);
    const u = smooth(Math.max(0, t) / 3.2);
    yaw(o, 0.8 * (1 - u) + 0.18 * Math.sin((t * TAU) / 9) * smooth((t - 2.6) / 2));
    pitch(o, -0.95 * (1 - u));
  } }] };
};

// ---------- Reise · Geschichte ----------
/*
 * Runde 7 (13.12.2026, Marc: „sieht fake und low quality aus … Die gekippte Landkarte ist besser; am besten, wenn der
 * Papierflieger tatsächlich die Pins auf der Karte abfliegt“). Neu aufgebaut auf der gekippten Faltkarte, nach dem
 * Phönix-Paradigma (wenige ruhige Linien mit Luft, ein plastischer Körper, Licht statt Füllung):
 * - Die Bühne ist eine Faltkarte: ein Leporello aus vier Feldern (jeder zweite Falz steht auf), Rand und Falze als
 *   Linien, die Felder leicht gewölbt, das Papier leicht gewellt; das Blatt liegt um 53° zum Publikum gekippt (wie die Faltkarte der Fassung davor). Keine
 *   Geografie: eine Küstenlinie aus 200 Drohnen las sich auf dem Kontaktbogen als Gekritzel (erste Fassung bea7a4ed).
 * - Pins stehen senkrecht auf dem Blatt, abwechselnd hinten und vorn, und leuchten nacheinander auf.
 * - Die Route sind Flugbögen über dem Blatt von Pin zu Pin, monoton in x gebaut (PCHIP), so fliegt nichts zurück und
 *   nichts schießt über.
 * - Der Papierflieger ist ein Körper (Spitze, zwei Flügel mit V-Stellung, Kiel darunter) aus Kantenlinien; er sitzt auf
 *   der Bahn, die Nase in Flugrichtung, legt sich in Kurven in die Kurve und wiegt sich in den Geraden leicht um Längs-
 *   und Querachse (so zeigt er Kiel und Flügel, statt als Dreieck zu lesen). Hinter ihm zeichnet die Route als
 *   Leuchtspur nach, jeder Pin blitzt beim Überflug, das Papier unter ihm leuchtet mit.
 * Akte: Karte entsteht → Orte leuchten nacheinander auf → Route → Flug von Pin zu Pin mit Landung (travelStory, ab 300).
 * Runde 8 (14.12.2026, Marc: „Bei der Karte mit Pins ist es beim zweiten Motiv random, dass der Papierflieger wieder die
 * Strecke abfliegt. Ist eigentlich voll redundant.“): Die Ehrenrunde über der Karte entfällt auch in der kompletten
 * travelStory. Das Motiv „Papierflieger“ (planeStory, ab 400) steht darunter als eigenes Bild im freien Himmel.
 */
const MAP_G = 0.92, MG_S = Math.sin(MAP_G), MG_C = Math.cos(MAP_G); // Neigung des Blattes gegen die Waagrechte
/** Blattkoordinaten (u nach rechts, v nach hinten) und Höhe h über der Grundebene → Bühne. */
const onSheet = (u, v, h = 0) => [u, v * MG_S + h * MG_C, -v * MG_C + h * MG_S];
const sheetVec = (a) => onSheet(a[0], a[1], a[2] ?? 0);
/** Das Blatt: halbe Breite und Tiefe, vier Felder, jeder zweite Falz steht FOLD_A hoch. */
const SHEET_U = 1.6, SHEET_V = 1.25, PANELS = 4, PANEL_W = (2 * SHEET_U) / PANELS, FOLD_A = 0.2;
const FOLDS = Array.from({ length: PANELS + 1 }, (_, k) => -SHEET_U + k * PANEL_W);
/** Höhe des Papiers bei (u, v): Leporello-Zickzack, jedes Feld leicht nach oben gewölbt, dazu eine ruhige Welle. */
const sheetH = (u, v) => {
  const x = Math.max(0, Math.min(PANELS - 1e-9, (u + SHEET_U) / PANEL_W)), k = Math.floor(x), f = x - k;
  return FOLD_A * (k % 2 ? 1 - f : f) + 0.03 * Math.sin(Math.PI * f) + 0.018 * Math.sin(2.1 * v + 0.7 * u + 0.4);
};
const onPaper = (u, v, lift = 0) => onSheet(u, v, sheetH(u, v) + lift);
/** Die Orte der Reise, von links nach rechts (die Flugbahn läuft in x nur vorwärts), abwechselnd hinten und vorn, je
 * in der Mitte eines Feldes (nie auf einem Falz). */
const SITES = [[-1.02, -0.58], [-0.38, -0.02], [0.4, -0.72], [1.0, -0.1]];
const PIN_H = 0.3, PIN_TOP = PIN_H + 0.07, PLANE_S = 0.38;

/**
 * Formerhaltende kubische Bahn (PCHIP, Fritsch–Carlson) durch Kontrollpunkte [u, v, h], nach Bogenlänge vermessen: Sie
 * schwingt nie über einen Kontrollpunkt hinaus, steht an jedem Hoch- und Tiefpunkt waagrecht (über den Pins, auf den
 * Gipfeln der Bögen) und läuft in u streng vorwärts, wenn die Punkte es tun.
 */
function monoPath(ctrl, per = 40) {
  const n = ctrl.length, tau = [0];
  for (let i = 1; i < n; i++) tau.push(tau[i - 1] + Math.max(1e-6, Math.hypot(...sub(ctrl[i], ctrl[i - 1]))));
  const slopes = [0, 1, 2].map((q) => {
    const d = Array.from({ length: n - 1 }, (_, i) => (ctrl[i + 1][q] - ctrl[i][q]) / (tau[i + 1] - tau[i]));
    return Array.from({ length: n }, (_, i) => {
      if (i === 0) return d[0];
      if (i === n - 1) return d[n - 2];
      if (d[i - 1] * d[i] <= 0) return 0;
      const h0 = tau[i] - tau[i - 1], h1 = tau[i + 1] - tau[i], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
      return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    });
  });
  const pts = [], knots = [0];
  for (let i = 0; i < n - 1; i++) {
    const h = tau[i + 1] - tau[i];
    for (let k = 0; k < per; k++) {
      const u = k / per, h00 = 2 * u ** 3 - 3 * u * u + 1, h10 = u ** 3 - 2 * u * u + u, h01 = -2 * u ** 3 + 3 * u * u, h11 = u ** 3 - u * u;
      pts.push([0, 1, 2].map((q) => h00 * ctrl[i][q] + h10 * h * slopes[q][i] + h01 * ctrl[i + 1][q] + h11 * h * slopes[q][i + 1]));
    }
  }
  pts.push(ctrl[n - 1].slice());
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(...sub(pts[i], pts[i - 1])));
  const at = (s) => {
    const c = Math.max(0, Math.min(cum[cum.length - 1], s));
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= c) lo = m; else hi = m; }
    const u = (c - cum[lo]) / (cum[hi] - cum[lo] || 1), a = pts[lo], b = pts[hi];
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  };
  return { length: cum[cum.length - 1], at, knot: (i) => cum[Math.min(cum.length - 1, i * per)] };
}

/** Flugrichtung, Querneigung und Lage des Fliegers bei σ auf einer Bahn in Blattkoordinaten. Die Querneigung folgt der
 * Krümmung der Bahn über dem Blatt (Kurve nach links: linker Flügel tiefer), höchstens ±0,6 rad. Zwischen from und to
 * (Start und Landung) wiegt er sich dazu ruhig um Längs- und Querachse, in den Geraden am meisten, in Kurven und am
 * Boden gar nicht. */
function planeFrame(path, s, from = 0, to = 0, bank = 0.13) {
  const e = 0.035, d = (s0) => { const a = path.at(s0 - e), b = path.at(s0 + e); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; };
  const T0 = unit(d(s)), head = (s0) => { const q = d(s0); return Math.atan2(q[1], q[0]); };
  // Krümmung über ±0,16 gemittelt: die Querneigung baut sich vor der Kurve auf und nach ihr ab, statt zu schnappen
  const cl = (x) => Math.max(e, Math.min(path.length - e, x));
  let turn = head(cl(s + 0.16)) - head(cl(s - 0.16)); turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const bankPhi = Math.max(-0.6, Math.min(0.6, (-bank * turn) / 0.32));
  const env = to > from ? smooth((s - from) / 0.5) * smooth((to - s) / 0.5) * (1 - Math.abs(bankPhi) / 0.6) : 0;
  const phi = bankPhi + env * 0.2 * Math.sin((TAU * s) / 1.3), th = env * 0.09 * Math.sin((TAU * s) / 1.9 + 1.1);
  const Lh = unit([-T0[1], T0[0], 0]), U0 = cross(T0, Lh), c = Math.cos(phi), sn = Math.sin(phi);
  const L = [0, 1, 2].map((i) => Lh[i] * c + U0[i] * sn), U1 = [0, 1, 2].map((i) => U0[i] * c - Lh[i] * sn);
  const cp = Math.cos(th), sp = Math.sin(th); // Nicken: Nase hebt und senkt sich um die Querachse
  return { P: path.at(s), T: [0, 1, 2].map((i) => T0[i] * cp + U1[i] * sp), L, U: [0, 1, 2].map((i) => U1[i] * cp - T0[i] * sp) };
}
const placePlane = (q, f, out) => { const w = [0, 1, 2].map((i) => f.P[i] + (f.T[i] * q[0] + f.L[i] * q[1] + f.U[i] * q[2]) * PLANE_S); const p = sheetVec(w); out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; return out; };

/**
 * Der Papierflieger als Körper (a nach vorn, b nach links, c nach oben; Länge 1): Nase, zwei Flügel mit leichter
 * V-Stellung, darunter der Kiel (gefaltete Mitte). Kanten: Vorderkanten (hell), Hinterkante, Kiel, Mittelfalz, bei mehr
 * Drohnen die beiden Flügelfalze. kind: 0 Vorderkante, 1 Hinterkante, 2 Kiel, 3 Falz, 4 Nase (Lichtpunkt vorn).
 */
function paperPlane(n) {
  const N = [0.5, 0, 0], WL = [-0.5, 0.43, 0.12], WR = [-0.5, -0.43, 0.12], C = [-0.5, 0, 0], K = [-0.44, 0, -0.21];
  const groups = [
    { kind: 0, lines: [line(N, WL), line(N, WR)], w: 1.25 },
    { kind: 1, lines: [line(WL, [-0.43, 0.13, 0.02], C, [-0.43, -0.13, 0.02], WR)], w: 1 },
    { kind: 2, lines: [line(N, K, C)], w: 1 },
    { kind: 3, lines: n >= 44 ? [line(N, C), line([0.44, 0.012, 0.004], [-0.43, 0.13, 0.02]), line([0.44, -0.012, 0.004], [-0.43, -0.13, 0.02])] : [line(N, C)], w: 0.55 },
  ];
  const counts = share(n - 1, groups.map((g) => lengthOf(g.lines) * g.w)), pts = [N.slice()], kind = [4];
  groups.forEach((g, k) => sample3d(g.lines, counts[k]).forEach((p) => { pts.push(p); kind.push(g.kind); }));
  return { pts, kind };
}

/** Ein Pin wie auf einer Karte: runder Kopf auf einem kurzen Stiel, lotrecht auf dem Papier (zum Publikum gewandt, so
 * bleibt der Kopf rund, auch wenn das Blatt steil liegt). */
const pinShape = (k, [u, v]) => { const r = 0.078, cy = PIN_H - r, [, fy, fz] = onPaper(u, v); return sampleOutline([{ pts: arcPts(0, cy, r, -Math.PI / 2, 1.5 * Math.PI, 16).slice(0, 16), closed: true }, line([0, 0.012], [0, cy - r - 0.03])], k).map(([x, y]) => [u + x, fy + y, fz]); };
/** Der Punkt PIN_TOP senkrecht über dem Fuß eines Pins, in Blattkoordinaten [u, v, h] (dort überfliegt ihn der Flieger). */
const pinTop = ([u, v]) => [u, v + PIN_TOP * MG_S, sheetH(u, v) + PIN_TOP * MG_C];

/** Rand und Falze der Karte als Linien auf dem Papier (kind 0 Rand, 1 Falz). Der Rand ist ein Zug (vorn von links nach
 * rechts, hinten zurück), so zeichnet er sich in einem Strich. */
function mapSheet(n) {
  const along = (u0, u1, v, k) => Array.from({ length: k + 1 }, (_, i) => { const u = u0 + ((u1 - u0) * i) / k; return onPaper(u, v); });
  const across = (u, v0, v1, k) => Array.from({ length: k + 1 }, (_, i) => onPaper(u, v0 + ((v1 - v0) * i) / k));
  const per = PANELS * 10, side = 16;
  const rim = poly(...along(-SHEET_U, SHEET_U, -SHEET_V, per), ...across(SHEET_U, -SHEET_V, SHEET_V, side).slice(1), ...along(SHEET_U, -SHEET_U, SHEET_V, per).slice(1), ...across(-SHEET_U, SHEET_V, -SHEET_V, side).slice(1, -1));
  const folds = FOLDS.slice(1, -1).map((u) => line(...across(u, -SHEET_V, SHEET_V, side)));
  const [nRim, nFold] = share(n, [lengthOf([rim]), 0.7 * lengthOf(folds)]);
  const pts = [...sample3d([rim], nRim), ...sample3d(folds, nFold)];
  return { pts, kind: pts.map((_, i) => (i < nRim ? 0 : 1)), nRim };
}

/** Alles, was die Reise braucht, je Drohnenzahl einmal gebaut. */
const travelModels = new Map();
function travelModel(n) {
  if (travelModels.has(n)) return travelModels.get(n);
  const nPlane = Math.round(n * 0.11), per = Math.round(n * 0.03), nPins = per * SITES.length, nRoute = Math.round(n * 0.13);
  const sheet = mapSheet(n - nPlane - nPins - nRoute);
  const pins = SITES.flatMap((site) => pinShape(per, site));
  const ground = (u, v, lift = 0.05) => [u, v, sheetH(u, v) + lift];
  // Flugbahn: Parkplatz vorn links → über jeden Pin → Bogen zum nächsten → Landung rechts, ruhig nach vorn ausrollend
  const ctrl = [ground(-1.12, -1.0), ground(-1.1, -0.88)];
  SITES.forEach(([u, v], k) => {
    const tp = pinTop([u, v]), top = tp[2];
    ctrl.push(tp);
    // Bogenhöhe nach Länge des Sprungs; Richtung Publikum (nach vorn) flacher, sonst stiege der Flieger auf dem Bild erst
    // kurz an und fiele dann lang (eine Finte, scripts/show-finte.test.mjs)
    if (k < SITES.length - 1) { const [u2, v2] = SITES[k + 1], len = Math.hypot(u2 - u, v2 - v), hump = Math.min(0.1 + 0.18 * len, v2 < v ? 0.45 * (v - v2) : Infinity); const tp2 = pinTop([u2, v2]); ctrl.push([(tp[0] + tp2[0]) / 2, (tp[1] + tp2[1]) / 2, Math.max(top, tp2[2]) + hump]); }
  });
  // Landung: nach dem letzten Ort in weitem Bogen rechtsherum nach vorn (eine Haarnadel über dem Pin wäre zu scharf)
  { const [u, v, h] = ctrl[ctrl.length - 1]; ctrl.push([u + 0.11, v - 0.05, h - 0.02], [u + 0.16, v - 0.3, h - 0.14], ground(1.13, -0.4, 0.1), ground(1.14, -0.66), ground(1.145, -0.78)); }
  const path = monoPath(ctrl), S0 = path.knot(1), S1 = path.knot(ctrl.length - 2), pinS = SITES.map((_, k) => path.knot(2 + 2 * k));
  // Tempo über der Bahn: über jedem Ort (wo die Bahn am engsten dreht und vom Sinken ins Steigen wechselt) fliegt er
  // langsamer, dazwischen zieht er an. flyAt(u) gibt σ zum Anteil u der Flugzeit (Tabelle über ∫ dσ / Tempo).
  const pace = (s0) => 1 - 0.62 * Math.max(...pinS.map((ps) => Math.exp(-(((s0 - ps) / 0.3) ** 2))));
  const tab = [[0, S0]];
  for (let s0 = S0, T = 0; s0 < S1; s0 += 0.004) { T += 0.004 / pace(s0 + 0.002); tab.push([T, Math.min(S1, s0 + 0.004)]); }
  const flyAt = (u) => { const T = Math.max(0, Math.min(1, u)) * tab[tab.length - 1][0]; let lo = 0, hi = tab.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tab[m][0] <= T) lo = m; else hi = m; } const a = tab[lo], b = tab[hi]; return a[1] + ((b[1] - a[1]) * (T - a[0])) / (b[0] - a[0] || 1); };
  const route = Array.from({ length: nRoute }, (_, i) => pinS[0] + ((i + 0.5) / nRoute) * (pinS[pinS.length - 1] - pinS[0]));
  const routePts = route.map((s) => { const p = path.at(s); return onSheet(p[0], p[1], p[2] - 0.02); });
  const plane = paperPlane(nPlane), restAt = (pth, s) => plane.pts.map((q) => placePlane(q, planeFrame(pth, s), [0, 0, 0]));
  // was im Bild bleiben muss: das Blatt, die Pins und die Bahn des Fliegers mit seiner Spannweite
  const around = (q) => { const out = []; for (let s = q.from; s <= q.to; s += 0.05) { const p = q.path.at(s); out.push(onSheet(p[0] - 0.16, p[1], p[2] + 0.1), onSheet(p[0] + 0.16, p[1], p[2] - 0.08)); } return out; };
  const fitPts = [...sheet.pts, ...pins, ...around({ path, from: S0, to: S1 })];
  const M = { n, sheet, pins, per, path, S0, S1, pinS, route, routePts, plane, parked: restAt(path, S0), fitPts, nPlane, flyAt };
  travelModels.set(n, M);
  return M;
}

const PAPER = mix(GOLD, WARM, 0.5); // helles Papier, die Route cyan, die Pins pink
builders.travelStory = (n) => {
  const M = travelModel(n), nS = M.sheet.pts.length, P0 = nS, R0 = P0 + M.pins.length, F0 = R0 + M.routePts.length;
  const parts = (planePts) => [part("land", paint(M.sheet.pts, PAPER)), part("pins", paint(M.pins, PINK)), part("route", paint(M.routePts, CYAN)), part("plane", paint(planePts, WARM), { rigid: true })];
  const pinOf = (j) => Math.floor((j - P0) / M.per);
  const paperLight = (j) => (M.sheet.kind[j] ? 0.62 : 1); // Falze leiser als der Rand
  // Zeichenreihenfolge: erst der Rand in einem Zug, dann alle Falze zugleich von der Mitte nach vorn und hinten (so
  // wandert das Licht nicht seitlich zurück, eine Finte für den Schwerpunkt)
  const drawU = M.sheet.pts.map((p, i) => (i < M.sheet.nRim ? (0.75 * i) / M.sheet.nRim : 0.75 + (0.22 * Math.abs(p[1] * MG_S - p[2] * MG_C)) / SHEET_V));
  const planeLight = (k) => [1.15, 0.85, 0.95, 0.6, 1.45][M.plane.kind[k]];
  /** Papier unter dem Flieger: ein weicher Lichtfleck, der mit ihm über die Karte zieht. */
  const paperGlow = (j, f) => { const p = M.sheet.pts[j], u = p[0], v = p[1] * MG_S - p[2] * MG_C; return paperLight(j) * (1 + 0.45 * Math.exp(-((u - f.P[0]) ** 2 + (v - f.P[1]) ** 2) / 0.05)); };
  const FLY = 13.5;
  const flying = (path, where, from, to, lights) => { let at = NaN, f = null, s = 0; return (b, j, t, o) => {
    if (t !== at) { at = t; s = where(t); f = planeFrame(path, s, from, to); }
    if (j >= F0) { placePlane(M.plane.pts[j - F0], f, o); o[3] = planeLight(j - F0); return; }
    lights(j, t, o, f, s);
  }; };
  return { beats: [
    // 1. Die Karte zeichnet sich mit Licht: erst der Rand in einem Zug, dann die Falze
    { ...act(parts(M.parked), { caption: message('festival.aMapTakesShape'), hold: 3.4, live: (b, j, t, o) => {
      const prog = t / 2.8;
      if (j < nS) { const d = prog - drawU[j]; o[3] = paperLight(j) * (0.1 + 0.9 * smooth(d / 0.03)) + 0.5 * Math.exp(-((d / 0.025) ** 2)); }
      else if (j < R0) o[3] = 0.08;
      else if (j < F0) o[3] = 0.04;
      else o[3] = 0.25 * smooth((t - 2) / 1.2);
    } }), fitPts: M.fitPts },
    // 2. Die Orte leuchten nacheinander auf, jeder mit einem kurzen Aufblitzen
    { ...act(parts(M.parked), { caption: message('festival.placesLightUpOneByOne'), hold: 3.2, live: (b, j, t, o) => {
      if (j < nS) o[3] = paperLight(j);
      else if (j < R0) { const tk = 0.35 + 0.65 * pinOf(j); o[3] = t < tk ? 0.08 + 0.92 * smooth((t - tk + 0.2) / 0.2) : 1 + 0.8 * Math.exp(-(t - tk) / 0.4); }
      else if (j < F0) o[3] = 0.04;
      else o[3] = 0.25 + 0.45 * smooth((t - 2.4) / 0.8);
    } }), fitPts: M.fitPts },
    // 3. Die Route zieht sich als Bögen von Ort zu Ort
    { ...act(parts(M.parked), { caption: message('festival.aRouteConnectsThePlaces'), hold: 3.2, live: (b, j, t, o) => {
      if (j < nS) o[3] = paperLight(j); else if (j < R0) o[3] = 1;
      else if (j < F0) { const u = (j - R0 + 0.5) / M.routePts.length, d = t / 2.6 - u; o[3] = 0.04 + 0.96 * smooth(d / 0.04) + 0.5 * Math.exp(-((d / 0.03) ** 2)); }
      else o[3] = 0.7;
    } }), fitPts: M.fitPts },
    // 4. Der Papierflieger startet, fliegt über jeden Pin, legt sich in die Kurven und landet rechts; die Route leuchtet
    //    hinter ihm als Spur nach, jeder Pin blitzt beim Überflug
    { ...act(parts(M.parked), { caption: message('festival.aPaperPlaneFollowsTheRoute'), hold: FLY, live: flying(M.path, (t) => M.flyAt(t / FLY), M.S0, M.S1, (j, t, o, f, s) => {
      if (j < nS) o[3] = paperGlow(j, f);
      else if (j < R0) { const d = s - M.pinS[pinOf(j)]; o[3] = 0.85 + 0.15 * smooth(d / 0.1) + 0.9 * Math.exp(-((d / 0.12) ** 2)); }
      else { const d = s - PLANE_S * 0.45 - M.route[j - R0]; o[3] = 0.3 + 0.45 * smooth(d / 0.05) + 0.9 * smooth(d / 0.05) * Math.exp(-d / 0.4); }
    }) }), fitPts: M.fitPts },
  ] };
};

// ---------- Papierflieger · Freiflug ----------
/*
 * Runde 8 (14.12.2026, Marc: „Bei der Karte mit Pins ist es beim zweiten Motiv random, dass der Papierflieger wieder die
 * Strecke abfliegt. Ist eigentlich voll redundant.“): Eigenes Bild ohne Karte und Pins. Derselbe gefaltete Papierflieger
 * (paperPlane: Kantenlinien, V-Flügel, Kiel, heller Nasenpunkt) fliegt groß und bühnenfüllend eine räumliche liegende Acht
 * mit cyanfarbener Leuchtspur durch den Nachthimmel und gleitet rechts unten ruhig zur Landung aus.
 * Die Bahn ist durchgehend C²-glatt (Lissajous-Acht mit analytischem Übergang bei 3π/2 in den waagrechten Gleitflug),
 * sodass keine Beschleunigungsspitzen und keine Finten entstehen.
 */
const PLANE_BIG = 0.82;
const SKY_A = 1.24, SKY_B = 0.54, SKY_C = 0.5;
const SKY_TH0 = -0.21 * Math.PI, SKY_SW = 1.5 * Math.PI, SKY_TH1 = SKY_SW + Math.PI / 2 + 0.58;
/** C²-glatte 3D-Bahn der liegenden Acht mit anschließendem Gleitflug nach rechts unten. */
function skyRaw(th) {
  if (th <= SKY_SW) return [SKY_A * Math.sin(th), SKY_B * Math.sin(2 * th), SKY_C * Math.cos(th)];
  const tau = th - SKY_SW;
  return [tau <= Math.PI / 2 ? -SKY_A * Math.cos(tau) : SKY_A * (tau - Math.PI / 2), -SKY_B * 1.08 * Math.tanh((2 / 1.08) * tau), SKY_C * Math.tanh(tau)];
}
let cachedSkyPath = null;
function skyPath() {
  if (cachedSkyPath) return cachedSkyPath;
  const N = 900, ths = [], cum = [0];
  for (let i = 0; i <= N; i++) {
    const th = SKY_TH0 + ((SKY_TH1 - SKY_TH0) * i) / N;
    ths.push(th);
    if (i > 0) cum.push(cum[i - 1] + Math.hypot(...sub(skyRaw(th), skyRaw(ths[i - 1]))));
  }
  const length = cum[N];
  const thAt = (s) => {
    if (s <= 0) { const r = (ths[1] - ths[0]) / (cum[1] || 1); return ths[0] + s * r; }
    if (s >= length) { const r = (ths[N] - ths[N - 1]) / (cum[N] - cum[N - 1] || 1); return ths[N] + (s - length) * r; }
    let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const u = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return ths[lo] + (ths[hi] - ths[lo]) * u;
  };
  const at = (s) => skyRaw(thAt(s));
  const tan = (s, e = 0.04) => unit(sub(at(s + e), at(s - e)));
  return (cachedSkyPath = { length, at, tan });
}
/** 3D-Lage (T vorn, L links, U oben) des großen Papierfliegers bei Bogenlänge s. Die Querneigung baut sich weich aus der
 * seitlichen Bahnkrümmung auf; auf geraden Abschnitten wiegt er sich leicht um Längs- und Querachse, bei Start und Landung
 * steht er waagrecht. */
function skyPlaneFrame(path, s) {
  const T0 = path.tan(s), Lh = unit([T0[2], 0, -T0[0]]), U0 = cross(T0, Lh);
  const d = 0.24, dT = sub(path.tan(s + d), path.tan(s - d));
  const lat = (dT[0] * Lh[0] + dT[1] * Lh[1] + dT[2] * Lh[2]) / (2 * d);
  const endEnv = smooth(s / 0.55) * smooth((path.length - s) / 0.85);
  const bankPhi = endEnv * Math.max(-0.72, Math.min(0.72, 0.52 * lat));
  const swayEnv = endEnv * (1 - Math.abs(bankPhi) / 0.72);
  // leichte 3/4-Neigung zum Publikum (0,26 · Lh_z), damit V-Flügel und Kiel auch bei Start und Landung plastisch lesen
  const phi = 0.26 * Lh[2] + bankPhi + swayEnv * 0.14 * Math.sin((TAU * s) / 2.6);
  const pitchTh = swayEnv * 0.06 * Math.sin((TAU * s) / 3.4 + 0.9);
  const c = Math.cos(phi), sn = Math.sin(phi);
  const L = [0, 1, 2].map((i) => Lh[i] * c - U0[i] * sn), U1 = [0, 1, 2].map((i) => U0[i] * c + Lh[i] * sn);
  const cp = Math.cos(pitchTh), sp = Math.sin(pitchTh);
  return { P: path.at(s), T: [0, 1, 2].map((i) => T0[i] * cp + U1[i] * sp), L, U: [0, 1, 2].map((i) => U1[i] * cp - T0[i] * sp) };
}
const placeSkyPlane = (q, f, out) => {
  for (let i = 0; i < 3; i++) out[i] = f.P[i] + (f.T[i] * q[0] + f.L[i] * q[1] + f.U[i] * q[2]) * PLANE_BIG;
  return out;
};

const planeModels = new Map();
function planeModel(n) {
  if (planeModels.has(n)) return planeModels.get(n);
  const path = skyPath(), nPlane = Math.round(n * 0.38), nTrail = n - nPlane;
  const plane = paperPlane(nPlane);
  const trailEnd = path.length - 0.36 * PLANE_BIG;
  const trailS = Array.from({ length: nTrail }, (_, i) => ((i + 0.5) / nTrail) * trailEnd);
  const trailPts = trailS.map((s) => path.at(s));
  const startF = skyPlaneFrame(path, 0);
  const planePts0 = plane.pts.map((q) => placeSkyPlane(q, startF, [0, 0, 0]));
  const corners = [[0.5, 0, 0], [-0.5, 0.43, 0.12], [-0.5, -0.43, 0.12], [-0.44, 0, -0.21]];
  const fitPts = [...trailPts];
  for (let k = 0; k <= 80; k++) {
    const f = skyPlaneFrame(path, (path.length * k) / 80);
    for (const c of corners) fitPts.push(placeSkyPlane(c, f, [0, 0, 0]));
  }
  const M = { n, path, plane, planePts0, trailS, trailPts, fitPts };
  planeModels.set(n, M);
  return M;
}

builders.planeStory = (n, caption = message('showScenes.paperPlaneTakesALapOfHonour')) => {
  const M = planeModel(n), T0 = M.plane.pts.length, HOLD = 13;
  const planeCol = (p, i) => (M.plane.kind[i] === 2 || M.plane.kind[i] === 3 ? PAPER : WARM);
  const planeLight = (k) => [1.22, 0.95, 1.08, 0.68, 1.5][M.plane.kind[k]];
  let at = NaN, f = null, s = 0;
  // writes: ['trail'] (wie Schlittenspur / Baumstern): die Leuchtspur zeichnet sich stehend erst hinter dem Heck in den
  // Himmel; der fliegende Papierflieger selbst bleibt vollständig unter Finten- und Physikprüfung
  return { beats: [{
    ...act([part("plane", paint(M.planePts0, planeCol), { rigid: true }), part("trail", paint(M.trailPts, CYAN))], {
      caption, hold: HOLD, shimmer: false, writes: ["trail"],
      live: (b, j, t, o) => {
        if (t !== at) { at = t; s = M.path.length * Math.max(0, Math.min(1, t / HOLD)); f = skyPlaneFrame(M.path, s); }
        if (j < T0) { placeSkyPlane(M.plane.pts[j], f, o); o[3] = planeLight(j); return; }
        const d = s - PLANE_BIG * 0.44 - M.trailS[j - T0];
        o[3] = smooth((d + 0.06) / 0.14) * (0.44 + 0.95 * Math.exp(-Math.max(0, d) / 1.35));
      },
    }),
    fitPts: M.fitPts,
  }] };
};

// ---------- Drache ----------
/**
 * The dragon in its own coordinates. The body lies along a spine: (s, off) with s from the neck (0) to the tail tip
 * (len) and off across it (positive = back). Head and wings are rigid pieces in the local frame (a forward, b towards
 * the back) of the neck and the shoulder. Every drone keeps its model coordinates, so a pose is any spine: a still
 * S-curve for SPARK and HORIZON, a moving path in the story.
 */
const HEAD = [
  poly([0, 0.075], [0.07, 0.13], [0.18, 0.125], [0.3, 0.085], [0.38, 0.05], [0.38, 0.0], [0.23, -0.005], [0.34, -0.045], [0.31, -0.085], [0.15, -0.085], [0, -0.075]),
  line([0.07, 0.13], [0.0, 0.2], [-0.09, 0.24]), line([0.14, 0.13], [0.11, 0.21], [0.04, 0.27]),
];
const WING = (fingers) => {
  const scallop = (a, b, c) => Array.from({ length: 7 }, (_, i) => { const u = i / 6, v = 1 - u; return [v * v * a[0] + 2 * u * v * c[0] + u * u * b[0], v * v * a[1] + 2 * u * v * c[1] + u * u * b[1]]; });
  const R = [0, 0], Wr = [0.12, 0.42], Tp = [-0.2, 0.86], F1 = [-0.44, 0.52], F2 = [-0.46, 0.2], Rr = [-0.3, 0];
  const edge = line(R, Wr, Tp, ...scallop(Tp, F1, [-0.24, 0.6]).slice(1), ...scallop(F1, F2, [-0.33, 0.36]).slice(1), ...scallop(F2, Rr, [-0.28, 0.12]).slice(1));
  return fingers ? [edge, line(Wr, F1), line(Wr, F2)] : [edge];
};
function dragonModel(n, { len = 1.7, fingers = true, spikes = 5, eye = 2, slim = false } = {}) {
  const wd = (s) => 0.022 + 0.058 * Math.pow(Math.max(0, 1 - s / len), 0.85);
  const strand = (side) => line(...Array.from({ length: 41 }, (_, i) => { const s = (i / 40) * len; return [s, side * wd(s)]; }));
  const spikeLines = Array.from({ length: spikes }, (_, i) => { const s = len * (0.14 + (0.62 * i) / Math.max(1, spikes - 1)), h = 0.085 * (1 - (0.5 * s) / len); const w = slim ? 0 : wd(s); return line([s - 0.045, w], [s + 0.01, w + h], [s + 0.05, w]); });
  const spade = poly([len - 0.01, 0], [len + 0.06, 0.07], [len + 0.17, 0], [len + 0.06, -0.07]);
  const groups = [
    // slim (SPARK): the body as one line and of the far wing only its leading edge, so 100 drones stay legible
    { kind: "body", paths: slim ? [strand(0)] : [strand(1), strand(-1)], colour: (p) => mix(RED, ORANGE, p[0] / len) },
    { kind: "body", paths: spikeLines, colour: () => GREEN, tag: "spike" },
    { kind: "body", paths: [spade], colour: () => GOLD, tag: "tail" },
    { kind: "head", paths: [HEAD[0]], colour: () => mix(RED, ORANGE, 0.35) },
    { kind: "head", paths: HEAD.slice(1), colour: () => GOLD },
    { kind: "wing1", paths: slim ? [line(...WING(false)[0].pts.slice(0, 3))] : WING(fingers), colour: (p) => mix(GOLD, ORANGE, 0.35) }, // the far wing, a little smaller
    { kind: "wing0", paths: WING(fingers), colour: () => GOLD },
  ];
  const weights = groups.map((g) => lengthOf(g.paths) * (g.kind === "wing1" ? 0.85 : 1));
  const counts = share(n - eye, weights), meta = [];
  groups.forEach((g, k) => sampleOutline(g.paths, counts[k]).forEach((p) => meta.push({ kind: g.kind, p, c: g.colour(p), tag: g.tag })));
  for (let i = 0; i < eye; i++) meta.push({ kind: "head", p: [0.2 + i * 0.012, 0.05], c: GREEN, tag: "eye" });
  return { meta, len, wd };
}

/**
 * Places the dragon along a spine. spine(s) → { p, T, N } with T forward (towards the head) and N towards the back.
 * Wings stand in the plane of T and N of the shoulder, tipped out of it by ±tilt (near wing towards the audience) and
 * turned by flap(t) about the body axis; head = rigid in the neck's frame.
 */
function dragonPose(model, spine, { shoulder = 0.55, tilt = 0.45, flap = 0, head = 1.15, headTurn = 0, wingScale = 1, wingTurn = 0, fan = 0.3, wave = null } = {}) {
  const hc = Math.cos(headTurn), hs = Math.sin(headTurn);
  const neck = spine(0), sh = spine(shoulder), B0 = cross(neck.T, neck.N), Bs = cross(sh.T, sh.N);
  return (m, out) => {
    if (m.kind === "body") {
      const f = spine(m.p[0]); let off = m.p[1], bz = 0;
      if (wave) { const [dn, db] = wave(m.p[0]); off += dn; bz = db; }
      const B = cross(f.T, f.N);
      for (let i = 0; i < 3; i++) out[i] = f.p[i] + f.N[i] * off + B[i] * bz;
    } else if (m.kind === "head") {
      const a = (m.p[0] * hc - m.p[1] * hs) * head, b = (m.p[0] * hs + m.p[1] * hc) * head;
      for (let i = 0; i < 3; i++) out[i] = neck.p[i] + neck.T[i] * a + neck.N[i] * b;
    } else {
      const far = m.kind === "wing1", k = (far ? 0.85 : 1) * wingScale, turn = wingTurn + (far ? fan : 0), c = Math.cos(turn), s = Math.sin(turn);
      const a0 = m.p[0] * k + (far ? -0.16 : 0), b0 = m.p[1] * k, a = a0 * c - b0 * s, b = a0 * s + b0 * c;
      const ang = (far ? -1 : 1) * (tilt + flap), ca = Math.cos(ang), sa = Math.sin(ang);
      for (let i = 0; i < 3; i++) out[i] = sh.p[i] + sh.T[i] * a + (sh.N[i] * ca + Bs[i] * sa) * b;
    }
    return out;
  };
}
/** A spine along a path whose head is at σ = head: N is the side of the back. In the picture plane ("plane") the back
 * is to the left of the direction of travel; in flight ("up") it faces the sky. */
const spineOn = (path, headAt, mode = "plane") => (s) => {
  const p = path.at(headAt - s), T = path.tan(headAt - s);
  const N = mode === "plane" ? unit([-T[1], T[0], 0]) : path.up(headAt - s);
  return { p, T, N };
};

// The still pose: the tail curls up at the left, the body runs low and level under the wings, the neck rises to the head.
const STILL = [[-1.25, -0.02, 0], [-1.05, -0.3, 0], [-0.7, -0.42, 0], [-0.3, -0.3, 0], [0.05, -0.28, 0], [0.3, -0.2, 0], [0.48, 0.02, 0], [0.55, 0.28, 0]];
const STILL_POSE = { shoulder: 0.75, head: 1.45, headTurn: -1.0, wingScale: 1.12 };
const STILL3D = STILL.map(([x, y], i) => [x, y, 0.28 * Math.sin(i * 1.1)]);


builders.dragon3d = (n, caption) => {
  const model = dragonModel(n, { fingers: true, spikes: 5, eye: 2 }), path = pathOf(STILL3D), L = path.length;
  const meta = model.meta.map((m) => (m.kind === "body" ? { ...m, p: [m.p[0] * (L / model.len), m.p[1]] } : m));
  const spine = spineOn(path, L), rest = dragonPose(model, spine, { ...STILL_POSE, tilt: 0.5 });
  const pts = meta.map((m) => [...rest(m, [0, 0, 0]), ...m.c]);
  // the wings beat slowly with a small stroke; a gentle wave runs down the body from the shoulders to the tail
  const WAVE = 0.045, swim = (t) => (s) => { const e = smooth((s - 0.45) / (L * 0.5)), ph = TAU * (s / 0.95 - t / 2.8); return [WAVE * Math.sin(ph) * e, 1.4 * WAVE * Math.cos(ph) * e]; };
  let at = NaN, pose = null;
  return { beats: [{ pts, caption, live: (b, j, t, o) => {
    if (t !== at) { at = t; pose = dragonPose(model, spine, { ...STILL_POSE, tilt: 0.5, flap: 0.42 * Math.sin((t * TAU) / 2.4), wave: swim(t) }); }
    const m = meta[j]; pose(m, o);
    if (m.tag === "eye") o[3] = 1.3; else if (m.kind === "body" && !m.tag) o[3] = 1 + 0.4 * Math.exp(-(((frac(t / 3.4) * 1.4 * L - m.p[0]) / 0.2) ** 2));
    yaw(o, 0.3 * Math.sin((t * TAU) / 10));
  } }] };
};

builders.dragonStory = (n) => {
  const F = 70, model = dragonModel(n - F, { fingers: true, spikes: 5, eye: 2 }), LEN = model.len, meta = model.meta, D = meta.length;
  // the flight: coiled on the ground, rising in a wide S, one circle in depth, out towards the upper right
  // one continuous spiral: coiled on the ground, then climbing round an ellipse, then level for the rest of the
  // circle, leaving it in front heading right (a falls along the way; no hairpins, no steep climbs)
  const G = -0.92, A0 = 5.3, A1 = Math.PI + 0.05, AS = A0 + Math.PI, Y1 = 0.22;
  const coil = Array.from({ length: 14 }, (_, i) => { const th = -1.08 - 13 * (1 - i / 13), r = 0.1 + 0.25 * (i / 13); return [-0.5 + Math.cos(th) * r, G, 0.655 + Math.sin(th) * r * 0.8]; });
  const ring = (a, y) => [0.05 + Math.cos(a) * 0.7, y, 0.55 * Math.sin(a) - 0.05];
  const rise = Array.from({ length: 7 }, (_, i) => { const u = (i + 1) / 7; return ring(AS - u * Math.PI, G + 0.05 + (Y1 - G - 0.05) * (0.5 * u + 0.5 * smooth(u))); });
  const loop = Array.from({ length: 7 }, (_, i) => ring(A0 - ((i + 1) / 7) * (A0 - A1), Y1 + 0.04 * Math.sin((i + 1) * 0.9)));
  const out = [[0.2, Y1 + 0.06, 0.5], [0.5, Y1 + 0.1, 0.42], [0.8, Y1 + 0.16, 0.3]];
  const ctrl = [...coil, ...rise, ...loop, ...out], path = pathOf(ctrl);
  const S1 = path.knot(coil.length - 1) + 0.1, S2 = path.knot(coil.length + rise.length - 1), S3 = path.knot(coil.length + rise.length + loop.length - 1); /* vierzehnte Fassung: die Runde endet am Ende des Kreises; der Ausflug nach rechts und die Rückkehr zur Landung links waren ein Überschwingen */
  const RISE = 5.6, CIRCLE = 6.5;
  const flight = (from, to, dur) => (t) => from + (to - from) * smooth(Math.max(0, t) / dur);
  const flapAt = (t) => 0.22 * Math.sin((t * TAU) / 2.6);
  const posed = (headAt, t, extra = {}) => dragonPose(model, spineOn(path, headAt, "up"), { tilt: 0.45, head: 1.25, flap: flapAt(t), ...extra });
  // the sparks follow the tail like a comet's tail; at the end they are the fire and the firework
  const trail = (headAt, k) => { const s = headAt - LEN - 0.12 - 0.75 * (k / F), p = path.at(s); return [p[0] + (hash(k * 3.1) - 0.5) * 0.12, p[1] + (hash(k * 5.3) - 0.5) * 0.12, p[2] + (hash(k * 7.7) - 0.5) * 0.12]; };
  const poseAt = (headAt, t) => { const f = posed(headAt, t); return [...meta.map((m) => f(m, [0, 0, 0])), ...Array.from({ length: F }, (_, k) => trail(headAt, k))]; };
  const colours = [...meta.map((m) => m.c), ...Array.from({ length: F }, (_, k) => mix(GOLD, ORANGE, hash(k * 2.3)))];
  const withColour = (pts) => pts.map((p, j) => [...p, ...colours[j]]);
  // the last picture: fire from the mouth as a cone of drones, then a firework shell where the cone ends
  // the last picture: it settles side-on in the still pose (body level, wings up, head raised) and breathes fire
  const landing = pathOf(STILL.map(([x, y, z], i) => [x * 0.8 - 0.1, y * 0.8 - 0.05, 0.12 * Math.sin(i * 1.1)])), LAND = { ...STILL_POSE, tilt: 0.45, head: 1.3 };
  const landed = (t) => dragonPose(model, spineOn(landing, landing.length), { ...LAND, flap: flapAt(t) });
  const endF = landed(0), mouth = endF({ kind: "head", p: [0.39, 0.0] }, [0, 0, 0]), snout = endF({ kind: "head", p: [0.1, 0.0] }, [0, 0, 0]);
  const fwd = unit(sub(mouth, snout)), dir = unit([fwd[0] * 0.6, fwd[1] * 0.6 + 0.75, fwd[2] * 0.3]), side = unit(cross(dir, [0, 0, 1])), up2 = cross(side, dir);
  const CONE = 28, SH = F - CONE, BURST = [0, 1, 2].map((i) => mouth[i] + dir[i] * 1.0), BR = 0.5;
  const cone = Array.from({ length: CONE }, (_, k) => { const d = 0.08 + 0.7 * ((k + 0.5) / CONE), a = k * 2.4, r = d * 0.28 * Math.sqrt(hash(k + 4)); return [0, 1, 2].map((i) => mouth[i] + dir[i] * d + (side[i] * Math.cos(a) + up2[i] * Math.sin(a)) * r); });
  const GA = Math.PI * (3 - Math.sqrt(5)), shellPts = Array.from({ length: SH }, (_, k) => { const rays = 18, ray = k % rays, y = 1 - (ray / (rays - 1)) * 2, r = Math.sqrt(1 - y * y), a = GA * ray, along = 0.45 + 0.55 * ((Math.floor(k / rays) + 1) / (Math.ceil(SH / rays))); return [BURST[0] + Math.cos(a) * r * along * BR, BURST[1] + y * along * BR, BURST[2] + Math.sin(a) * r * along * BR]; });
  const fireColour = [...cone.map((p, k) => mix(GOLD, ORANGE, k / CONE)), ...shellPts.map((p, k) => (k % 3 === 0 ? RED : k % 3 === 1 ? GOLD : ORANGE))];
  const startPose = poseAt(S1, 0), riseEnd = poseAt(S2, 0);
  // what must stay in view: the dragon all along its flight (sampled), the fire and the firework
  const view = [...cone, ...shellPts, ...meta.map((m) => endF(m, [0, 0, 0]))];
  for (let h = S1; h <= S3; h += 0.12) view.push(...poseAt(h, 0).slice(0, D).filter((_, j) => j % 4 === 0));
  const parts = (pts, fire = null) => [part("dragon", pts.slice(0, D)), part("sparks", fire ?? pts.slice(D))];
  const glow = (m, j, t) => (m.tag === "eye" ? 1.3 : m.kind === "body" && !m.tag ? 1 + 0.35 * Math.exp(-(((frac(t / 2.8) * 2.2 - m.p[0]) / 0.2) ** 2)) : 1);
  const flying = (headFn) => { let at = NaN, f = null, h = 0; return (b, j, t, o) => {
    if (t !== at) { at = t; h = headFn(t); f = posed(h, t); }
    if (j < D) { f(meta[j], o); o[3] = glow(meta[j], j, t); } else { const [x, y, z] = trail(h, j - D); o[0] = x; o[1] = y; o[2] = z; o[3] = sparkle(j, t, 0.6, 1.4) * (1 - 0.5 * ((j - D) / F)); }
  }; };
  return { beats: [
    { ...act(parts(withColour(startPose)), { caption: message('festival.aDragonRises'), hold: RISE + 0.6, cloud: true, live: flying(flight(S1, S2, RISE)) }), fitPts: view },
    { ...act(parts(withColour(riseEnd)), { caption: message('festival.itCirclesOnce'), hold: CIRCLE + 0.6, live: flying(flight(S2, S3, CIRCLE)) }), fitPts: view },
    { ...act(parts(withColour(meta.map((m) => endF(m, [0, 0, 0]))), paint([...cone, ...shellPts], (p, k) => fireColour[k])), { caption: message('festival.andBreathesFireworks'), live: (() => { let at = NaN, f = null; return (b, j, t, o) => {
      if (j < D) { if (t !== at) { at = t; f = landed(t); } f(meta[j], o); o[3] = glow(meta[j], j, t); return; }
      const k = j - D;
      if (k < CONE) o[3] = chase((k + 0.5) / CONE, t, 0.9, 0.35, 0.35, 1.5); // fire runs out of the mouth
      else { const r = Math.hypot(b[0] - BURST[0], b[1] - BURST[1], b[2] - BURST[2]) / BR, [a] = burstLight(r, t, 3.2, 0.4); o[3] = a; }
    }; })() }), fitPts: view },
  ] };
};

// ---------- Riesenrad (sechzehnte Fassung, Freischalt-Leiter: ab SPARK 150) ----------
// Ein eigenes Motiv für das Stadtfest, damit auch hier mehr Drohnen ein Motiv mehr bringen. Ein Rad mit acht Speichen und
// acht Gondeln auf einem Bock; das Rad dreht sich langsam, die Gondeln bleiben hängend (sie wandern mit ihrem
// Aufhängepunkt, drehen sich aber nicht mit). Bewegt wird nur gleichmäßig in einer Richtung, Licht kommt obendrauf.
const WC = [0, 0.18], WR = 0.78, WG = -1.0, GONDOLAS = 8, SPIN = 0.16; // Nabe, Radius, Boden, Gondeln, rad/s
const GONDOLA_COLOURS = [PINK, CYAN, GOLD, [219, 100, 232]];
const anchorAt = (k) => { const a = (k / GONDOLAS) * TAU + TAU / 16; return [WC[0] + Math.cos(a) * WR, WC[1] + Math.sin(a) * WR]; };
/** Eine Gondel unter ihrem Aufhängepunkt: Bügel und ein kleiner Korb (oben offen), in der Bildebene bei z. */
const gondolaLines = (k, z = 0) => { const [x, y] = anchorAt(k); return [line([x, y, z], [x, y - 0.06, z]), line([x - 0.075, y - 0.06, z], [x - 0.065, y - 0.18, z], [x + 0.065, y - 0.18, z], [x + 0.075, y - 0.06, z])]; };
/**
 * Das Rad als Linien. depth = halber Abstand der beiden Radkränze (0: flach, SPARK). Gibt Punkte [x, y, z] und je Punkt
 * kind (0 Kranz, 1 Speiche/Achse, 2 Gondel, 3 Bock), die Gondel (gk) und die Stelle auf dem Kranz (u, 0..1) zurück.
 */
function wheelModel(n, depth = 0) {
  const zs = depth ? [depth, -depth] : [0];
  const rim = zs.map((z) => ({ pts: Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * TAU; return [WC[0] + Math.cos(a) * WR, WC[1] + Math.sin(a) * WR, z]; }), closed: true }));
  const spokes = zs.flatMap((z) => Array.from({ length: GONDOLAS }, (_, k) => { const [x, y] = anchorAt(k), dx = x - WC[0], dy = y - WC[1]; return line([WC[0] + dx * 0.09, WC[1] + dy * 0.09, z], [x, y, z]); }));
  if (depth) spokes.push(line([WC[0], WC[1], depth], [WC[0], WC[1], -depth]));
  const legs = zs.flatMap((z) => [line([WC[0], WC[1], z], [-0.55, WG, z * 1.8]), line([WC[0], WC[1], z], [0.55, WG, z * 1.8])]);
  const ground = [line([-0.7, WG, 0], [0.7, WG, 0])];
  const [nRim, nSpoke, nGondola, nStand] = share(n, [4.9 * zs.length * 0.75, 3.4 * zs.length * 0.7, 4.4, 2.4 * zs.length * 0.7 + 1]);
  const pts = [], kind = [], gk = [], u = [];
  const add = (list, k, g = -1) => list.forEach((p) => { pts.push(p); kind.push(k); gk.push(g); u.push(k === 0 ? (Math.atan2(p[1] - WC[1], p[0] - WC[0]) / TAU + 1) % 1 : 0); });
  add(sample3d(rim, nRim), 0);
  add(sample3d(spokes, nSpoke), 1);
  share(nGondola, Array(GONDOLAS).fill(1)).forEach((c, k) => add(sample3d(gondolaLines(k), c), 2, k));
  add(sample3d([...legs, ...ground], nStand), 3);
  return { pts, kind, gk, u };
}
/** Bewegt Punkt j des Rades um den Winkel th: Kranz und Speichen drehen sich um die Nabe, eine Gondel wandert mit ihrem
 * Aufhängepunkt und bleibt hängen, der Bock steht. */
function turnWheel(model, j, th, o) {
  const k = model.kind[j];
  if (k <= 1) roll(o, th, WC[0], WC[1]);
  else if (k === 2) { const [x, y] = anchorAt(model.gk[j]), dx = x - WC[0], dy = y - WC[1], c = Math.cos(th), s = Math.sin(th); o[0] += WC[0] + dx * c - dy * s - x; o[1] += WC[1] + dx * s + dy * c - y; }
}
const wheelColour = (model) => (p, j) => (model.kind[j] === 2 ? GONDOLA_COLOURS[model.gk[j] % GONDOLA_COLOURS.length] : model.kind[j] === 0 ? GOLD : WARM);

builders.wheel2d = (n, caption) => {
  const model = wheelModel(n), pts = paint(model.pts, wheelColour(model));
  // Licht läuft um den Kranz und dreht sich mit ihm; die Gondeln leuchten ruhig
  return { beats: [{ pts, caption, live: (b, j, t, o) => {
    turnWheel(model, j, t * SPIN, o);
    if (model.kind[j] === 0) o[3] = chase(model.u[j], t, 0.09, 0.25, 0.95, 1.35); else if (model.kind[j] === 2) o[3] = 1.1;
  } }] };
};

builders.wheel3d = (n, caption) => {
  const model = wheelModel(n, 0.13), pts = paint(model.pts, wheelColour(model));
  // zwei Radkränze mit Achse, im Dreiviertelprofil; die Gondeln leuchten nacheinander heller (nur Licht)
  return { beats: [{ pts, caption, live: (b, j, t, o) => {
    turnWheel(model, j, t * SPIN, o);
    const k = model.kind[j];
    if (k === 0) o[3] = chase(model.u[j], t, 0.09, 0.25, 0.95, 1.3);
    else if (k === 2) o[3] = 1 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.6 - (model.gk[j] * TAU) / GONDOLAS));
    yaw(o, 0.55);
  } }] };
};

builders.wheelStory = (n) => {
  const L = Math.round(n * 0.2), model = wheelModel(n - L, 0.13), W = model.pts.length;
  const wheelPts = paint(model.pts, wheelColour(model));
  const rank = lightRank(model.pts); // Reihenfolge, in der Licht das Rad zeichnet
  // Lichterketten: zwei Bögen von den Seiten des Rades zu den Buden am Boden; im letzten Akt fliegen ihre Drohnen
  // (normaler Flug, keine Teil-Wolke: sie läge direkt vor der Wolke des nächsten Motivs) zu einem Stern rechts über dem Rad
  const swag = (x0, y0, x1, y1, sag) => line(...Array.from({ length: 25 }, (_, i) => { const u = i / 24; return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - sag * 4 * u * (1 - u), 0.1]; }));
  const [la, lb] = share(L, [1, 1]);
  const garland = [...sample3d([swag(-0.74, 0.05, -1.5, -0.62, 0.16)], la), ...sample3d([swag(0.74, 0.05, 1.5, -0.62, 0.16)], lb)];
  const BURST = [1.12, 1.0, 0], BR = 0.36, rays = 10;
  const star = Array.from({ length: L }, (_, k) => { const ray = k % rays, a = (ray / rays) * TAU + 0.2, r = 0.3 + 0.7 * (Math.floor(k / rays) + 0.5) / Math.ceil(L / rays); return [BURST[0] + Math.cos(a) * r * BR, BURST[1] + Math.sin(a) * r * BR, 0]; });
  const lightsColour = (p, k) => [GOLD, PINK, CYAN][k % 3];
  const parts = (lights) => [part("wheel", wheelPts.slice(0, W)), part("lights", lights)];
  const view = [...model.pts, ...garland, ...star]; // derselbe Bildausschnitt in allen Akten
  const Y = 0.55, gondolaOn = (k, t) => 0.25 + smooth((t - 0.8 - k * 0.5) / 0.45);
  const wheelLight = (j, t, fade) => (model.kind[j] === 0 ? 1 + (chase(model.u[j], t, 0.09, 0.25, 0.95, 1.3) - 1) * fade : 1);
  return { beats: [
    { ...act(parts(paint(garland, lightsColour)), { caption: message('festival.aFerrisWheelTakesShapeInTheSky'), hold: 3.2, live: (b, j, t, o) => {
      if (j < W) o[3] = model.kind[j] === 2 ? 0.25 : trace(rank[j], t, 2.6);
      else o[3] = chase((j - W) / L, t, 0.2, 0.2, 0.9, 1.3);
      yaw(o, Y);
    } }), fitPts: view },
    { ...act(parts(paint(garland, lightsColour)), { caption: message('festival.itTurnsTheGondolasLightUpOneByOne'), hold: 6.5, live: (b, j, t, o) => {
      if (j < W) { turnWheel(model, j, t * SPIN, o); o[3] = model.kind[j] === 2 ? gondolaOn(model.gk[j], t) : wheelLight(j, t, smooth(t / 1.2)); }
      else o[3] = chase((j - W) / L, t, 0.2, 0.2, 0.9, 1.3);
      yaw(o, Y);
    } }), fitPts: view },
    { ...act(parts(paint(star, lightsColour)), { caption: message('festival.andAStarBloomsAboveIt'), clock: "continue", live: (b, j, t, o) => {
      if (j < W) { turnWheel(model, j, t * SPIN, o); o[3] = model.kind[j] === 2 ? 1.25 : wheelLight(j, t, 1); yaw(o, Y); return; }
      const r = Math.hypot(b[0] - BURST[0], b[1] - BURST[1]) / BR, [a] = burstLight(r, t, 3.4, 0.3); o[3] = a;
    } }), fitPts: view },
  ] };
};
