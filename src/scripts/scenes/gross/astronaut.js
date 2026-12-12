// Astronaut am Planetenhorizont — skulpturaler 3D-Weltraumspaziergang über einer leuchtenden Erdkrümmung (ab 500 Drohnen, CAP = 600).
// Gebaut als klares, offenes 3D-Linienskelett (kit.js) mit proportionaler Bogenlängen-Verteilung für gleichmäßige
// Drohnenabstände ohne Knubbel: gewölbter Helm mit reflektierendem goldenem Visier, konturierter Raumanzug mit
// Brustkonsole und 3D-Lebenserhaltungs-Rucksack (PLSS), artikulierte Schwerelosigkeits-Gliedmaßen mit Raumstiefeln,
// geschwungene Sicherheitsleine zum blau-türkisen Planetenhorizont und ferne Einzelsterne.
//
//   astronaut3d:    Schwereloses Treiben im 3/4-Schwenk, sanft winkender Arm, schimmerndes Goldvisier, Sternenfunkeln.
//   astronautStory: 3 Akte — Abstieg vom leuchtenden Horizont → schwereloser Raumspaziergang mit Visierglanz →
//                   Griff zu den Sternen, während ein Lichtband über den Horizont zieht.
import { TAU, GOLD, WARM, ORANGE, CYAN, BLUE, DIAMOND, RED, mix, smooth, yaw, roll, pitch, sparkle, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 600;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const L = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / L, a[1] / L, a[2] / L]; };

const lineLen = (l) => {
  const pts = Array.isArray(l) ? l : l.pts;
  const closed = !Array.isArray(l) && l.closed;
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], (pts[i][2] || 0) - (pts[i - 1][2] || 0));
  if (closed && pts.length > 1) L += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1], (pts[0][2] || 0) - (pts[pts.length - 1][2] || 0));
  return L;
};
const partsLen = (parts) => parts.reduce((s, p) => s + (p.lines ? p.lines.reduce((a, l) => a + lineLen(l) * (p.w ?? 1), 0) : 0), 0);

// ---------------------------------------------------------------------------------------------------------------------
// Bauplan: Astronaut im eigenen Körperrahmen (Mitte Brust/Taille nahe Ursprung, y oben, z zum Publikum)
// ---------------------------------------------------------------------------------------------------------------------
const HELMET = { c: [0, 0.56, 0.02], rx: 0.175, ry: 0.185, rz: 0.175 };
const SH_R = [0.20, 0.32, 0.01]; // rechtes Schultergelenk für den greifenden Arm
const TETHER_LOCAL = [-0.17, 0.03, -0.25]; // Anschluss am unteren linken PLSS-Rucksack
const TETHER_ANCHOR = [-1.42, -0.78, -0.26]; // Verankerung am linken Planetenhorizont
const FIGURE_BASE = [0.07, 0.21, 0.08]; // Grundposition der Figur klar über dem Horizont
const FIGURE_SCALE = 1.00;

const PLANET = { c: [0.02, -4.84, -0.34], r: 4.22 }; // weiter, schlanker Horizont in y ∈ [-0,86, -0,62]

// 9 feine, weit verteilte Einzelsterne im dunklen Nachthimmel rund um den Astronauten
const STARS = [
  [-1.42, 0.74, -0.44],
  [-1.08, 0.42, -0.48],
  [-0.78, 0.80, -0.42],
  [-1.36, -0.02, -0.46],
  [-0.58, 0.24, -0.50],
  [0.86, 0.82, -0.42],
  [1.36, 0.66, -0.45],
  [1.46, 0.18, -0.48],
  [1.14, -0.24, -0.46],
];

