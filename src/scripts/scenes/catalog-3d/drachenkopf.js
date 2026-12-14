import { t as message } from '../../../i18n/ui.mjs';
// Der Drachenkopf (3D+, dragonHead), Runde 7 vom 13.12.2026 neu gebaut nach dem Phönix-/Rentier-Paradigma (gross/phoenix.js,
// gross/rentiersprung.js). Marc: „Die Feueranimation ist nett, aber nur der Kopf sieht viel zu lame aus; Drone Show Gallery
// hat genug Inspiration, besonders für Köpfe.“ Die alte Fassung war eine Profillinie mit Strichhörnern: eine Zeichnung, kein
// Kopf. Was Drachenköpfe echter Shows (chinesische Neujahrsshows, Sky Elements, Dubai „Night of the Dragon“) stark macht:
// - eine plastische Form statt eines Umrisses: Linien laufen ÜBER die Wölbungen (Schnauze, Brauenwulst, Wangen, Schädel),
//   so liest man Volumen auch ohne Füllung;
// - wuchtige Brauenwülste über einem leuchtenden Auge (der einzige weiße Punkt), das dem Kopf den Blick gibt;
// - weit zurückgeschwungene, sich in der Tiefe öffnende Hörner (Doppelkontur, ab 400 ein zweites Paar, ab 600 ein Spross);
// - ein offenes Maul mit Fangzähnen oben und unten, der Kiefer bewegt sich wirklich;
// - lange Barteln, die von der Nüster nach hinten wehen, eine Flammenmähne hinter dem Kopf und ein Zackenkamm im Nacken;
// - und vor allem LESBARKEIT: Silhouette und Maul-V sind die lautesten Linien, Binnenlinien wenige und gedämpft.
//   Abnahmekritik zur ersten Fassung dieser Runde: bei 300 zerfiel der Kopf in viele gleich laute Linien, das Maul-V und
//   die Kopfsilhouette fehlten (die Lippenlinien endeten vor dem Mundwinkel), Hörner und Mähne nahmen dem Gesicht die
//   Drohnen, die Bartel kringelte sich vor dem Gesicht, die Mähne war ein Strichbündel. Seither: Ober- und Unterlippe
//   laufen in EINEN Mundwinkel, die Silhouette ist dichter besetzt (Abstandsfaktor m < 1) und heller, Binnenlinien erst ab
//   400, eine Bartel der Publikumsseite hängt unter Kinn und Kiefer nach hinten, die Mähne sind 4–5 große geschlossene
//   Flammenzungen, die als Ganzes wogen;
// - Tiefe durch Schichtung: Mähne und zweites Hornpaar hinter dem Schädel, Barteln und nahe Kopfseite davor, die abgewandte
//   Seite leiser.
//
// Aufbau (wie das Rentier):
// 1. Anatomie als glatte Vereinigung von Volumen: Schädel, Hinterhaupt, Schnauze, Nasenkuppe, Brauenwülste, Wangen, Hals
//    (oben) und Unterkiefer mit Kinn (unten, eigener Knochen).
// 2. Drohnen auf Konturlinien über dieser Hülle: Längsbahnen von der Nasenspitze über Schnauze, Brauen und Schädel bis in
//    den Hals, eigene Bahnen am Unterkiefer, Querbögen über den Nasenrücken; Silhouette (Rücken, Oberlippe/Kehle, Kinn)
//    klar, Binnenbahnen ruhiger, Lücke ums Auge. Gleichmäßiger Abstand über alles mit einer Poisson-Verteilung
//    (wo Linien zusammenlaufen, behält die frühere ihre Punkte).
// 3. Bewegung über ein Skelett Hals → Schädel → Kiefer mit weichen Gewichten (Linear Blend Skinning): der Kopf hebt sich
//    beim Luftholen und der Hals biegt sich mit, der Kiefer öffnet sich zum Feuer, Mundwinkel und Kehle gehen weich mit.
//    Bartel und Mähne wehen mit einer laufenden Welle quer zur Strähne; die Bartel geht nach außen zunehmend mit dem Kiefer.
// 4. Die Flammenmähne sind die Drohnen des Feuers (wie bisher Mähne und Barteln): beim Feuerstoß fliegen sie als Strahl
//    aus dem Maul, der sich zum Flammenkörper aufbläht (Feuer unverändert aus der vorigen Fassung, Marc gefällt es).
//    Barteln, Hörner und Kamm bleiben am Kopf, er bleibt auch im Feuerakt ein ganzer Drache.
// Vier Akte wie bisher: der Kopf zeichnet sich, er dreht sich zu euch, holt Luft (hebt sich, Maul auf), speit Feuer.
// Mehr Drohnen bringen mehr Teile (zweites Hornpaar, Wangenstacheln, Kinnbart, Hornspross, Schuppenbögen), nicht nur
// dichtere Linien. Wächter: scripts/drache.test.mjs.
import { TAU, GOLD, ORANGE, RED, WARM, mix, smooth, yaw, pitch, chase, reveal, lightRank, part, act } from '../../show-motion.js';

const lerp = (a, b, u) => a + (b - a) * u;
const clamp01 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add3 = (a, d, s) => [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];
const rot2 = (p, a, c) => { const x = p[0] - c[0], y = p[1] - c[1], co = Math.cos(a), si = Math.sin(a); return [c[0] + x * co - y * si, c[1] + x * si + y * co, p[2] ?? 0]; };

// Farben ohne nearWhite()-Konflikt (show-scenes.js: min > 190 und Spanne < 45 würde in die Paketfarbe getönt)
const C = {
  top: [255, 196, 84], side: [255, 158, 46], low: [246, 112, 34], jaw: [240, 96, 30], horn: [250, 218, 146], hornTip: [255, 236, 176],
  tooth: [255, 234, 182], eye: [255, 246, 145], eyeRing: [255, 49, 16], whisker: [255, 182, 70], crest: [255, 112, 36], crestTip: [236, 52, 40],
};

/** Catmull-Rom durch Stützpunkte (beliebige Dimension). */
function spline(ctrl, per = 8) {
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
/** Bogenlänge einer Polylinie und Punkt bei t ∈ [0, 1]. */
function arc(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(...pts[i].map((v, d) => v - pts[i - 1][d])));
  const L = cum[cum.length - 1] || 1;
  const at = (t) => {
    const s = clamp01(t) * L; let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const u = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return pts[lo].map((v, d) => v + (pts[hi][d] - v) * u);
  };
  return { at, L };
}

// =====================================================================================================================
// 1. Anatomie: Profil nach links (Schnauze bei −x), y oben, z zur Seite (+z = die Seite, die sich zum Publikum dreht)
// =====================================================================================================================
const HINGE = [0.1, -0.1]; // Kiefergelenk (im Schädelrahmen)
const ATLAS = [0.44, -0.16]; // Kopfgelenk auf dem Hals
const NECK_BASE = [0.62, -0.92];
const JAW_BIND = 0.4; // der Unterkiefer ist in der Bindepose leicht offen (so liegen Unterlippe und Zähne frei)

