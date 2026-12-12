// Astronaut am Planetenhorizont — skulpturaler 3D-Weltraumspaziergang über einer leuchtenden Erdkrümmung (ab 500 Drohnen, CAP = 600).
// Gebaut als klares, offenes 3D-Linienskelett (kit.js) mit proportionaler Bogenlängen-Verteilung und voll
// artikuliertem hierarchischem Gelenk-Rigging: Schulter → Ellbogen → Handgelenk/Handschuh an beiden Armen,
// Hüfte → Knie → Knöchel/Raumstiefel an beiden Beinen sowie weiche Helm-Balance.
//
//   astronaut3d:    Schwereloses Treiben in weicher Achterbahn-Drift, seidenweich winkender Mehr-Gelenk-Arm,
//                   schimmerndes Goldvisier, Sicherheitsleine und Sternenfunkeln.
//   astronautStory: Durchgehende, nahtlose C∞-Schwerelosigkeits-Choreografie (0..16,6 s ohne Takt-Stopps):
//                   fließender 3/4-Raumspaziergang mit zeitversetztem Ellbogen- & Handschuh-Nachlauf,
//                   Goldvisier-Glanz und strahlender Orbital-Lichtwelle über den Planetenhorizont.
import { TAU, GOLD, WARM, ORANGE, CYAN, BLUE, DIAMOND, RED, mix, smooth, yaw, roll, pitch, sparkle, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 600;
const lerp = (a, b, u) => a + (b - a) * u;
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
// Bauplan & Gelenkpunkte: Astronaut im eigenen Körperrahmen (Mitte Brust/Taille nahe Ursprung, y oben, z zum Publikum)
// ---------------------------------------------------------------------------------------------------------------------
const HELMET = { c: [0, 0.56, 0.02], rx: 0.175, ry: 0.185, rz: 0.175 };
const J = {
  neck: [0, 0.39, 0.01],
  // Rechter winkender/greifender Arm (natürlich im Ellbogen vorgewinkelt statt starres Brett)
  shR: [0.20, 0.32, 0.01],
  elR: [0.43, 0.33, 0.06],
  wrR: [0.59, 0.54, 0.14],
  // Linker schwerelos balancierender Arm
  shL: [-0.20, 0.31, 0.01],
  elL: [-0.39, 0.16, 0.08],
  wrL: [-0.33, -0.05, 0.21],
  // Linkes & rechtes schwereloses Bein
  hipL: [-0.11, -0.10, 0.01],
  knL: [-0.23, -0.36, 0.14],
  ankL: [-0.14, -0.62, 0.05],
  hipR: [0.11, -0.10, 0.00],
  knR: [0.23, -0.36, -0.04],
  ankR: [0.33, -0.64, -0.12],
};

const TETHER_LOCAL = [-0.17, 0.03, -0.25]; // Anschluss am unteren linken PLSS-Rucksack
const TETHER_ANCHOR = [-1.42, -0.78, -0.26]; // Verankerung am linken Planetenhorizont
const FIGURE_BASE = [0.06, 0.34, 0.08]; // Grundposition klar schwebend über dem Planetenhorizont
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

/** Offene 3D-Gliedmaßenkontur: zwei saubere Außenlinien plus optionale Gelenk-/Manschettenringe. */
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
      pts: Array.from({ length: 14 }, (_, q) => {
        const a = (q / 14) * TAU;
        return add(spine[idx], add(mul(nn, Math.cos(a) * r), mul(bb, Math.sin(a) * r * 0.88)));
      }),
      closed: true,
    });
  }
  return out;
}

/** Gerades/sanft geschwungenes Segment zwischen zwei Gelenken (a → b) mit optionalem Bogen-Versatz midOff und Gelenkspalt [u0, u1]. */
function segSpine(a, b, midOff = [0, 0, 0], steps = 6, u0 = 0, u1 = 1) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const u = lerp(u0, u1, i / steps);
    const bulge = Math.sin(Math.PI * u);
    return [
      lerp(a[0], b[0], u) + midOff[0] * bulge,
      lerp(a[1], b[1], u) + midOff[1] * bulge,
      lerp(a[2], b[2], u) + midOff[2] * bulge,
    ];
  });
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