/** Offene 3D-Gliedmaßenkontur: zwei saubere Außenlinien plus wenige Gelenk-/Manschettenringe (kein dichter Schlauch). */
function limbLines(spine, rAt, cuffIdx = []) {
  const n = spine.length;
  const dirs = spine.map((_, i) => {
    const a = spine[Math.max(0, i - 1)];
    const b = spine[Math.min(n - 1, i + 1)];
    return norm(sub(b, a));
  });
  const frameAt = (d) => {
    let nn = cross([0, 0, 1], d);
    if (Math.hypot(nn[0], nn[1], nn[2]) < 1e-4) nn = [1, 0, 0];
    nn = norm(nn);
    const bb = norm(cross(d, nn));
    return [nn, bb];
  };
  const sideA = [], sideB = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const r = rAt(u);
    const [nn] = frameAt(dirs[i]);
    sideA.push(add(spine[i], mul(nn, r)));
    sideB.push(add(spine[i], mul(nn, -r)));
  }
  const out = [sideA, sideB];
  for (const idx of cuffIdx) {
    const u = idx / (n - 1);
    const r = rAt(u);
    const [nn, bb] = frameAt(dirs[idx]);
    out.push({
      pts: Array.from({ length: 16 }, (_, q) => {
        const a = (q / 16) * TAU;
        return add(spine[idx], add(mul(nn, Math.cos(a) * r), mul(bb, Math.sin(a) * r * 0.88)));
      }),
      closed: true,
    });
  }
  return out;
}

/** Gerundete Polylinie aus Stützpunkten per Catmull-Rom-ähnlicher Quadrat-Glättung. */
function smoothCurve(pts, steps = 16) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (pts.length - 1);
    const seg = Math.min(pts.length - 2, Math.floor(t));
    const u = t - seg;
    const p0 = pts[Math.max(0, seg - 1)];
    const p1 = pts[seg];
    const p2 = pts[seg + 1];
    const p3 = pts[Math.min(pts.length - 1, seg + 2)];
    const u2 = u * u, u3 = u2 * u;
    const c = (k) => 0.5 * (
      2 * p1[k]
      + (-p0[k] + p2[k]) * u
      + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2
      + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3
    );
    out.push([c(0), c(1), c(2)]);
  }
  return out;
}

/** Punkt auf der gewölbten Vorderseite des Visiers (u ∈ [-1, 1] Breite, v ∈ [-1, 1] Höhe). */
function visorPt(u, v, lift = 0.014) {
  const az = u * 0.72;
  const el = 0.04 + v * 0.44;
  const rx = HELMET.rx + lift, ry = HELMET.ry + lift, rz = HELMET.rz + lift;
  return [
    HELMET.c[0] + rx * Math.cos(el) * Math.sin(az),
    HELMET.c[1] + ry * Math.sin(el),
    HELMET.c[2] + rz * Math.cos(el) * Math.cos(az),
  ];
}