function ell(c, r, rl = 0) {
  const cr = Math.cos(rl), sr = Math.sin(rl), mn = Math.min(r[0], r[1], r[2]), R = Math.max(r[0], r[1], r[2]);
  const sd = (p) => { const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2]; return (Math.hypot((dx * cr + dy * sr) / r[0], (-dx * sr + dy * cr) / r[1], dz / r[2]) - 1) * mn; };
  return { sd, c, R };
}
/** Konische Kapsel von a (Radius ra) nach b (rb); zs > 1 macht den Querschnitt breiter als hoch. */
function cap(a, b, ra, rb, zs = 1) {
  const ab = sub(b, a), L2 = dot(ab, ab) || 1e-9;
  const sd = (p) => {
    const px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], t = clamp01((px * ab[0] + py * ab[1] + pz * ab[2]) / L2);
    return Math.hypot(px - ab[0] * t, py - ab[1] * t, (pz - ab[2] * t) / zs) - (ra + (rb - ra) * t);
  };
  return { sd, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], R: Math.sqrt(L2) / 2 + Math.max(ra, rb) * Math.max(1, zs) };
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const group = (prims, k) => (p) => {
  let d = Infinity;
  for (const q of prims) { const far = Math.hypot(p[0] - q.c[0], p[1] - q.c[1], p[2] - q.c[2]) - q.R; const v = far > 0.15 ? far : q.sd(p); d = d === Infinity ? v : smin(d, v, k); }
  return d;
};
const jawOpen = (p) => rot2(p, JAW_BIND, HINGE);

let ANAT = null;
function anatomy() {
  if (ANAT) return ANAT;
  const skull = group([
    ell([0.18, 0.12, 0], [0.34, 0.25, 0.23], 0.12), // Schädel
    ell([0.4, 0.06, 0], [0.18, 0.22, 0.19], -0.2), // Hinterhaupt
    cap([-0.02, 0.09, 0], [-0.84, 0.055, 0], 0.185, 0.098, 1.2), // Schnauze
    ell([-0.9, 0.08, 0], [0.115, 0.098, 0.125]), // Nasenkuppe
    ...[-1, 1].map((s) => ell([-0.16, 0.27, s * 0.14], [0.23, 0.08, 0.09], 0.24)), // Brauenwülste
    ...[-1, 1].map((s) => ell([0.12, -0.02, s * 0.15], [0.22, 0.1, 0.09], 0.28)), // Wangen
  ], 0.06);
  const neck = group([cap([0.36, -0.02, 0], [0.54, -0.52, 0], 0.25, 0.21, 0.92), cap([0.54, -0.52, 0], [0.62, -0.95, 0], 0.21, 0.23, 0.92)], 0.06);
  const upper = (p) => smin(skull(p), neck(p), 0.09);
  // Unterkiefer in der (leicht geöffneten) Bindepose
  const jawPrims = [
    cap(jawOpen([0.14, -0.12, 0]), jawOpen([-0.74, -0.1, 0]), 0.12, 0.066, 1.25), // Unterkiefer
    ell(jawOpen([0.02, -0.2, 0]), [0.2, 0.11, 0.12], 0.25), // Kieferwinkel (die Unterkante schwingt hinten nach unten)
    ell(jawOpen([-0.76, -0.13, 0]), [0.095, 0.075, 0.085]), // Kinn
  ];
  const jaw = group(jawPrims, 0.05);
  ANAT = { skull, neck, upper, jaw };
  return ANAT;
}

/** Abstand vom inneren Punkt o in Richtung d bis zur Hülle (erster Austritt), −1 ohne Treffer. */
function rayHit(field, o, d, rMax = 0.5) {
  let v = field(o);
  if (v >= 0) return -1;
  // von innen in Schritten von 90 % des Abstands zur Hülle (das Feld unterschätzt ihn höchstens), dann Bisektion
  let a = 0, b = 0;
  while (v < 0) { a = b; b += Math.max(-v * 0.9, 0.003); if (b > rMax) return -1; v = field(add3(o, d, b)); }
  for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (field(add3(o, d, m)) >= 0) b = m; else a = m; }
  return (a + b) / 2;
}
/** Punkt p auf die Hülle ziehen (Newton entlang des Gradienten), plus off nach außen. */
function onSurface(field, p, off = 0) {
  const q = p.slice(); let g = [0, 1, 0];
  for (let it = 0; it < 8; it++) {
    const f = field(q), h = 1e-4;
    g = [(field([q[0] + h, q[1], q[2]]) - f) / h, (field([q[0], q[1] + h, q[2]]) - f) / h, (field([q[0], q[1], q[2] + h]) - f) / h];
    const g2 = dot(g, g) || 1; for (let k = 0; k < 3; k++) q[k] -= (f * g[k]) / g2;
  }
  return add3(q, norm(g), off);
}
/** Achse mit Tangente T und Normale N (N = Rücken- bzw. Oberseite, die Achse läuft von der Nase nach hinten). */
function axisOf(ctrl, per) {
  const pts = spline(ctrl, per).map((p) => [p[0], p[1], 0]);
  return pts.map((p, i) => { const T = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])); return { o: p, T, N: [-T[1], T[0], 0], bend: 0 }; });
}
/** Stationen mit einer Kappe am Anfang (Nasen- bzw. Kinnspitze): die Strahlen biegen nach vorn. */
function withTip(axis, amax, steps = 9) {
  const a = axis[0], tip = [];
  for (let s = steps; s >= 1; s--) tip.push({ ...a, bend: -(amax * s) / steps });
  return [...tip, ...axis];
}
const dirAt = (st, th) => { const c = Math.cos(th), s = Math.sin(th), cb = Math.cos(st.bend), sb = Math.sin(st.bend); return norm([c * st.N[0] * cb + st.T[0] * sb, c * st.N[1] * cb + st.T[1] * sb, s * cb + st.T[2] * sb]); };
/** Bahn unter Winkel θ über alle Stationen; keep(p, st) entscheidet je Punkt, Lücken trennen die Bahn. */
function traceLine(sts, field, th, keep) {
  const segs = []; let cur = [];
  for (const st of sts) {
    const d = dirAt(st, th), h = rayHit(field, st.o, d), p = h < 0 ? null : add3(st.o, d, h);
    if (!p || !keep(p, st)) { if (cur.length > 1) segs.push(cur); cur = []; continue; }
    if (cur.length && len(sub(p, cur[cur.length - 1])) < 0.002) continue;
    cur.push(p);
  }
  if (cur.length > 1) segs.push(cur);
  return segs;
}

// Achse des Oberkopfs: Nasenspitze → Nasenrücken → Stirn → Scheitel → Hinterhaupt → Hals → Halsansatz
const UPPER_AXIS = [[-0.95, 0.07], [-0.78, 0.065], [-0.5, 0.075], [-0.2, 0.1], [0.08, 0.12], [0.3, 0.06], [0.44, -0.14], [0.52, -0.46], [0.6, -0.78], [0.62, -0.92]];
// Achse des Unterkiefers: Kinn → Kiefergelenk (in der Bindepose geöffnet)
const JAW_AXIS = [[-0.8, -0.105], [-0.6, -0.1], [-0.3, -0.11], [-0.02, -0.12], [0.14, -0.12]].map((p) => jawOpen(p).slice(0, 2));
const EYE = [-0.2, 0.15]; // Augenmitte im Profil (unter dem Brauenwulst)
const MOUTH = [0.0, -0.1]; // Mundwinkel (Bindepose): hier treffen sich Ober- und Unterlippe

/** Detailstufe nach Drohnen: 0 bis 399, 1 bis 599, 2 ab 600. */
export const headLevel = (n) => (n >= 600 ? 2 : n >= 400 ? 1 : 0);