/** Körperteile mit getrennten Gelenk-Tags: Helm/Visier, Torso/PLSS, linker Arm (Ober-/Unterarm/Handschuh), beide Beine & Stiefel. */
function bodyParts() {
  const H = HELMET;
  const helmetOutline = {
    pts: Array.from({ length: 36 }, (_, i) => {
      const a = (i / 36) * TAU;
      return [H.c[0] + Math.cos(a) * H.rx, H.c[1] + Math.sin(a) * H.ry, H.c[2]];
    }),
    closed: true,
  };
  const helmetCrown = Array.from({ length: 18 }, (_, i) => {
    const a = lerp(0.56, Math.PI + 0.25, i / 17);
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
    [[-bx, 0.22, bz1], [bx, 0.22, bz1]],
    [[-0.11, by1, -0.24], [-0.13, by1 + 0.22, -0.26]],
  ];

  // Linker Arm (artikuliert in Oberarm → Ellbogen → Unterarm → Handschuh mit sauberem Gelenkspalt)
  const armLUpLines = limbLines(segSpine(J.shL, J.elL, [-0.02, 0.01, 0.01], 6, 0.04, 0.88), (u) => lerp(0.066, 0.056, u), []);
  const armLFoLines = limbLines(segSpine(J.elL, J.wrL, [-0.02, -0.01, 0.02], 6, 0.08, 0.96), (u) => lerp(0.055, 0.046, u), [0]);
  const gloveL = [
    [[-0.37, -0.06, 0.22], [-0.32, -0.15, 0.27], [-0.25, -0.11, 0.25], [-0.29, -0.03, 0.21]],
  ];

  // Beckenbrücke + artikulierte Beine (Oberschenkel → Knie → Unterschenkel → Raumstiefel)
  const pelvis = [
    [[-0.16, -0.05, 0.02], [-0.07, -0.15, 0.03], [0, -0.16, 0.03], [0.07, -0.15, 0.03], [0.16, -0.05, 0.02]],
  ];
  const legLUpLines = limbLines(segSpine(J.hipL, J.knL, [-0.02, 0.01, 0.02], 6, 0.04, 0.88), (u) => lerp(0.080, 0.068, u), []);
  const legLLoLines = limbLines(segSpine(J.knL, J.ankL, [-0.01, 0, 0.01], 6, 0.08, 0.96), (u) => lerp(0.066, 0.056, u), [0]);
  const bootL = [
    { pts: [[-0.20, -0.62, 0.03], [-0.22, -0.73, -0.01], [-0.02, -0.76, 0.16], [-0.04, -0.66, 0.14], [-0.09, -0.61, 0.07]], closed: true },
  ];

  const legRUpLines = limbLines(segSpine(J.hipR, J.knR, [0.015, 0, 0], 6, 0.04, 0.88), (u) => lerp(0.080, 0.068, u), []);
  const legRLoLines = limbLines(segSpine(J.knR, J.ankR, [0.01, 0, -0.01], 6, 0.08, 0.96), (u) => lerp(0.066, 0.056, u), [0]);
  const bootR = [
    { pts: [[0.27, -0.64, -0.14], [0.26, -0.75, -0.18], [0.46, -0.76, 0.00], [0.43, -0.66, -0.01], [0.38, -0.62, -0.09]], closed: true },
  ];

  return [
    curves('helmet', [helmetOutline, helmetCrown], { w: 0.92 }),
    curves('collar', [collar], { w: 0.90 }),
    curves('visor', [visorRim], { w: 1.08 }),
    curves('visorSheen', visorSheen, { w: 0.88 }),
    curves('suit', [torsoFace(0.11), torsoFace(-0.10), ...torsoDepth, ...pelvis], { w: 0.84 }),
    curves('armLUp', armLUpLines, { w: 0.84 }),
    curves('armLFo', armLFoLines, { w: 0.84 }),
    curves('gloveL', gloveL, { w: 0.88 }),
    curves('legLUp', legLUpLines, { w: 0.84 }),
    curves('legLLo', legLLoLines, { w: 0.84 }),
    curves('bootL', bootL, { w: 0.88 }),
    curves('legRUp', legRUpLines, { w: 0.84 }),
    curves('legRLo', legRLoLines, { w: 0.84 }),
    curves('bootR', bootR, { w: 0.88 }),
    curves('belt', [waistBelt], { w: 0.90 }),
    curves('dcm', [dcm], { w: 0.90 }),
    curves('plss', [plssBack, ...plssRails], { w: 0.82 }),
    spot('ledCyan', [-0.04, 0.18, 0.165], 1, 0.018),
    spot('ledAmber', [0.04, 0.18, 0.165], 1, 0.018),
    spot('antennaTip', [-0.13, by1 + 0.23, -0.26], 1, 0.018),
  ];
}

/** Rechter winkender/greifender Arm in 3 eigenständigen Gelenksegmenten: Oberarm → Ellbogen/Unterarm → Handschuh. */
function reachArmParts() {
  // Sauberer Gelenkspalt am Ellbogen verhindert jedes Einknicken oder Kreuzen der Konturlinien bei starker Beugung
  const upLines = limbLines(segSpine(J.shR, J.elR, [0.01, -0.012, 0.01], 6, 0.04, 0.86), (u) => lerp(0.066, 0.056, u), []);
  const foLines = limbLines(segSpine(J.elR, J.wrR, [0.012, -0.01, 0.012], 6, 0.08, 0.96), (u) => lerp(0.055, 0.045, u), [0]);
  // Offener Raumhandschuh mit Daumenkontur am Handgelenk J.wrR
  const glove = [
    [[0.55, 0.56, 0.14], [0.64, 0.69, 0.18], [0.71, 0.64, 0.18], [0.63, 0.52, 0.14]],
    [[0.56, 0.57, 0.14], [0.53, 0.64, 0.16]], // Daumen-Andeutung
  ];
  return [
    curves('armRUp', upLines, { w: 0.86 }),
    curves('armRFo', foLines, { w: 0.86 }),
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

/** Hierarchische Gelenk-Kinematik für alle Körperteile (Helm, linker Arm, beide Beine). */
function rigBodyPoint(p, tag, s, o) {
  o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
  if (tag === 'helmet' || tag === 'visor' || tag === 'visorSheen') {
    roll(o, s.headRoll, J.neck[0], J.neck[1]);
    yaw(o, s.headYaw, J.neck[0], J.neck[2]);
  } else if (tag === 'armLUp' || tag === 'armLFo' || tag === 'gloveL') {
    if (tag === 'gloveL') roll(o, s.wrL, J.wrL[0], J.wrL[1]);
    if (tag !== 'armLUp') roll(o, s.elL, J.elL[0], J.elL[1]);
    roll(o, s.shL, J.shL[0], J.shL[1]);
  } else if (tag === 'legLUp' || tag === 'legLLo' || tag === 'bootL') {
    if (tag === 'bootL') roll(o, s.ankL, J.ankL[0], J.ankL[1]);
    if (tag !== 'legLUp') roll(o, s.knL, J.knL[0], J.knL[1]);
    roll(o, s.hipL, J.hipL[0], J.hipL[1]);
  } else if (tag === 'legRUp' || tag === 'legRLo' || tag === 'bootR') {
    if (tag === 'bootR') roll(o, s.ankR, J.ankR[0], J.ankR[1]);
    if (tag !== 'legRUp') roll(o, s.knR, J.knR[0], J.knR[1]);
    roll(o, s.hipR, J.hipR[0], J.hipR[1]);
  }
  return o;
}

/** Hierarchische Gelenk-Kinematik für den rechten Arm (Handgelenk → Ellbogen → Schulter inkl. 3D-Tiefe). */
function rigRightArmPoint(p, tag, s, o) {
  o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
  if (tag === 'gloveR') roll(o, s.wrR, J.wrR[0], J.wrR[1]);
  if (tag !== 'armRUp') roll(o, s.elR, J.elR[0], J.elR[1]);
  roll(o, s.shR, J.shR[0], J.shR[1]);
  yaw(o, s.shYawR, J.shR[0], J.shR[2]);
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
  if (tag === 'helmet' || tag === 'collar') return DIAMOND;
  if (tag === 'belt') return mix(GOLD, WARM, 0.25);
  if (tag === 'dcm') return mix(CYAN, DIAMOND, 0.35);
  if (tag === 'ledCyan') return CYAN;
  if (tag === 'ledAmber') return ORANGE;
  if (tag === 'antennaTip') return RED;
  if (tag === 'plss') return mix(DIAMOND, BLUE, 0.24);
  if (tag === 'gloveL' || tag === 'bootL' || tag === 'bootR') return mix(GOLD, DIAMOND, 0.45);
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
  const tetherLen = 1.48;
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

/** Erzeugt den weichen C∞-Schwerelosigkeits-Gelenkzustand für gegebene Arm-, Bein- und Drift-Perioden. */
function zeroGState(t, { driftP, armP, legP, armAmp = 1.0 }) {
  const cy = (t * TAU) / driftP;
  const ap = (t * TAU) / armP;
  const lp = (t * TAU) / legP;
  return {
    // Sanfte Achterbahn-Schwerelosigkeitsdrift & 3/4-Visier-Schwenk
    dx: 0.065 * Math.sin(cy),
    dy: 0.015 + 0.068 * Math.sin(2 * cy - 0.55),
    tilt: -0.18 + 0.05 * Math.cos(cy - 0.35),
    yawAng: 0.28 + 0.24 * Math.sin(cy - 0.40),
    // Subtile Helm-Begleitung Richtung winkende Hand
    headRoll: 0.042 * Math.sin(ap - 0.55),
    headYaw: 0.075 * Math.sin(ap - 0.35),
    // Rechter Arm: geschmeidiges Schwerelosigkeits-Winken mit echtem Phasen-Nachlauf an Ellbogen & Handgelenk
    shR: 0.02 + 0.34 * armAmp * Math.sin(ap),
    elR: 0.12 + 0.40 * armAmp * Math.sin(ap - 0.85), // natürliche Beugung (~28°..80°), nie überstreckt
    wrR: 0.22 * armAmp * Math.sin(ap - 1.60),
    shYawR: 0.16 * armAmp * Math.sin(ap - 0.45),
    // Linker Arm: weiche Gegenbalance mit eigenem Ellbogen-Nachlauf
    shL: -0.17 * Math.sin(ap - 0.45),
    elL: -0.26 * Math.sin(ap - 1.30),
    wrL: -0.15 * Math.sin(ap - 2.00),
    // Beine: schwereloses Gegenpendeln mit sanfter Knie- und Stiefelbeugung
    hipL: 0.11 * Math.sin(lp),
    knL: 0.17 * Math.sin(lp - 0.85),
    ankL: 0.11 * Math.sin(lp - 1.55),
    hipR: -0.11 * Math.sin(lp + 0.45),
    knR: -0.17 * Math.sin(lp - 0.40),
    ankR: -0.11 * Math.sin(lp - 1.10),
    // Sicherheitsleine wogt sanft im Raum mit
    tdx: 0.040 * Math.sin(2 * cy + 0.55),
    tdy: 0.034 * Math.cos(2 * cy + 0.95),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Schwereloser Weltraumspaziergang über dem leuchtenden Horizont
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;

function astronaut3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const { mBody, mArm, mHor, tetherU, O_ARM, O_TET, O_HOR, O_STR, cols } = m;

  const anchorBuf = [0, 0, 0];
  let cachedT = NaN, cachedS = null;
  const ready = (t) => {
    if (t === cachedT) return;
    cachedT = t;
    cachedS = zeroGState(t, { driftP: 14.0, armP: 7.0, legP: 7.0, armAmp: 0.88 });
    anchorBuf[0] = TETHER_LOCAL[0]; anchorBuf[1] = TETHER_LOCAL[1]; anchorBuf[2] = TETHER_LOCAL[2];
    placeAstronaut(anchorBuf, cachedS.tilt, cachedS.yawAng, cachedS.dx, cachedS.dy);
  };

  const pose = (j, t, o) => {
    ready(t);
    const s = cachedS;
    if (j < O_ARM) {
      rigBodyPoint(mBody.pts[j], mBody.tags[j], s, o);
      placeAstronaut(o, s.tilt, s.yawAng, s.dx, s.dy);
    } else if (j < O_TET) {
      const idx = j - O_ARM;
      rigRightArmPoint(mArm.pts[idx], mArm.tags[idx], s, o);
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
      if (tag === 'visorSheen') return 1.24 + 0.36 * Math.exp(-((((p[0] + 0.14 - ((t * 0.14) % 0.44)) / 0.075) ** 2)));
      if (tag === 'visor') return 1.12 + 0.22 * Math.sin(t * 1.9 + p[0] * 7);
      if (tag === 'antennaTip') return (t % 2.2) < 0.35 ? 1.55 : 0.45;
      if (tag === 'ledCyan' || tag === 'ledAmber') return 1.15 + 0.35 * Math.sin(t * 3.0 + (tag === 'ledCyan' ? 0 : Math.PI));
      return 0.96;
    }
    if (j < O_TET) return 1.0 + 0.14 * Math.sin(t * 1.6);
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
  const fitPts = [0, 2.8, 5.6, 8.4, 11.2, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);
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
// 3D+ Story: Durchgehende, seidenweiche C∞-Schwerelosigkeits-Choreografie (ein nahtloser Akt über 16,6 s, 0 Takt-Stopps!)
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_STORY = 16.6;

function astronautStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const { mBody, mArm, mHor, tetherU, O_ARM, O_TET, O_HOR, O_STR, cols } = m;

  const anchorBuf = [0, 0, 0];
  let cachedT = NaN, cachedS = null;
  const ready = (T) => {
    if (T === cachedT) return;
    cachedT = T;
    // 3 volle Arm-Schwünge (5,533 s), 2 Bein-Zyklen (8,3 s), 1 weiche Achterbahn-Drift (16,6 s): butterweich bei 1×, 2× & 6×!
    cachedS = zeroGState(T, { driftP: HOLD_STORY, armP: HOLD_STORY / 3, legP: HOLD_STORY / 2, armAmp: 1.06 });
    anchorBuf[0] = TETHER_LOCAL[0]; anchorBuf[1] = TETHER_LOCAL[1]; anchorBuf[2] = TETHER_LOCAL[2];
    placeAstronaut(anchorBuf, cachedS.tilt, cachedS.yawAng, cachedS.dx, cachedS.dy);
  };

  const pose = (j, T, o) => {
    ready(T);
    const s = cachedS;
    if (j < O_ARM) {
      rigBodyPoint(mBody.pts[j], mBody.tags[j], s, o);
      placeAstronaut(o, s.tilt, s.yawAng, s.dx, s.dy);
    } else if (j < O_TET) {
      const idx = j - O_ARM;
      rigRightArmPoint(mArm.pts[idx], mArm.tags[idx], s, o);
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

  const light = (j, T) => {
    const visorGlint = 0.5 + 0.5 * Math.sin((T * TAU) / (HOLD_STORY / 2) - 0.7);
    if (j < O_ARM) {
      const tag = mBody.tags[j], p = mBody.pts[j];
      if (tag === 'visorSheen') {
        const sweep = Math.exp(-((((p[0] + 0.14 - (((T * 0.13) % 0.44 + 0.44) % 0.44)) / 0.08) ** 2)));
        return 1.12 + 0.36 * visorGlint + 0.28 * sweep;
      }
      if (tag === 'visor') return 1.06 + 0.28 * visorGlint;
      if (tag === 'antennaTip') return ((T % 2.0) + 2.0) % 2.0 < 0.35 ? 1.55 : 0.45;
      if (tag === 'ledCyan' || tag === 'ledAmber') return 1.12 + 0.36 * Math.sin(T * 3.0 + (tag === 'ledCyan' ? 0 : Math.PI));
      return 0.96;
    }
    if (j < O_TET) return 1.0 + 0.22 * (0.5 + 0.5 * Math.sin((T * TAU) / (HOLD_STORY / 3) - 0.8));
    if (j < O_HOR) {
      const u = tetherU[j - O_TET];
      const pulse = Math.exp(-((((u - (((T * 0.32) % 1.3 + 1.3) % 1.3 - 0.15)) / 0.11) ** 2)));
      return 0.9 + 0.55 * pulse;
    }
    if (j < O_STR) {
      const p = mHor.pts[j - O_HOR];
      // Fließende Orbital-Lichtwelle zieht kontinuierlich über den gesamten Planetenhorizont
      const cyc = (((T * 0.14) % 1) + 1) % 1;
      const sweepX = lerp(-1.95, 1.95, cyc);
      const wave = 0.64 * Math.exp(-(((p[0] - sweepX) / 0.42) ** 2));
      return 0.92 + wave;
    }
    return sparkle(j, T, 0.76, 1.50);
  };

  const at = (T) => Array.from({ length: k }, (_, j) => [...pose(j, T, [0, 0, 0]), ...cols[j]]);
  const lit0 = at(0);
  const rest = n > k ? reserve(n - k, lit0) : [];
  const fitPts = [0, 2.7, 5.5, 8.3, 11.1, 13.8, HOLD_STORY].flatMap((T) => at(T).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('koerper', lit0.slice(0, O_ARM), { rigid: true }),
    part('armR', lit0.slice(O_ARM, O_TET), { rigid: true }),
    part('leine', lit0.slice(O_TET, O_HOR), { rigid: true }),
    part('horizont', lit0.slice(O_HOR, O_STR), { rigid: true }),
    part('sterne', lit0.slice(O_STR), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Schwereloser Aufstieg vom Horizont, Spacewalk im Licht und Griff nach den Sternen',
        hold: HOLD_STORY,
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

export const builders = { astronaut3d, astronautStory };