/** Körperteile ohne rechten greifenden Arm: Helm, goldenes Visier, Torso, Brustkonsole, PLSS-Rucksack, linker Arm, Beine & Stiefel. */
function bodyParts() {
  const H = HELMET;
  // Helm: äußere Silhouette, oberer/hinterer Scheitelbogen (lässt das Visier frei!), Kragenring
  const helmetOutline = {
    pts: Array.from({ length: 36 }, (_, i) => {
      const a = (i / 36) * TAU;
      return [H.c[0] + Math.cos(a) * H.rx, H.c[1] + Math.sin(a) * H.ry, H.c[2]];
    }),
    closed: true,
  };
  const helmetCrown = Array.from({ length: 18 }, (_, i) => {
    const a = lerp(0.56, Math.PI + 0.25, i / 17); // vom oberen Visierrand über den Scheitel nach hinten
    return [H.c[0], H.c[1] + Math.sin(a) * H.ry, H.c[2] + Math.cos(a) * H.rz];
  });
  const collar = {
    pts: Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * TAU;
      return [H.c[0] + Math.cos(a) * 0.132, 0.39, H.c[2] + Math.sin(a) * 0.125];
    }),
    closed: true,
  };

  // Goldenes gewölbtes Visier: abgerundeter Umriss + zwei schräge Glanzlinien auf der Kuppel
  const visorRim = {
    pts: Array.from({ length: 32 }, (_, i) => {
      const a = (i / 32) * TAU;
      const cu = Math.cos(a), sv = Math.sin(a);
      // Superellipse (n = 3.2) für klassische abgerundete Astronauten-Visierform
      const u = Math.sign(cu) * Math.pow(Math.abs(cu), 0.65);
      const v = Math.sign(sv) * Math.pow(Math.abs(sv), 0.65);
      return visorPt(u, v, 0.015);
    }),
    closed: true,
  };
  const visorSheen = [
    Array.from({ length: 9 }, (_, i) => {
      const q = i / 8;
      return visorPt(lerp(-0.58, 0.22, q), lerp(0.52, -0.22, q), 0.02);
    }),
    Array.from({ length: 7 }, (_, i) => {
      const q = i / 6;
      return visorPt(lerp(-0.18, 0.56, q), lerp(0.56, -0.08, q), 0.02);
    }),
  ];

  // Konturierter Raumanzug-Torso (offener 3D-Rahmen aus Vorder-/Rückkontur, Schulterstegen und Gürtelring)
  const torsoFace = (z) => ({
    pts: [
      [-0.12, 0.39, z], [-0.21, 0.35, z], [-0.20, 0.14, z], [-0.16, -0.05, z],
      [0.16, -0.05, z], [0.20, 0.14, z], [0.21, 0.35, z], [0.12, 0.39, z],
    ],
    closed: true,
  });
  const torsoDepth = [
    [[-0.21, 0.35, 0.11], [-0.20, 0.35, -0.10]],
    [[0.21, 0.35, 0.11], [0.20, 0.35, -0.10]],
    [[-0.16, -0.05, 0.11], [-0.16, -0.05, -0.10]],
    [[0.16, -0.05, 0.11], [0.16, -0.05, -0.10]],
  ];
  const waistBelt = {
    pts: Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * TAU;
      return [Math.cos(a) * 0.172, -0.05, 0.005 + Math.sin(a) * 0.118];
    }),
    closed: true,
  };
  // Brust-Kontrollmodul (DCM) auf der Anzug-Vorderseite
  const dcm = {
    pts: [[-0.085, 0.24, 0.155], [0.085, 0.24, 0.155], [0.085, 0.10, 0.155], [-0.085, 0.10, 0.155]],
    closed: true,
  };

  // 3D-PLSS-Lebenserhaltungsrucksack klar nach hinten (-z) versetzt + kleine Funkantenne
  const bx = 0.165, by0 = 0.00, by1 = 0.43, bz0 = -0.11, bz1 = -0.31;
  const plssBack = {
    pts: [[-bx, by0, bz1], [bx, by0, bz1], [bx, by1, bz1], [-bx, by1, bz1]],
    closed: true,
  };
  const plssRails = [
    [[-bx, by0, bz0], [-bx, by0, bz1]],
    [[bx, by0, bz0], [bx, by0, bz1]],
    [[bx, by1, bz0], [bx, by1, bz1]],
    [[-bx, by1, bz0], [-bx, by1, bz1]],
    [[-bx, 0.22, bz1], [bx, 0.22, bz1]], // Rucksack-Querband
    [[-0.11, by1, -0.24], [-0.13, by1 + 0.22, -0.26]], // Funkantenne
  ];

  // Linker Arm (entspannte Schwerelosigkeits-Balance nach links unten-vorn)
  const armLSpine = smoothCurve([
    [-0.20, 0.31, 0.01],
    [-0.36, 0.20, 0.05],
    [-0.43, 0.09, 0.11],
    [-0.34, -0.05, 0.23],
  ], 12);
  const armLLines = limbLines(armLSpine, (u) => lerp(0.068, 0.050, u), [6]);
  // Entspannter linker Handschuh
  const gloveL = [
    [[-0.38, -0.06, 0.24], [-0.33, -0.15, 0.29], [-0.26, -0.11, 0.27], [-0.30, -0.03, 0.23]],
  ];

  // Beckenbrücke + linkes (angewinkeltes) und rechtes (leicht gestrecktes) Bein im Schwebeschritt
  const pelvis = [
    [[-0.16, -0.05, 0.02], [-0.07, -0.15, 0.03], [0, -0.16, 0.03], [0.07, -0.15, 0.03], [0.16, -0.05, 0.02]],
  ];
  const legLSpine = smoothCurve([
    [-0.11, -0.10, 0.01],
    [-0.21, -0.26, 0.11],
    [-0.23, -0.39, 0.16],
    [-0.14, -0.63, 0.05],
  ], 14);
  const legLLines = limbLines(legLSpine, (u) => lerp(0.082, 0.060, u), [7]);
  // Markanter Raumstiefel links
  const bootL = [
    { pts: [[-0.20, -0.63, 0.03], [-0.22, -0.74, -0.01], [-0.02, -0.77, 0.16], [-0.04, -0.67, 0.14], [-0.09, -0.62, 0.07]], closed: true },
  ];

  const legRSpine = smoothCurve([
    [0.11, -0.10, 0.00],
    [0.20, -0.27, -0.02],
    [0.26, -0.42, -0.05],
    [0.34, -0.66, -0.13],
  ], 14);
  const legRLines = limbLines(legRSpine, (u) => lerp(0.082, 0.060, u), [7]);
  // Markanter Raumstiefel rechts
  const bootR = [
    { pts: [[0.28, -0.66, -0.15], [0.27, -0.77, -0.19], [0.47, -0.78, -0.01], [0.44, -0.68, -0.02], [0.39, -0.64, -0.10]], closed: true },
  ];

  return [
    curves('helmet', [helmetOutline, helmetCrown, collar], { w: 0.92 }),
    curves('visor', [visorRim], { w: 1.08 }),
    curves('visorSheen', visorSheen, { w: 0.88 }),
    curves('suit', [torsoFace(0.11), torsoFace(-0.10), ...torsoDepth, ...armLLines, ...pelvis, ...legLLines, ...legRLines], { w: 0.84 }),
    curves('belt', [waistBelt], { w: 0.90 }),
    curves('dcm', [dcm], { w: 0.90 }),
    curves('plss', [plssBack, ...plssRails], { w: 0.82 }),
    curves('boot', [...gloveL, ...bootL, ...bootR], { w: 0.88 }),
    spot('ledCyan', [-0.04, 0.18, 0.165], 1, 0.018),
    spot('ledAmber', [0.04, 0.18, 0.165], 1, 0.018),
    spot('antennaTip', [-0.13, by1 + 0.23, -0.26], 1, 0.018),
  ];
}