// =====================================================================================================================
// 2. Linien über der Hülle → Kandidaten (dicht), danach Poisson-Verteilung auf genau n Drohnen
// =====================================================================================================================
// Kandidatenabstand auf den Linien je Detailstufe: grob genug für einen schnellen Aufbau, fein genug, dass der Abstand der
// Drohnen nicht auf Vielfache davon einrastet (ab 600 Drohnen liegen sie dichter, also auch die Kandidaten)
const SH_LV = [0.012, 0.011, 0.008];
const lineCache = new Map();
/**
 * Alle Linien einer Detailstufe in Bindepose. Jede Linie: { pts, tag, light, bone, m, rim, prio, meta }.
 *   bone: 'up' (Schädel/Hals nach Lage), 'jaw' (Unterkiefer, am Gelenk weich in den Schädel), 'skull'
 *   wave: für Barteln und Mähne die Strähnennummer, für die Welle quer zur Strähne
 */
function lines(lv) {
  if (lineCache.has(lv)) return lineCache.get(lv);
  const A = anatomy(), L = [];
  // m: Abstandsfaktor (unter 1 dichter = lauter). Rangfolge der Lautstärke: Silhouette und Maul-V, dann Auge, Braue,
  // Zähne, Hörner, dann Mähne und Barteln, zuletzt die wenigen Binnenlinien (gedämpft und dünn besetzt).
  const push = (pts, tag, o = {}) => { if (pts.length > 1) L.push({ pts, tag, light: 1, bone: 'up', m: 1, prio: 5, ...o }); };
  const RIM = { rim: true, prio: 2, m: 0.76 }, INNER = { light: 0.42, prio: 7, m: 1.35 };
  const eyes = [-1, 1].map((s) => [EYE[0], EYE[1], s * 0.227]);
  const nearEye = (p) => eyes.some((e) => Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) < 0.17);
  const ust = withTip(axisOf(UPPER_AXIS, 10), 1.25), jst = withTip(axisOf(JAW_AXIS, 10), 1.2);
  const outsideJaw = (p) => A.jaw(p) > 0.012, outsideUpper = (p) => A.upper(p) > 0.012;
  const back = (p) => p[0] > 0.3 && p[1] < 0.14; // Nacken: dort trägt der Kamm die Rückenlinie
  const short = (p) => p[1] > -0.72;
  /** Linie bis zum Mundwinkel verlängern: so treffen sich Ober- und Unterlippe in EINEM Punkt (das Maul-V). */
  const toCorner = (seg) => { const e = seg[seg.length - 1]; return [...seg, ...spline([e, [lerp(e[0], MOUTH[0], 0.5), lerp(e[1], MOUTH[1], 0.5), 0], [MOUTH[0], MOUTH[1], 0]], 6).slice(1)]; };
  const longest = (segs) => segs.reduce((a, b) => (b.length > a.length ? b : a), []);

  // --- Silhouette: Rücken von der Nase über Stirn und Schädel; Oberlippe und Unterlippe als Maul-V; Kinn, Kieferunterkante
  //     und Kehle; Nacken als Kamm ---
  for (const s of traceLine(ust, A.upper, 0, (p) => !back(p))) push(s, 'kopf', RIM);
  push(toCorner(longest(traceLine(ust, A.upper, Math.PI, (p) => outsideJaw(p) && p[0] < -0.2))), 'kopf', { ...RIM, prio: 1, lip: true });
  push(toCorner(longest(traceLine(jst, A.jaw, 0, (p) => outsideUpper(p) && p[0] < -0.2))), 'kiefer', { ...RIM, prio: 1, bone: 'jaw', lip: true });
  push(longest(traceLine(jst, A.jaw, Math.PI, outsideUpper)), 'kiefer', { ...RIM, bone: 'jaw' });
  for (const s of traceLine(ust, A.upper, Math.PI, (p) => outsideJaw(p) && p[0] > 0.12 && p[1] < -0.2 && short(p))) push(s, 'kopf', RIM); // Kehle
  {
    const dorsal = traceLine(ust, A.upper, 0, (p) => back(p) && short(p)).flat(), ax = arc(dorsal), K = [3, 5, 6][lv], H = [0.06, 0.09, 0.1][lv], out = [];
    for (let i = 0; i <= 300; i++) {
      const u = i / 300, p = ax.at(u), q = ax.at(Math.min(1, u + 0.004)), r = ax.at(Math.max(0, u - 0.004));
      const tx = q[0] - r[0], ty = q[1] - r[1], tl = Math.hypot(tx, ty) || 1, nx = ty / tl, ny = -tx / tl;
      const f = (u * K) % 1, g = f < 0.72 ? f / 0.72 : (1 - f) / 0.28, h = H * (1 - 0.5 * u) * g ** 1.2;
      out.push([p[0] + nx * h + (tx / tl) * h * 0.35, p[1] + ny * h + (ty / tl) * h * 0.35, p[2]]);
    }
    push(out, 'kamm', { ...RIM, kamm: true, prio: 3 });
  }

  // --- Auge (Lichtpunkt im Mandelring) unter dem wuchtigen Brauenwulst, Nüster ---
  for (const [i, e] of eyes.entries()) {
    const k = i ? 1 : -1;
    L.push({ pts: [e], tag: 'pupille', light: 1.4, bone: 'up', m: 0.7, prio: 0, spot: true, side: k });
    // Eine flache, zum Schläfenhorn steil ansteigende Augenhöhle. Die
    // Kante steht vor der Schädelfläche, damit der Blick beim Drehen bleibt.
    const facet = (x, y, z) => [x, y, k * z];
    const ring = spline([facet(-0.355,0.108,0.183),facet(-0.23,0.191,0.208),
      facet(-0.045,0.232,0.238),facet(-0.145,0.126,0.225),
      facet(-0.244,0.106,0.204),facet(-0.355,0.108,0.183)], 10);
    push(ring, 'auge', { light: 1, prio: 1, m: 0.74, side: k, closed: true });
    const brow = spline([facet(-0.431,0.168,0.157),facet(-0.325,0.219,0.207),
      facet(-0.17,0.282,0.246),facet(0.06,0.347,0.257),facet(0.255,0.459,0.285),
      facet(0.174,0.296,0.27),facet(0.02,0.225,0.263)], 10);
    push(brow, 'braue', { prio: 1, m: 0.83, side: k, light: 1 });
    const nos = Array.from({ length: 18 }, (_, j) => { const u = j / 17, a = 0.4 + u * 1.1 * TAU, r = 0.022 + 0.045 * u; return onSurface(A.upper, [-0.9 + Math.cos(a) * r, 0.12 + Math.sin(a) * r * 0.8, k * 0.12], 0.006); });
    push(nos, 'nuester', { light: 0.85, prio: 1, m: 0.74, side: k });
  }

  // --- Fangzähne: groß, oben vorn der lange Eckzahn, unten einer; mehr Drohnen bringen weitere ---
  const upTeeth = [[[-0.8, 0.16], [-0.52, 0.09]], [[-0.8, 0.17], [-0.58, 0.1], [-0.38, 0.075]], [[-0.8, 0.17], [-0.58, 0.1], [-0.38, 0.075]]][lv];
  const loTeeth = [[[-0.64, 0.12]], [[-0.66, 0.13], [-0.44, 0.08]], [[-0.66, 0.13], [-0.44, 0.08]]][lv];
  for (const k of [-1, 1]) {
    for (const [x, h] of upTeeth) {
      const st = ust.find((q) => !q.bend && q.o[0] > x), d = dirAt(st, k * 2.75), b = add3(st.o, d, rayHit(A.upper, st.o, d)), w = 0.026 + 0.06 * h;
      push([[b[0] - w, b[1], b[2]], [b[0] + 0.008, b[1] - h, b[2] * 0.92], [b[0] + w, b[1], b[2]]], 'zahn', { light: 1, prio: 1, m: 0.72 });
    }
    for (const [x, h] of loTeeth) {
      const st = jst.find((q) => !q.bend && q.o[0] > x), d = dirAt(st, k * 0.45), b = add3(st.o, d, rayHit(A.jaw, st.o, d)), up = st.N, w = 0.024 + 0.06 * h;
      push([[b[0] - w * st.T[0], b[1] - w * st.T[1], b[2]], [b[0] + up[0] * h, b[1] + up[1] * h, b[2] * 0.92], [b[0] + w * st.T[0], b[1] + w * st.T[1], b[2]]], 'kieferzahn', { bone: 'jaw', light: 1, prio: 1, m: 0.72 });
    }
  }

  // --- Hörner: je eine geschlossene, kräftige Kontur (Doppelkante, an der Spitze verbunden), in der Tiefe auseinander;
  //     ab 400 ein kurzes zweites Paar, ab 600 ein Spross ---
  const horn = (chain, o = {}) => {
    const ch = spline(chain, 12), ed = [[], []];
    ch.forEach((q, i) => {
      const a = ch[Math.max(0, i - 1)], b = ch[Math.min(ch.length - 1, i + 1)], t = norm(sub(b, a)); let n1 = cross(t, [0, 0, 1]); if (len(n1) < 1e-6) n1 = [1, 0, 0]; n1 = norm(n1);
      [1, -1].forEach((e, k) => { const p = [q[0] + n1[0] * q[3] * e, q[1] + n1[1] * q[3] * e, q[2] + n1[2] * q[3] * e]; if (A.upper(p) > 0.015) ed[k].push(p); });
    });
    push([...ed[0], ...ed[1].reverse()], 'horn', { light: 1, prio: 3, m: 0.95, rim: true, ...o });
  };
  for (const s of [-1, 1]) {
    horn([[0.0, 0.3, s * 0.12, 0.075], [0.19, 0.52, s * 0.19, 0.089], [0.46, 0.646, s * 0.3, 0.068], [0.71, 0.68, s * 0.39, 0.056], [0.94, 0.77, s * 0.45, 0.028], [1.12, 0.974, s * 0.53, 0.002]], { side: s });
    if (lv >= 1) horn([[0.3, 0.24, s * 0.19, 0.045], [0.5, 0.31, s * 0.26, 0.034], [0.7, 0.33, s * 0.32, 0.02], [0.84, 0.41, s * 0.36, 0.002]], { side: s, light: 0.7, rim: false });
    if (lv >= 2) horn([[0.5, 0.6, s * 0.31, 0.024], [0.58, 0.74, s * 0.34, 0.014], [0.56, 0.86, s * 0.35, 0.002]], { side: s, light: 0.85, rim: false });
  }

  // Nasenhorn über der Schnauze, darunter der Keil zum Auge. Am Hals
  // laufen die Bauchschilde in zurückgesetzten Bögen um die Wölbung.
  horn([[-0.825,0.127,0,0.066],[-0.79,0.245,0,0.055],[-0.816,0.386,0,0.002]]);
  if (lv) {
    for (const k of [-1, 1]) {
      push(spline([[-0.25,0.034,k*0.162],[-0.045,0.049,k*0.248],[0.207,0.167,k*0.28],
        [0.41,0.193,k*0.347],[0.212,0.038,k*0.292],[0.143,-0.096,k*0.245]], 8),
        'panzer', { side: k, light: 0.88, prio: 4, m: 1.01 });
    }
    const rows = lv === 2 ? 4 : 3;
    for (let i=0; i<rows; i++) {
      const t = i/(rows-1), x = 0.254 + 0.118*t, y = -0.22 - 0.468*t;
      push(spline([[x,y,0.041],[x+0.086,y+0.005,0.169],[x+0.213,y+0.074,0.215],
        [x+0.313,y+0.118,0.164]], 8), 'schild', { side: 1, light: 0.68, prio: 5, m: 1.1 });
    }
  }

  // --- wenige, gedämpfte Binnenlinien (erst ab 400): die Wangenkante vom Auge zum Kieferwinkel, ab 600 die Seite des
  //     Nasenrückens, zwei Schuppenbögen und die Wangenstacheln ---
  if (lv >= 1) for (const k of [-1, 1]) {
    for (const s of traceLine(ust, A.upper, k * 2.0, (p) => p[0] > -0.62 && p[0] < 0.34 && !nearEye(p) && outsideJaw(p))) push(s, 'kopf', { ...INNER, side: k });
    if (lv >= 2) for (const s of traceLine(ust, A.upper, k * 0.95, (p) => p[0] > -0.82 && p[0] < -0.4 && !nearEye(p))) push(s, 'kopf', { ...INNER, side: k });
  }
  if (lv >= 2) {
    for (const x of [-0.66, -0.5]) {
      const st = ust.find((q) => !q.bend && q.o[0] > x), ring = [];
      for (let a = -1.1; a <= 1.10001; a += 0.05) { const d = dirAt(st, a), h = rayHit(A.upper, st.o, d); if (h > 0) ring.push(add3(add3(st.o, d, h + 0.006), st.T, 0.03 * (1 - Math.cos(a)))); }
      push(ring, 'schuppe', { ...INNER, light: 0.4 });
    }
    for (const s of [-1, 1]) for (const [a, l] of [[0.25, 0.26], [-0.2, 0.3]]) {
      const r = onSurface(A.upper, [0.24, -0.06, s * 0.2], -0.01), tip = [r[0] + l * Math.cos(a), r[1] + l * Math.sin(a), r[2] + s * 0.08];
      push(spline([[r[0], r[1] + 0.03, r[2]], [lerp(r[0], tip[0], 0.55), lerp(r[1], tip[1], 0.55) + 0.02, lerp(r[2], tip[2], 0.5)], tip, [lerp(r[0], tip[0], 0.5), lerp(r[1], tip[1], 0.5) - 0.022, lerp(r[2], tip[2], 0.5)], [r[0] + 0.02, r[1] - 0.03, r[2]]], 8).filter((p) => A.upper(p) > 0.01), 'stachel', { light: 0.75, prio: 6, m: 1.2, side: s });
    }
  }

  // --- Barteln: von der Oberlippe ein kurzes Stück nach unten, dann in langem Schwung unter Kinn und Kiefer nach hinten.
  //     Sie wehen, und weil sie unter dem Kiefer hängen, gehen sie beim Öffnen des Mauls nach außen hin mit dem Kiefer ---
  const BL = [0.86, 0.94, 1.0][lv];
  // nur die Bartel der Publikumsseite: die ferne läge hinter dem Kiefer und verdoppelte die Kinnpartie (Kontaktbogen R7)
  [1].forEach((k, wi) => {
    const R0 = [-0.92, 0.0];
    const ctrl = [[-0.92, 0.0, 0.1], [-1.01, -0.15, 0.14], [-1.0, -0.38, 0.18], [-0.87, -0.6, 0.22], [-0.66, -0.76, 0.26], [-0.42, -0.85, 0.29], [-0.2, -0.88, 0.31]]
      .map(([x, y, z], i) => [R0[0] + (x - R0[0]) * (i ? BL : 1), R0[1] + (y - R0[1]) * (i ? BL : 1), k * z]);
    push(spline(ctrl, 10), 'barteln', { light: 0.62, prio: 4, m: lv ? 0.9 : 0.78, wave: wi, sway: true, bone: 'bartel', noFade: true });
  });
  if (lv >= 1) { const z = (x, y) => jawOpen([x, y, 0]); const T = [z(-0.05, -0.06), z(-0.3, -0.05), z(-0.52, -0.02), z(-0.66, 0.03)]; push(spline(T.map((p) => [p[0], p[1], 0]), 8), 'zunge', { bone: 'jaw', light: 0.75, prio: 5, m: 1.1 }); for (const k of [-1, 1]) push([[T[3][0], T[3][1], 0], [T[3][0] - 0.08, T[3][1] + 0.05, k * 0.035]], 'zunge', { bone: 'jaw', light: 0.75, prio: 5, m: 1.1 }); }
  if (lv >= 2) [-1, 1].forEach((k, wi) => { const c = jawOpen([-0.74, -0.17, 0]); push(spline([[c[0], c[1], k * 0.03], [c[0] - 0.02, c[1] - 0.1, k * 0.05], [c[0] + 0.04, c[1] - 0.2, k * 0.06], [c[0] + 0.0, c[1] - 0.28, k * 0.06]], 8), 'bart', { bone: 'jaw', light: 0.75, prio: 6, m: 1.1, wave: 10 + wi, sway: true }); });

  // --- Flammenmähne (die Feuerdrohnen): wenige GROSSE Flammenzungen vom Hinterkopf und Nacken nach hinten, jede eine
  //     geschlossene Kontur (breiter Ansatz, S-Schwung, eingerollte Spitze), abwechselnd leicht zu beiden Seiten ---
  const KM = [4, 5, 5][lv];
  for (let i = 0; i < KM; i++) {
    const u0 = i / (KM - 1), s = i % 2 ? 1 : -1;
    const rp = arc(spline([[0.47, 0.1], [0.54, -0.08], [0.59, -0.28], [0.61, -0.5]], 8)).at(u0);
    // Zungen derselben Seite staffeln sich in die Tiefe (beim Kopfheben liefen sie sonst zusammen)
    const zl = 0.04 * (i >> 1), root = onSurface(A.upper, [rp[0], rp[1], s * (0.1 + zl)], -0.03), ang = lerp(0.02, -0.95, u0), Lm = lerp(0.84, 0.62, u0) * [1, 1.05, 1.14][lv], W = lerp(0.14, 0.11, u0) * [1, 1, 1.12][lv];
    const ca = Math.cos(ang), sa = Math.sin(ang), curl = i % 2 ? 1 : -1;
    const mid = (t) => {
      const sw = 0.07 * Math.sin(TAU * t * 0.8) + 0.07 * curl * smooth((t - 0.62) / 0.38) ** 2;
      return [root[0] + Lm * t * ca - sw * sa, root[1] + Lm * t * sa + sw * ca - 0.05 * t * t, root[2] + s * (0.16 + zl) * t];
    };
    const edge = (e) => {
      const pts = [];
      for (let j = 0; j <= 48; j++) {
        const t = 0.06 + 0.94 * (j / 48), p = mid(t), q = mid(Math.min(1, t + 0.01)), r = mid(Math.max(0, t - 0.01)), tx = q[0] - r[0], ty = q[1] - r[1], tl = Math.hypot(tx, ty) || 1;
        const w = W * Math.sin(Math.PI * (0.18 + 0.82 * t)) ** 0.8, pp = [p[0] - (ty / tl) * w * e, p[1] + (tx / tl) * w * e, p[2]];
        if (A.upper(pp) > 0.01) pts.push(pp);
      }
      return pts;
    };
    // half: ab diesem Punkt läuft die Kontur zurück; die Welle muss dort dieselbe Richtung behalten (sonst wogen die
    // beiden Kanten gegeneinander und stoßen an der Spitze zusammen)
    // Die Zunge wogt als Ganzes quer zu ihrer Achse (eine Richtung für alle ihre Punkte: Vorder- und Rückkante und die
    // eingerollte Spitze bleiben beieinander); benachbarte Zungen wogen fast im Gleichtakt, wie eine Flamme
    push([...edge(1), ...edge(-1).reverse()], 'maehne', { light: 0.95, prio: 8, m: lv >= 2 ? 0.75 : 0.78, wave: 20 + 0.12 * i, sway: true, fire: true, root, mane: { u0, s }, waveN: [-sa, ca] });
  }
  lineCache.set(lv, L);
  return L;
}

/** Zahl der Linien und Merkmale des Kopfes je Detailstufe (Wächter: wenige Linien bei 300, mehr Teile bei mehr Drohnen).
 * Die Flammenmähne zählt nicht (sie ist das Feuer), eine Zahnreihe je Lippe und Seite zählt als ein Merkmal. */
export const headLineCount = (n) => { const Ls = lines(headLevel(n)).filter((l) => !l.fire), rows = new Set(Ls.filter((l) => l.tag.endsWith('zahn')).map((l) => `${l.tag}${Math.sign(l.pts[0][2])}`)); return Ls.filter((l) => !l.tag.endsWith('zahn')).length + rows.size; };

// Poisson-Verteilung (wie gross/phoenix.js): Kandidaten in Vorrang-Reihenfolge, gleicher Mindestabstand für alle. Lagen
// und Abstandsfaktoren liegen in Typed Arrays, das Gitter ist eine verkettete Liste je Zelle (schnell genug für den
// Anlasswechsel, ohne Müll für die Speicherbereinigung).
function prepare(cands) {
  const n = cands.length, P = new Float64Array(n * 3), M = new Float64Array(n);
  let mMax = 1;
  cands.forEach((c, i) => { P[i * 3] = c.p[0]; P[i * 3 + 1] = c.p[1]; P[i * 3 + 2] = c.p[2]; M[i] = c.m; if (c.m > mMax) mMax = c.m; });
  return { n, P, M, mMax, next: new Int32Array(n), kept: new Int32Array(n) };
}
function poissonRun(S, d) {
  const { n, P, M, mMax, next, kept } = S, cell = d * mMax, head = new Map();
  let count = 0;
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], gx = Math.floor(x / cell), gy = Math.floor(y / cell), gz = Math.floor(z / cell), mi = M[i];
    let ok = true;
    for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1 && ok; b++) for (let e = -1; e <= 1 && ok; e++) {
      let q = head.get(((gx + a + 512) * 1024 + gy + b + 512) * 1024 + gz + e + 512);
      while (q !== undefined && q >= 0) {
        const r = d * (mi > M[q] ? mi : M[q]), dx = P[q * 3] - x, dy = P[q * 3 + 1] - y, dz = P[q * 3 + 2] - z;
        if (dx * dx + dy * dy + dz * dz < r * r) { ok = false; break; }
        q = next[q];
      }
    }
    if (!ok) continue;
    const key = ((gx + 512) * 1024 + gy + 512) * 1024 + gz + 512, h = head.get(key);
    next[i] = h === undefined ? -1 : h; head.set(key, i); kept[count++] = i;
  }
  return count;
}
function distribute(cands, k, SH) {
  // Startbereich aus der Gesamtlänge: bei gleichmäßigem Abstand d liegen etwa (Länge / d) Drohnen auf den Linien
  // Suche des Abstands: die Zahl der Drohnen fällt etwa wie 1/d, also Sekantenschritte statt reiner Bisektion; fertig,
  // sobald höchstens 1 % zu viele übrig bleiben (die nimmt der Ausgleich unten gleichmäßig aus den Binnenbahnen)
  const S = prepare(cands), tol = Math.max(2, Math.round(0.01 * k));
  let lo = 0.002, hi = 1.6 * ((cands.length * SH) / k), d = 0.8 * ((cands.length * SH) / k), loCount = -1;
  for (let it = 0; it < 24 && hi - lo > 2e-5; it++) {
    const c = poissonRun(S, d);
    if (c >= k) { lo = d; loCount = c; if (c <= k + tol) break; } else hi = d;
    const g = d * (c / k);
    d = g > lo && g < hi ? g : (lo + hi) / 2;
  }
  if (loCount < 0 || poissonRun(S, lo) !== loCount) loCount = poissonRun(S, lo);
  let kept = Array.from(S.kept.subarray(0, loCount));
  if (kept.length > k) { // Überzählige gleichmäßig aus den Binnenbahnen nehmen
    const soft = kept.filter((i) => cands[i].soft), pool = soft.length >= kept.length - k ? soft : kept, e = kept.length - k, drop = new Set();
    for (let q = 0; q < e; q++) drop.add(pool[Math.floor(((q + 0.5) * pool.length) / e)]);
    kept = kept.filter((i) => !drop.has(i));
  }
  return kept;
}