/** Rechter greifender Arm als eigenes artikuliertes Teil um das Schultergelenk SH_R. */
function reachArmParts() {
  const spine = smoothCurve([
    SH_R,
    [0.37, 0.38, 0.05],
    [0.50, 0.48, 0.10],
    [0.70, 0.72, 0.17],
  ], 12);
  const armLines = limbLines(spine, (u) => lerp(0.068, 0.050, u), [6]);
  // Offener Raumhandschuh, grüßend/greifend nach oben-außen gestreckt
  const glove = [
    [[0.66, 0.74, 0.17], [0.76, 0.86, 0.21], [0.83, 0.80, 0.21], [0.74, 0.69, 0.17]],
  ];
  return [
    curves('armR', armLines, { w: 0.86 }),
    curves('gloveR', glove, { w: 0.90 }),
  ];
}

/** Minimalistischer, weiter blau-türkiser Planetenhorizont im unteren Bühnenbereich. */
function horizonParts() {
  const { c, r } = PLANET;
  const arc = (R, span, dz = 0, k = 64) => Array.from({ length: k + 1 }, (_, i) => {
    const a = Math.PI / 2 - span + (2 * span * i) / k;
    return [c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, c[2] + dz];
  });
  return [
    curves('atmo', [arc(r + 0.11, 0.35, -0.02, 56)], { w: 1.05 }),
    curves('limb', [arc(r, 0.385, 0, 72)], { w: 1.32 }),
    curves('planet', [arc(r - 0.13, 0.34, 0.08, 52)], { w: 0.98 }),
  ];
}