// =====================================================================================================================
// 3. Skelett: Hals → Schädel → Kiefer (2D-Drehungen in der Profilebene), weiche Gewichte
// =====================================================================================================================
/** Schädelanteil eines Punkts des Oberkopfs: 1 am Kopf, nach unten in den Hals auslaufend. */
const skullW = (p) => (p[0] < 0.25 ? 1 : smooth((p[1] + 0.62) / 0.5));
/** Kieferanteil eines Punkts des Unterkiefers: am Gelenk geht er weich in den Schädel über (der Mundwinkel reißt nicht). */
const jawW = (p) => smooth((HINGE[0] + 0.06 - p[0]) / 0.22);

const modelCache = new Map();
/** Kopf und Feuerdrohnen mit genau n Drohnen; die Feuerdrohnen (Mähne) stehen am Ende. */
export function headModel(n) {
  if (modelCache.has(n)) return modelCache.get(n);
  const lv = headLevel(n), Ls = lines(lv), cands = [], SH = SH_LV[lv];
  Ls.forEach((l, li) => {
    if (l.spot) { cands.push({ p: l.pts[0], li, u: 0, m: l.m, prio: l.prio }); return; }
    const P = l.closed ? [...l.pts, l.pts[0]] : l.pts, ax = arc(P), cnt = Math.max(1, Math.ceil(ax.L / SH));
    for (let i = 0; i <= cnt; i++) { if (l.closed && i === cnt) break; const u = i / cnt; cands.push({ p: ax.at(u), li, u, m: l.m, prio: l.prio, soft: !l.rim && l.prio >= 6 && !l.fire }); }
  });
  cands.sort((a, b) => a.prio - b.prio || a.li - b.li || a.u - b.u);
  const kept = distribute(cands, n, SH).map((i) => cands[i]);
  while (kept.length < n) kept.push(kept[kept.length % kept.length]); // (tritt nicht auf; Sicherung für Extremwerte)
  kept.sort((a, b) => (Ls[a.li].fire ? 1 : 0) - (Ls[b.li].fire ? 1 : 0) || a.li - b.li || a.u - b.u);
  const B = kept.findIndex((c) => Ls[c.li].fire);
  const pts = kept.map((c) => c.p), tags = kept.map((c) => Ls[c.li].tag);
  const info = kept.map((c) => {
    const l = Ls[c.li], p = c.p;
    // Barteln: am Ansatz Schädel, nach außen zunehmend Kiefer (sie hängen unter dem Kiefer und gehen beim Öffnen mit)
    const w = l.bone === 'jaw' ? jawW(p) : l.bone === 'bartel' ? 0.85 * smooth((c.u - 0.12) / 0.5) : 0, s = l.bone === 'up' ? skullW(l.fire ? l.root : p) : 1;
    let wave = null;
    if (l.sway) { // Normale quer zur Strähne in der Bildebene
      const P = l.pts, i = Math.min(P.length - 2, Math.max(0, Math.round(c.u * (P.length - 1)))), dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], dl = Math.hypot(dx, dy) || 1;
      wave = { s: l.wave, u: c.u, nx: l.waveN ? l.waveN[0] : -dy / dl, ny: l.waveN ? l.waveN[1] : dx / dl };
      if (l.fire) wave.u = clamp01(Math.hypot(p[0] - l.root[0], p[1] - l.root[1], p[2] - l.root[2]) / 0.8);
    }
    return { light: l.light, noFade: !!l.noFade, rim: !!l.rim, jaw: w, skull: s, wave, side: l.side ?? Math.sign(p[2]), tag: l.tag, kamm: l.kamm ? c.u : null };
  });
  const M = { lv, B: B < 0 ? n : B, F: B < 0 ? 0 : n - B, pts, tags, info, wave: info.map((q) => q.wave) };
  modelCache.set(n, M);
  return M;
}

// =====================================================================================================================
// 4. Pose, Licht, Farbe
// =====================================================================================================================
const PITCH = 0.06;
/** Knochenmatrizen für Hebung (lift, rad) und Kieferöffnung (jaw, rad, absolut). Jede: [a, b, c, d, e, f]. */
const rotM = (ang, [px, py]) => { const c = Math.cos(ang), s = Math.sin(ang); return [c, -s, s, c, px - c * px + s * py, py - s * px - c * py]; };
const comp = (P, Q) => [P[0] * Q[0] + P[1] * Q[2], P[0] * Q[1] + P[1] * Q[3], P[2] * Q[0] + P[3] * Q[2], P[2] * Q[1] + P[3] * Q[3], P[0] * Q[4] + P[1] * Q[5] + P[4], P[2] * Q[4] + P[3] * Q[5] + P[5]];
const apply = (M, x, y) => [M[0] * x + M[1] * y + M[4], M[2] * x + M[3] * y + M[5]];
function bones(lift, jaw) {
  const N = rotM(-0.3 * lift, NECK_BASE), S = comp(N, rotM(-0.7 * lift, ATLAS)), J = comp(S, rotM(jaw - JAW_BIND, HINGE));
  return { N, S, J };
}
function placeHead(o, ya) { yaw(o, ya, -0.2, 0); pitch(o, PITCH); return o; }
/** Wehen: Welle quer zur Strähne, am Ansatz ruhig (amp 0 … 2). */
function sway(w, t, amp, out) {
  if (!w || !amp) return out;
  const a = amp * w.u * (0.045 + 0.02 * ((w.s % 3) / 2)), ph = (t * TAU) / 3.2 - 4.5 * w.u + w.s * 1.3;
  out[0] += w.nx * a * Math.sin(ph); out[1] += w.ny * a * Math.sin(ph); out[2] += 0.6 * a * Math.cos(ph);
  return out;
}
/** Drohne j in Pose: Wehen (in Bindepose), Skinning über Hals/Schädel/Kiefer, dann Blick (Drehung zum Publikum). */
function headPose(model, j, t, ya, bn, amp, out) {
  const p = model.pts[j], q = model.info[j];
  out[0] = p[0]; out[1] = p[1]; out[2] = p[2];
  sway(q.wave, t, amp, out);
  const x = out[0], y = out[1];
  let X, Y;
  if (q.jaw > 0) { const a = apply(bn.J, x, y), b = apply(bn.S, x, y); X = a[0] * q.jaw + b[0] * (1 - q.jaw); Y = a[1] * q.jaw + b[1] * (1 - q.jaw); }
  else { const a = apply(bn.S, x, y), b = apply(bn.N, x, y); X = a[0] * q.skull + b[0] * (1 - q.skull); Y = a[1] * q.skull + b[1] * (1 - q.skull); }
  out[0] = X; out[1] = Y;
  return placeHead(out, ya);
}
/** Die abgewandte Kopfseite leuchtet schwächer (Tiefe als Licht), das ferne Auge fast aus. */
const nearK = (q, ya) => { const z = q.side * Math.cos(ya); const k = smooth((z + 0.35) / 0.7); return q.tag === 'auge' || q.tag === 'pupille' ? 0.12 + 0.88 * k : q.tag === 'braue' || q.tag === 'nuester' ? 0.18 + 0.82 * k : 0.6 + 0.4 * k; };
const neckFade = (p) => 0.3 + 0.7 * smooth((p[1] + 0.95) / 0.4);