/** Kubische Bézier-Sicherheitsleine zwischen Rucksackanschluss p0 und Horizontanker p3. */
function tetherPoint(u, p0, p3, driftX, driftY, o) {
  const p1 = [lerp(p0[0], p3[0], 0.34) - 0.18 + driftX, lerp(p0[1], p3[1], 0.24) - 0.24 + driftY, lerp(p0[2], p3[2], 0.38) - 0.06];
  const p2 = [lerp(p0[0], p3[0], 0.70) - 0.06 - driftX * 0.5, lerp(p0[1], p3[1], 0.78) + 0.14 + driftY * 0.6, lerp(p0[2], p3[2], 0.72)];
  const v = 1 - u, v2 = v * v, v3 = v2 * v, u2 = u * u, u3 = u2 * u;
  o[0] = v3 * p0[0] + 3 * v2 * u * p1[0] + 3 * v * u2 * p2[0] + u3 * p3[0];
  o[1] = v3 * p0[1] + 3 * v2 * u * p1[1] + 3 * v * u2 * p2[1] + u3 * p3[1];
  o[2] = v3 * p0[2] + 3 * v2 * u * p1[2] + 3 * v * u2 * p2[2] + u3 * p3[2];
  return o;
}

/** Transformiert einen lokalen Astronautenpunkt in die Bühnenkoordinaten. */
function placeAstronaut(o, tilt, yawAng, dx, dy) {
  o[0] *= FIGURE_SCALE;
  o[1] *= FIGURE_SCALE;
  o[2] *= FIGURE_SCALE;
  roll(o, tilt);
  yaw(o, yawAng);
  pitch(o, 0.10);
  o[0] += FIGURE_BASE[0] + dx;
  o[1] += FIGURE_BASE[1] + dy;
  o[2] += FIGURE_BASE[2];
  return o;
}

function bodyColor(tag, p) {
  if (tag === 'visor') return mix(GOLD, ORANGE, 0.34);
  if (tag === 'visorSheen') return GOLD;
  if (tag === 'helmet') return DIAMOND;
  if (tag === 'belt') return mix(GOLD, WARM, 0.25);
  if (tag === 'dcm') return mix(CYAN, DIAMOND, 0.35);
  if (tag === 'ledCyan') return CYAN;
  if (tag === 'ledAmber') return ORANGE;
  if (tag === 'antennaTip') return RED;
  if (tag === 'plss') return mix(DIAMOND, BLUE, 0.24);
  if (tag === 'boot') return mix(GOLD, DIAMOND, 0.45);
  return mix(DIAMOND, WARM, 0.28 + 0.2 * smooth((p[1] + 0.6) / 1.1));
}

function horizonColor(tag) {
  if (tag === 'atmo') return mix(DIAMOND, CYAN, 0.45);
  if (tag === 'limb') return mix(CYAN, BLUE, 0.32);
  return mix(BLUE, CYAN, 0.24);
}

/** Baut das komplette Astronauten-Modell mit exakter bogenlängenproportionaler Verteilung auf k Drohnen. */
function buildModel(k) {
  const bParts = bodyParts();
  const aParts = reachArmParts();
  const hParts = horizonParts();
  const nStars = STARS.length;
  const tetherLen = 1.48; // reale Bézier-Bogenlänge der Sicherheitsleine
  const [nBody, nArm, nTether, nHor] = share(k - nStars, [partsLen(bParts) * FIGURE_SCALE, partsLen(aParts) * FIGURE_SCALE, tetherLen, partsLen(hParts)]);

  const mBody = assemble(bParts, nBody);
  const mArm = assemble(aParts, nArm);
  const mHor = assemble(hParts, nHor);
  const tetherU = Array.from({ length: nTether }, (_, i) => (i + 0.5) / Math.max(1, nTether));

  const O_ARM = nBody;
  const O_TET = O_ARM + nArm;
  const O_HOR = O_TET + nTether;
  const O_STR = O_HOR + nHor;

  const cols = [
    ...mBody.pts.map((p, i) => bodyColor(mBody.tags[i], p)),
    ...mArm.pts.map((_, i) => (mArm.tags[i] === 'gloveR' ? mix(GOLD, DIAMOND, 0.42) : mix(DIAMOND, WARM, 0.32))),
    ...tetherU.map((u) => mix(GOLD, CYAN, u * 0.48)),
    ...mHor.pts.map((_, i) => horizonColor(mHor.tags[i])),
    ...STARS.map((_, i) => (i % 3 === 0 ? GOLD : i % 3 === 1 ? DIAMOND : WARM)),
  ];

  return { mBody, mArm, mHor, tetherU, O_ARM, O_TET, O_HOR, O_STR, cols };
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Schwereloser Weltraumspaziergang über dem leuchtenden Horizont
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;

function astronaut3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const { mBody, mArm, mHor, tetherU, O_ARM, O_TET, O_HOR, O_STR, cols } = m;

  // Rein periodische, ruhige Schwerelosigkeitsbewegung (ohne Anfangsknick → 0 Finten!)
  const bodyState = (t) => ({
    tilt: -0.22 + 0.035 * Math.sin((t * TAU) / 11),
    yawAng: 0.34 + 0.24 * Math.sin((t * TAU) / 16),
    dx: 0.03 * Math.sin((t * TAU) / 13),
    dy: 0.045 * Math.sin((t * TAU) / 8),
    armAng: 0.13 * Math.sin((t * TAU) / 8 - 0.55),
    tdx: 0.035 * Math.sin((t * TAU) / 9 + 0.6),
    tdy: 0.032 * Math.sin((t * TAU) / 7.5 + 1.4),
  });

  const anchorBuf = [0, 0, 0];
  let cachedT = NaN, cachedS = null;
  const ready = (t) => {
    if (t === cachedT) return;
    cachedT = t;
    cachedS = bodyState(t);
    anchorBuf[0] = TETHER_LOCAL[0]; anchorBuf[1] = TETHER_LOCAL[1]; anchorBuf[2] = TETHER_LOCAL[2];
    placeAstronaut(anchorBuf, cachedS.tilt, cachedS.yawAng, cachedS.dx, cachedS.dy);
  };

  const pose = (j, t, o) => {
    ready(t);
    const s = cachedS;
    if (j < O_ARM) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      placeAstronaut(o, s.tilt, s.yawAng, s.dx, s.dy);
    } else if (j < O_TET) {
      const p = mArm.pts[j - O_ARM];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, s.armAng, SH_R[0], SH_R[1]);
      placeAstronaut(o, s.tilt, s.yawAng, s.dx, s.dy);
    } else if (j < O_HOR) {
      tetherPoint(tetherU[j - O_TET], anchorBuf, TETHER_ANCHOR, s.tdx, s.tdy, o);
    } else if (j < O_STR) {
      const p = mHor.pts[j - O_HOR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else {
      const p = STARS[j - O_STR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    }
    return o;
  };

  const light = (j, t) => {
    if (j < O_ARM) {
      const tag = mBody.tags[j], p = mBody.pts[j];
      if (tag === 'visorSheen') return 1.28 + 0.38 * Math.exp(-((((p[0] + 0.14 - ((t * 0.14) % 0.44)) / 0.075) ** 2)));
      if (tag === 'visor') return 1.14 + 0.24 * Math.sin(t * 1.9 + p[0] * 7);
      if (tag === 'antennaTip') return (t % 2.2) < 0.35 ? 1.55 : 0.45;
      if (tag === 'ledCyan' || tag === 'ledAmber') return 1.15 + 0.35 * Math.sin(t * 3.0 + (tag === 'ledCyan' ? 0 : Math.PI));
      return 0.98;
    }
    if (j < O_TET) return 1.02 + 0.15 * Math.sin(t * 1.6);
    if (j < O_HOR) {
      const u = tetherU[j - O_TET];
      const pulse = Math.exp(-((((u - ((t * 0.32) % 1.4 - 0.2)) / 0.11) ** 2)));
      return 0.9 + 0.55 * pulse;
    }
    if (j < O_STR) {
      const p = mHor.pts[j - O_HOR];
      const wave = Math.exp(-((((p[0] + 1.8 - ((t * 0.55) % 4.0)) / 0.42) ** 2)));
      return 0.92 + 0.45 * wave;
    }
    return sparkle(j, t, 0.72, 1.48);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.5, 7.0, 10.5, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);
  const parts = [
    part('koerper', litPts.slice(0, O_ARM), { rigid: true }),
    part('armR', litPts.slice(O_ARM, O_TET), { rigid: true }),
    part('leine', litPts.slice(O_TET, O_HOR), { rigid: true }),
    part('horizont', litPts.slice(O_HOR, O_STR), { rigid: true }),
    part('sterne', litPts.slice(O_STR), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Astronaut im schwerelosen Weltraumspaziergang',
        hold: HOLD_3D,
        live: (b, j, t, o) => {
          if (j >= k) { o[3] = 0; return; }
          pose(j, t, o);
          o[3] = light(j, t);
        },
      }),
      fitPts,
      drones: k,
      shimmer: false,
    }],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D+ Story (3 Akte): Abstieg vom Horizont → schwereloser Raumspaziergang mit Visierglanz → Griff zu den Sternen