function colourOf(model, j) {
  const p = model.pts[j], tag = model.tags[j], q = model.info[j];
  switch (tag) {
    case 'pupille': return C.eye;
    case 'auge': return C.eyeRing;
    case 'braue': return [255, 121, 34];
    case 'panzer': return [255, 155, 46];
    case 'schild': return [255, 95, 30];
    case 'zahn': case 'kieferzahn': return C.tooth;
    case 'horn': return mix(C.horn, C.hornTip, smooth((p[0] - 0.4) / 0.8));
    case 'stachel': return mix(C.side, C.crest, 0.5);
    case 'kamm': return mix(C.crest, C.crestTip, smooth(((q.kamm * [5, 6, 7][model.lv]) % 1) * 1.4 - 0.2) * 0.8);
    case 'barteln': case 'bart': return mix(C.whisker, C.low, 0.35 * (q.wave?.u ?? 0));
    case 'maehne': return mix(ORANGE, RED, 0.2 + 0.55 * (q.wave?.u ?? 0));
    case 'kiefer': return q.rim ? mix(C.top, C.side, 0.55) : mix(C.side, C.jaw, 0.6);
    case 'nuester': return C.top;
    case 'zunge': return [236, 54, 44];
    case 'schuppe': return mix(C.top, C.side, 0.4);
    default: { // Kopf und Hals: die Silhouette hell golden, Binnenlinien wärmer und dunkler
      if (q.rim) return mix(C.top, C.horn, 0.35 * clamp01((p[1] + 0.1) / 0.3));
      const up = clamp01(0.5 + 0.5 * (p[1] - 0.02) / 0.25) * (p[0] < 0.35 ? 1 : 0.6);
      return mix(C.low, C.top, 0.2 + 0.8 * up * (1 - 0.4 * Math.abs(p[2]) / 0.3));
    }
  }
}

/** Der Feuerstoß (aus der vorigen Fassung übernommen): enger Strahl aus dem Maul, der sich zum Flammenkörper aufbläht,
 * darin wogen S Zungen mit versetzten Spitzen; zuletzt steigen Funken auf und verlöschen. */
const FIRE = { jet: 0.5, bloom: 2.6, sparks: 4.3, hold: 6.8 };
function fireModel(F, lv, ya, bn) {
  const S = [4, 6, 7][lv], L0 = 0.95, L1 = [1.8, 2.2, 2.5][lv], W1 = [0.62, 0.72, 0.85][lv];
  const counts = Array.from({ length: S }, (_, k) => Math.floor(F / S) + (k < F % S ? 1 : 0));
  // Mund: zwischen Oberlippe und (geöffneter) Unterlippe, etwas im Maul
  const up = apply(bn.S, -0.86, -0.02), lo = apply(bn.J, ...jawOpen([-0.8, -0.06]).slice(0, 2)), m2 = [(up[0] + lo[0]) / 2 + 0.06, (up[1] + lo[1]) / 2];
  const dir2 = [apply(bn.S, -1.9, 0.12)[0] - apply(bn.S, -0.9, 0)[0], apply(bn.S, -1.9, 0.12)[1] - apply(bn.S, -0.9, 0)[1]];
  const M = placeHead([m2[0], m2[1], 0], ya), ahead = placeHead([m2[0] + dir2[0], m2[1] + dir2[1], 0], ya);
  const D = norm(sub(ahead, M)), U = norm([-D[1], D[0], 0]), Z = cross(D, U);
  const lane = (k) => lerp(-0.45, 1, S > 1 ? k / (S - 1) : 0.5), depth = (k) => (k % 2 ? 1 : -1) * (0.35 + 0.3 * ((k >> 1) % 2)), reach = (k) => 0.68 + 0.32 * ((Math.sin(k * 2.3 + 0.4) + 1) / 2);
  const spec = []; counts.forEach((c, k) => { for (let i = 0; i < c; i++) spec.push({ k, u: (i + 0.3 + 0.4 * ((k * 0.618) % 1)) / c }); });
  const at = (s, t, out) => {
    const g = smooth((t - FIRE.jet) / FIRE.bloom), Lr = lerp(L0, L1, g) * lerp(1, reach(s.k), g), u = s.u, d = u * Lr;
    const w = W1 * g * u ** 0.6 * (1 - 0.3 * u ** 3);
    // Funken lösen sich von der wogenden Flamme: wer aufsteigt, wogt nicht mehr mit (sonst holt er vor dem Steigen aus)
    const loose = smooth((t - FIRE.sparks + 0.6) / 1.2) * smooth((u - 0.6) / 0.25);
    const wav = (0.02 + 0.15 * g) * u * Math.sin(TAU * (1.2 * u - 0.42 * t) + s.k * 1.9) * (1 - loose);
    const x = Math.max(0, t - FIRE.sparks), rise = 0.5 * g * (u * Lr) * u, spark = u > 0.72 ? 0.35 * (x < 1 ? (x * x) / 2 : x - 0.5) * smooth((u - 0.72) / 0.28) : 0;
    const f = lane(s.k), th = (s.k / S) * TAU + 2.2 * u, root = (0.045 + 0.05 * u) * (1 - g);
    for (let q = 0; q < 3; q++) out[q] = M[q] + D[q] * d + U[q] * (f * w + wav + Math.cos(th) * root) + Z[q] * (depth(s.k) * w * 0.6 + Math.sin(th) * root) + [0, 1, 0][q] * (rise + spark);
    return out;
  };
  const light = (s, t) => { const fade = t > FIRE.sparks && s.u > 0.72 ? 1 - smooth((t - FIRE.sparks) / 2.3) : 1; return fade * (1.2 - 0.35 * s.u) * chase(s.u + 0.11 * s.k, t, 0.8, 0.3, 0.6, 1.5); };
  return { spec, at, light, S };
}
const fireColour = (u) => (u < 0.25 ? mix(WARM, GOLD, u / 0.25) : u < 0.6 ? mix(GOLD, ORANGE, (u - 0.25) / 0.35) : mix(ORANGE, RED, (u - 0.6) / 0.4));

// Haltungen wie bisher: Dreiviertelansicht, Drehung zum Publikum, zum Feuer zurück ins Halbprofil
const YAW0 = 0.43, YAW1 = 0.83, YAW2 = 0.5, YAW3 = 0.38, JAW0 = 0.4, JAW1 = 0.74, LIFT = 0.16, TURN = 3.4, INHALE = 2.4;

export function dragonHead(n) {
  const model = headModel(n), { B, F, lv } = model;
  const col = model.pts.map((_, j) => colourOf(model, j));
  const rank = lightRank(model.pts.slice(0, B)), fireU = model.wave.map((w) => w?.u ?? 0);
  const base = model.info.map((q, j) => q.light * (q.noFade ? 1 : neckFade(model.pts[j])));
  const memo = new Map();
  const bn = (lift, jaw) => { const k = `${lift.toFixed(5)}|${jaw.toFixed(5)}`; let b = memo.get(k); if (!b) { if (memo.size > 64) memo.clear(); b = bones(lift, jaw); memo.set(k, b); } return b; };
  const fire = fireModel(F, lv, YAW3, bones(LIFT, JAW1)), fireCol = fire.spec.map((s) => fireColour(s.u));
  const at = (t, ya, jaw, lift, amp) => { const b = bn(lift, jaw); return model.pts.map((_, j) => [...headPose(model, j, t, ya, b, amp, [0, 0, 0]), ...col[j]]); };
  // Pull the head back as the jet starts. Compute the moving lip midpoint
  // once per frame. The first knots inherit it, the free end travels on.
  let lastTime, exhale, lipOffset;
  const lips = b => {
    const upper = apply(b.S, -0.86, -0.02);
    const lower = apply(b.J, ...jawOpen([-0.8, -0.06]).slice(0, 2));
    return placeHead([(upper[0]+lower[0])/2+0.06,(upper[1]+lower[1])/2,0], YAW3);
  };
  const rest = lips(bn(LIFT,JAW1));
  function jetPose(t) {
    if(t === lastTime) return;
    lastTime=t;
    const recoil=smooth((t-FIRE.jet)/1.1)*(1-smooth((t-2)/2.3));
    exhale=bn(LIFT+breath(t)+0.048*recoil,JAW1-0.085*smooth((t-3.5)/2.4));
    lipOffset=lips(exhale).map((v,i)=>v-rest[i]);
  }
  function flame(s,t,o){
    jetPose(t);
    fire.at(s,t,o);
    const grip=1-smooth(s.u/0.55);
    for(let i=0;i<3;i++) o[i]+=grip*lipOffset[i];
    return o;
  }
  const fireAt = (t) => fire.spec.map((s, k) => [...flame(s,t,[0,0,0]), ...fireCol[k]]);
  const parts = (pts, flame = null) => [part('kopf', pts.slice(0, B), { rigid: true }), part('feuer', flame ?? pts.slice(B))];
  const breath = (t) => 0.025 * smooth(t / 1.5) * Math.sin((t * TAU) / 4.2); // Atem: der Kopf hebt und senkt sich leicht
  const light = (j, ya, g = 0) => { const q = model.info[j]; return q.tag === 'pupille' ? Math.min(1.45, 1.15 + g) * nearK(q, ya) : Math.min(1, base[j] * (1 + 0.3 * g)) * nearK(q, ya); };
  const headView = [...at(0, YAW0, JAW0, 0, 1), ...at(0, YAW1, JAW0, 0, 1), ...at(0, YAW2, JAW1, LIFT, 1.6), ...at(2, YAW2, JAW1, LIFT, 1.6)].filter((_, i) => i % 2 === 0);
  const fireView = [...at(0, YAW3, JAW1, LIFT, 1).slice(0, B), ...[0.5, 2.9, 4.2, 6.8].flatMap((t) => fireAt(t))].filter((_, i) => i % 2 === 0);
  const ember = (j, t, k) => k * (0.88 + 0.22 * Math.sin((t * TAU) / 1.6 - 6 * fireU[j] + (model.wave[j]?.s ?? 0))); // Glut läuft die Mähne entlang
  return { beats: [
    { ...act(parts(at(0, YAW0, JAW0, 0, 0)), { caption: message('drache.aHeadAppears'), hold: 4, cloud: true, live: (b, j, t, o) => {
      headPose(model, j, t, YAW0, bn(breath(t), JAW0), smooth(t / 1.5), o);
      if (j >= B) { o[3] = reveal(fireU[j], t, 1.2, { delay: 2.2 }) * ember(j, t, 0.9); return; }
      const d = t / 2.6 - rank[j]; o[3] = light(j, YAW0) * (1 + 0.3 * Math.exp(-((d / (d < 0 ? 0.06 : 0.15)) ** 2)));
      if (model.tags[j] !== 'pupille') o[3] = Math.min(1, o[3]);
    } }), fitPts: headView },
    { ...act(parts(at(4, YAW0, JAW0, breath(4), 1)), { caption: message('drache.itTurnsToYou'), hold: TURN + 0.6, live: (b, j, t, o) => {
      const ya = lerp(YAW0, YAW1, smooth(t / TURN)); headPose(model, j, t + 4, ya, bn(breath(t + 4), JAW0), 1, o);
      o[3] = j >= B ? ember(j, t, 0.9) : light(j, ya, 0.2 * smooth(t / TURN));
    } }), fitPts: headView },
    { ...act(parts(at(8, YAW1, JAW0, breath(8), 1)), { caption: message('drache.opensItsMaw'), hold: INHALE + 0.7, live: (b, j, t, o) => {
      const u = smooth(t / INHALE), ya = lerp(YAW1, YAW2, u); headPose(model, j, t + 8, ya, bn(lerp(breath(t + 8), LIFT, u), lerp(JAW0, JAW1, smooth((t - 0.38) / (INHALE - 0.38)))), 1 + 0.6 * u, o);
      o[3] = j >= B ? ember(j, t, 0.9 + 0.3 * u) : light(j, ya, 0.25 + 0.3 * u);
    } }), fitPts: headView },
    // eigener Bildausschnitt: die Kamera zieht zurück, der Kopf rückt nach rechts, die Flamme füllt den halben Himmel
    { ...act(parts(at(0, YAW3, JAW1, LIFT, 1), fireAt(0)), { caption: message('drache.andBreathesFire'), hold: FIRE.hold, frame: 'feuer', live: (b, j, t, o) => {
      if (j < B) { jetPose(t); headPose(model, j, t, YAW3, exhale, 1 + 0.5 * smooth(t / 1.5), o); o[3] = light(j, YAW3, 0.55); return; }
      const s = fire.spec[j - B]; flame(s, t, o); o[3] = fire.light(s, t);
    } }), fitPts: fireView },
  ] };
}