// ---------------------------------------------------------------------------------------------------------------------
const ACT = [0, 5.2, 10.6, 16.6];

function astronautStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const { mBody, mArm, mHor, tetherU, O_ARM, O_TET, O_HOR, O_STR, cols } = m;

  // Streng monotone Kinematik über alle 3 Akte (keine Umkehrbewegung, nahtlose Übergänge zwischen den Akten → 0 Finten!)
  const storyState = (T) => {
    const lift = ease((T - 0.3) / 4.5); // Akt 0: sanftes Abheben vom Planetenhorizont
    const turn = ease((T - 5.5) / 4.6); // Akt 1: stolzer 3/4-Schwenk in den freien Raum
    const reach = ease((T - 10.9) / 4.4); // Akt 2: greifender Arm hebt sich zu den Sternen
    return {
      tilt: lerp(-0.08, -0.24, lift),
      yawAng: lerp(0.10, 0.44, turn) + 0.14 * reach,
      dx: lerp(-0.04, 0.04, lift),
      dy: lerp(-0.16, 0.05, lift) + 0.03 * turn,
      armAng: lerp(-0.14, 0.26, reach),
    };
  };

  const anchorBuf = [0, 0, 0];
  let cachedT = NaN, cachedS = null;
  const ready = (T) => {
    if (T === cachedT) return;
    cachedT = T;
    cachedS = storyState(T);
    anchorBuf[0] = TETHER_LOCAL[0]; anchorBuf[1] = TETHER_LOCAL[1]; anchorBuf[2] = TETHER_LOCAL[2];
    placeAstronaut(anchorBuf, cachedS.tilt, cachedS.yawAng, cachedS.dx, cachedS.dy);
  };

  const pose = (j, T, o) => {
    ready(T);
    const s = cachedS;
    if (j < O_ARM) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      placeAstronaut(o, s.tilt, s.yawAng, s.dx, s.dy);
    } else if (j < O_TET) {
      const p = mArm.pts[j - O_ARM];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, s.armAng, SH_R[0], SH_R[1]);
      placeAstronaut(o, s.tilt, s.yawAng, s.dx, s.dy);
    } else if (j < O_HOR) {
      tetherPoint(tetherU[j - O_TET], anchorBuf, TETHER_ANCHOR, 0, 0, o);
    } else if (j < O_STR) {
      const p = mHor.pts[j - O_HOR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else {
      const p = STARS[j - O_STR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    }
    return o;
  };

  const light = (j, T) => {
    const visorGlint = Math.exp(-((((T - 7.8) / 1.4) ** 2)));
    const finale = smooth((T - ACT[2]) / 1.2);
    if (j < O_ARM) {
      const tag = mBody.tags[j], p = mBody.pts[j];
      if (tag === 'visorSheen') {
        const sweep = Math.exp(-((((p[0] + 0.14 - (((T - 5.2) * 0.12) % 0.44)) / 0.08) ** 2)));
        return 1.08 + 0.55 * visorGlint + 0.3 * sweep;
      }
      if (tag === 'visor') return 1.05 + 0.42 * visorGlint;
      if (tag === 'antennaTip') return (T % 2.0) < 0.35 ? 1.55 : 0.45;
      if (tag === 'ledCyan' || tag === 'ledAmber') return 1.1 + 0.4 * Math.sin(T * 3.0 + (tag === 'ledCyan' ? 0 : Math.PI));
      return 0.96 + 0.12 * smooth(T / 2.2);
    }
    if (j < O_TET) return 1.0 + 0.35 * finale;
    if (j < O_HOR) {
      const u = tetherU[j - O_TET];
      const pulse = Math.exp(-((((u - ((T * 0.34) % 1.3 - 0.15)) / 0.11) ** 2)));
      return 0.9 + 0.58 * pulse;
    }
    if (j < O_STR) {
      const p = mHor.pts[j - O_HOR];
      // Im 3. Akt fegt eine strahlende Orbital-Lichtwelle über den gesamten Horizont
      const sweepX = lerp(-1.85, 1.85, smooth((T - ACT[2] - 0.2) / 4.8));
      const wave = finale * 0.72 * Math.exp(-(((p[0] - sweepX) / 0.38) ** 2));
      return 0.92 + 0.22 * smooth((ACT[1] - T) / 1.5) + wave;
    }
    return (0.78 + 0.45 * finale) * sparkle(j, T, 0.72, 1.45);
  };

  const at = (T) => Array.from({ length: k }, (_, j) => [...pose(j, T, [0, 0, 0]), ...cols[j]]);
  const lit0 = at(0);
  const rest = n > k ? reserve(n - k, lit0) : [];
  const fitPts = [0, 2.6, 5.2, 8.0, 10.6, 13.6, ACT[3]].flatMap((T) => at(T).map((p) => p.slice(0, 3))).filter((_, i) => i % 3 === 0);

  const captions = [
    caption || 'Abheben vom leuchtenden Planetenhorizont',
    'Schwereloser Weltraumspaziergang im goldenen Visierglanz',
    'Griff zu den Sternen über dem leuchtenden Horizont',
  ];

  const makeParts = (lit) => [
    part('koerper', lit.slice(0, O_ARM), { rigid: true }),
    part('armR', lit.slice(O_ARM, O_TET), { rigid: true }),
    part('leine', lit.slice(O_TET, O_HOR), { rigid: true }),
    part('horizont', lit.slice(O_HOR, O_STR), { rigid: true }),
    part('sterne', lit.slice(O_STR), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: captions.map((cap, a) => ({
      ...act(makeParts(a === 0 ? lit0 : at(ACT[a])), {
        caption: cap,
        hold: ACT[a + 1] - ACT[a],
        live: (b, j, t, o) => {
          if (j >= k) { o[3] = 0; return; }
          const T = ACT[a] + t;
          pose(j, T, o);
          o[3] = light(j, T);
        },
      }),
      fitPts,
      drones: k,
      shimmer: false,
    })),
  };
}

export const builders = { astronaut3d, astronautStory };
