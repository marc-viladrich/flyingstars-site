// Großes Motiv: Springender 3D-Buckelwal über dem Ozean (3D und 3D+, ab 500 Drohnen, CAP = 620).
// Monumentales, offenes 3D-Linienskelett (kit.js) im dynamischen 3/4-Profil: geschwungener Rücken mit
// charakteristischem Buckel, weiter gefurchter Kehlbauch mit drei klar getrennten Bauchfalten in Cyan/Diamant
// im Kontrast zum tiefblauen/violetten Rücken, zwei lange schwingenartige Brustflossen mit leicht gewellter
// Vorderkante in echter 3D-Tiefe, kraftvoll gespreizte gekerbte Schwanzfluke, zwei ruhige Ozeanwellen und
// feine Fontänen-Tropfenbögen.
//
//   whale3d:    Ruhiges, majestätisches Gleiten im 3/4-Schwenk; Brustflossen und Fluke ziehen sanfte Bögen,
//     biolumineszente Cyan-Lichtwellen laufen von der Schnauze bis zur Fluke.
//   whaleStory: Drei Akte — Auftauchen aus dem Meer → gewaltiger Sprungbogen mit weit geöffneten Flossen
//     und Fontäne → majestätisches Abtauchen mit hoch aufgerichteter Fluke im Lichtschimmer.
import { TAU, BLUE, VIOLET, CYAN, DIAMOND, WARM, mix, smooth, yaw, roll, pitch, chase, sparkle, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 620;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

/** Kubische Bézierkurve in 3D, gleichmäßig in k Punkten abgetastet. */
function bezCurve(ctrl, k = 28) {
  return Array.from({ length: k }, (_, i) => {
    const u = i / (k - 1), v = 1 - u;
    return [0, 1, 2].map((c) => (
      v * v * v * ctrl[0][c]
      + 3 * v * v * u * ctrl[1][c]
      + 3 * v * u * u * ctrl[2][c]
      + u * u * u * ctrl[3][c]
    ));
  });
}

const lineLen = (pts) => {
  let L = 0;
  for (let i = 1; i < pts.length; i++) {
    L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], (pts[i][2] || 0) - (pts[i - 1][2] || 0));
  }
  return L;
};

const partsLen = (parts) => parts.reduce((sum, p) => {
  if (!p.lines) return sum;
  return sum + p.lines.reduce((a, l) => {
    const pts = l.closed ? [...l.pts, l.pts[0]] : l.pts;
    return a + lineLen(pts) * (p.w ?? 1);
  }, 0);
}, 0);

// ---------------------------------------------------------------------------------------------------------------------
// Anatomisches 3D-Skelett des Buckelwals (Blick nach +x, gewölbter Sprungbogen)
// ---------------------------------------------------------------------------------------------------------------------
const FIN_PIVOT_NEAR = [0.46, 0.20, 0.21];
const FIN_PIVOT_FAR = [0.48, 0.24, -0.19];
const FLUKE_PIVOT = [-1.08, -0.12, -0.06];

/** Körper: Rückenlinie mit Buckel, Unterkiefer & Kehlbauch, 3 weite Bauchfalten, 2 Flanken, 2 schlanke Rippen, Augen. */
function bodyParts() {
  // 1. Geschwungener Rücken: markante Schnauze (Rostrum) → Blasloch → breiter Rücken → charakteristischer Buckel → Schwanzstiel
  const dorsalFront = bezCurve([
    [1.34, 0.44, 0.02],
    [1.00, 0.70, 0.02],
    [0.34, 0.74, 0.00],
    [-0.24, 0.48, -0.02],
  ], 30);
  // Kleiner charakteristischer Buckel (Dorsal-Finne) + abfallender Schwanzstiel
  const dorsalRear = [
    [-0.24, 0.48, -0.02],
    [-0.36, 0.45, -0.025],
    [-0.45, 0.53, -0.03], // Buckelspitze
    [-0.51, 0.42, -0.035],
    [-0.70, 0.24, -0.045],
    [-0.90, 0.05, -0.055],
    [-1.10, -0.13, -0.06],
  ];

  // 2. Bauch-Kiellinie (geschwungener Kehlsack → schlanker Schwanzstiel)
  const bellyKeel = bezCurve([
    [1.26, 0.34, 0.02],
    [0.74, 0.02, 0.01],
    [-0.14, -0.06, -0.02],
    [-1.06, -0.20, -0.06],
  ], 32);

  // 3. Geschwungene Mund-, Kiefer- und Flankenlinien (links/rechts in 3D-Tiefe, klar getrennt)
  const flank = (s) => bezCurve([
    [1.20, 0.41, s * 0.11],
    [0.64, 0.45, s * 0.30],
    [-0.18, 0.31, s * 0.24],
    [-1.02, -0.12, s * 0.08],
  ], 28);
  const jaw = (s) => bezCurve([
    [1.22, 0.38, s * 0.09],
    [0.92, 0.34, s * 0.22],
    [0.66, 0.33, s * 0.26],
    [0.48, 0.31, s * 0.25],
  ], 14);

  // 4. Drei weit gestaffelte Kehlfalten (Ventral-Pleats) entlang des Bauchs (abgesetzt vom Maulende)
  const pleatNear = bezCurve([
    [1.04, 0.31, 0.16],
    [0.62, 0.16, 0.25],
    [0.12, 0.07, 0.21],
    [-0.40, 0.02, 0.12],
  ], 22);
  const pleatMid = bezCurve([
    [1.04, 0.28, 0.08],
    [0.60, 0.08, 0.13],
    [0.06, 0.01, 0.11],
    [-0.46, -0.04, 0.06],
  ], 22);
  const pleatFar = bezCurve([
    [1.04, 0.31, -0.16],
    [0.62, 0.16, -0.25],
    [0.12, 0.07, -0.21],
    [-0.40, 0.02, -0.12],
  ], 22);

  // 5. Zwei schlanke, weit gestaffelte 3D-Strukturrippen für echte Plastizität beim Schwenken (sauber getrennt)
  const rib = (cx, cy, ry, rz, tilt) => ({
    pts: Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * TAU;
      const ly = Math.sin(a) * ry, lz = Math.cos(a) * rz;
      return [cx - ly * Math.sin(tilt), cy + ly * Math.cos(tilt), lz];
    }),
    closed: true,
  });
  const ribFront = rib(0.32, 0.37, 0.29, 0.28, 0.24);
  const ribRear = rib(-0.34, 0.22, 0.20, 0.18, 0.44);

  return [
    curves('dorsal', [dorsalFront, dorsalRear], { w: 1.05 }),
    curves('flank', [flank(1), flank(-1), jaw(1), jaw(-1)], { w: 0.96 }),
    curves('rib', [ribFront, ribRear], { w: 0.85 }),
    curves('belly', [bellyKeel], { w: 1.05 }),
    curves('pleat', [pleatNear, pleatMid, pleatFar], { w: 0.96 }),
    spot('eye', [0.86, 0.47, 0.22], 1, 0.02),
    spot('eye', [0.86, 0.47, -0.20], 1, 0.02),
  ];
}

/** Lange, schwingenartige Brustflosse (side = +1 vorn zum Publikum, -1 hinten in -z-Tiefe). */
function flipperParts(side) {
  const near = side > 0;
  const p0 = near ? [0.46, 0.18, 0.28] : [0.48, 0.22, -0.26];
  const tip = near ? [-0.30, -0.48, 0.68] : [0.00, -0.28, -0.80];

  // Leicht gewellte (gekerbte) Vorderkante — unverwechselbares Zeichen des Buckelwals
  const lead = Array.from({ length: 26 }, (_, i) => {
    const u = i / 25;
    const scallop = 0.025 * Math.sin(u * Math.PI * 5) * Math.sin(u * Math.PI);
    const x = lerp(p0[0], tip[0], u) + 0.16 * Math.sin(u * Math.PI) + scallop * 0.6;
    const y = lerp(p0[1], tip[1], u) - 0.06 * Math.sin(u * Math.PI) + scallop;
    const z = lerp(p0[2], tip[2], u) + side * 0.09 * Math.sin(u * Math.PI);
    return [x, y, z];
  });

  // Elegante glatte Hinterkante (knapp vor der Spitze abgesetzt, damit kein Punktklumpen entsteht)
  const pBack = near ? [0.18, 0.11, 0.26] : [0.20, 0.15, -0.24];
  const trail = Array.from({ length: 20 }, (_, i) => {
    const u = (i / 19) * 0.90;
    const x = lerp(pBack[0], tip[0], u) - 0.09 * Math.sin(u * Math.PI);
    const y = lerp(pBack[1], tip[1], u) + 0.03 * Math.sin(u * Math.PI);
    const z = lerp(pBack[2], tip[2], u) - side * 0.04 * Math.sin(u * Math.PI);
    return [x, y, z];
  });

  // Feine mittlere Flossenrippe (abgesetzt vom Ansatz und der Spitze für klaren Abstand)
  const spar = Array.from({ length: 12 }, (_, i) => {
    const u = 0.16 + 0.64 * (i / 11);
    const idxL = Math.round(u * 25), idxT = Math.min(19, Math.round((u / 0.90) * 19));
    return [
      0.5 * (lead[idxL][0] + trail[idxT][0]),
      0.5 * (lead[idxL][1] + trail[idxT][1]),
      0.5 * (lead[idxL][2] + trail[idxT][2]) + side * 0.03,
    ];
  });

  return [
    curves('finLead', [lead], { w: 1.05 }),
    curves('finTrail', [trail], { w: 0.96 }),
    curves('finSpar', [spar], { w: 0.80 }),
  ];
}

/** Breite, dramatisch gekerbte Schwanzfluke mit klarer V-Kerbe und zwei organischen Flügeln. */
function flukeParts() {
  const base = [-1.10, -0.13, -0.06];
  const notch = [-1.36, -0.21, -0.08];
  const tipUp = [-1.58, 0.34, 0.34];
  const tipLo = [-1.52, -0.48, -0.50];

  const leadUp = bezCurve([base, [-1.24, 0.10, 0.12], [-1.42, 0.28, 0.28], tipUp], 20);
  // Hinterkanten leicht vor Spitze & Kerbe abgesetzt für sauberen Mindestabstand
  const trailUp = bezCurve([
    [-1.56, 0.26, 0.28],
    [-1.50, 0.06, 0.14],
    [-1.42, -0.10, 0.02],
    notch,
  ], 18);

  const leadLo = bezCurve([[-1.12, -0.18, -0.12], [-1.26, -0.30, -0.26], [-1.40, -0.44, -0.42], tipLo], 20);
  const trailLo = bezCurve([
    [-1.50, -0.42, -0.42],
    [-1.46, -0.34, -0.30],
    [-1.40, -0.26, -0.18],
    [-1.36, -0.24, -0.12],
  ], 18);

  const ribUp = [[-1.22, 0.01, 0.05], [-1.36, 0.13, 0.15], [-1.48, 0.23, 0.24]];
  const ribLo = [[-1.22, -0.22, -0.18], [-1.34, -0.32, -0.30], [-1.44, -0.40, -0.40]];

  return [
    curves('flukeLead', [leadUp, leadLo], { w: 1.05 }),
    curves('flukeTrail', [trailUp, trailLo], { w: 0.98 }),
    curves('flukeRib', [ribUp, ribLo], { w: 0.82 }),
  ];
}

/** Minimalistischer Ozean-Horizont: zwei weit geschwungene ruhige Wellenbögen (ohne Überladung). */
function oceanParts() {
  const waveFront = Array.from({ length: 45 }, (_, i) => {
    const u = i / 44, x = lerp(-1.58, 1.58, u);
    const y = -0.68 + 0.09 * Math.sin(u * Math.PI * 2.2 - 0.4) - 0.04 * (x / 1.58) ** 2;
    return [x, y, 0.34 + 0.06 * Math.cos(u * Math.PI * 2)];
  });
  const waveBack = Array.from({ length: 41 }, (_, i) => {
    const u = i / 40, x = lerp(-1.52, 1.52, u);
    const y = -0.76 + 0.08 * Math.sin(u * Math.PI * 2.4 + 1.1) - 0.03 * (x / 1.52) ** 2;
    return [x, y, -0.36 - 0.05 * Math.sin(u * Math.PI * 2)];
  });
  return [
    curves('waveFront', [waveFront], { w: 0.95 }),
    curves('waveBack', [waveBack], { w: 0.85 }),
  ];
}

/** Luftige Fontänen- und Spritztropfen über Blasloch und Sprungkante (weit auseinander, kein Klumpen). */
function buildSpray(count) {
  const out = [];
  const nJet = Math.round(count * 0.58);
  const nArc = count - nJet;
  const blow = [0.84, 0.64, 0.03];
  // Zwei zarte Fontänenbögen nach links-oben und rechts-oben (Apex sauber bei y ≈ +0,88)
  for (let i = 0; i < nJet; i++) {
    const branch = i % 2 === 0 ? 1 : -1;
    const idx = Math.floor(i / 2), tot = Math.ceil(nJet / 2);
    const s = (idx + 0.5) / Math.max(1, tot);
    const dx = branch * (0.09 + 0.36 * s);
    const dy = 0.06 + 0.18 * Math.sin(s * Math.PI * 0.82) + 0.03 * s;
    const dz = branch * 0.16 * s + (idx % 2 ? 0.05 : -0.05);
    out.push({
      start: [blow[0] + dx * 0.65, blow[1] + dy * 0.35 - 0.24, blow[2] + dz * 0.65],
      goal: [blow[0] + dx, blow[1] + dy, blow[2] + dz],
      s,
      kind: 'blow',
      col: i % 3 === 0 ? DIAMOND : mix(CYAN, DIAMOND, 0.55),
    });
  }
  // Feine Spritztropfen unterhalb der Brustflosse und des Sprungbogens
  for (let i = 0; i < nArc; i++) {
    const s = (i + 0.5) / Math.max(1, nArc);
    const x = lerp(-0.92, 0.90, s);
    const y = -0.52 + 0.18 * Math.sin(s * Math.PI) + 0.04 * Math.cos(i * 2.3);
    const z = 0.30 * Math.sin(i * 1.9 + 0.5);
    out.push({
      start: [x, -0.66, z * 0.85],
      goal: [x, y, z],
      s,
      kind: 'wake',
      col: i % 2 === 0 ? DIAMOND : CYAN,
    });
  }
  return out;
}

function buildModel(k) {
  const nSpray = Math.max(24, Math.min(34, Math.round(k * 0.052)));
  const pBody = bodyParts(), pFinN = flipperParts(1), pFinF = flipperParts(-1), pFluke = flukeParts(), pOcean = oceanParts();
  const lens = [partsLen(pBody), partsLen(pFinN), partsLen(pFinF), partsLen(pFluke), partsLen(pOcean)];
  const [nBody, nFinN, nFinF, nFluke, nOcean] = share(k - nSpray, lens);

  const mBody = assemble(pBody, nBody);
  const mFinN = assemble(pFinN, nFinN);
  const mFinF = assemble(pFinF, nFinF);
  const mFluke = assemble(pFluke, nFluke);
  const mOcean = assemble(pOcean, nOcean);
  const spray = buildSpray(nSpray);

  const bodyCol = (p, tag) => {
    if (tag === 'eye') return WARM;
    if (tag === 'belly' || tag === 'pleat') return mix(CYAN, DIAMOND, 0.28 + 0.42 * smooth((p[0] + 0.5) / 1.7));
    if (tag === 'rib') return p[1] < 0.26 ? mix(CYAN, BLUE, 0.45) : mix(BLUE, VIOLET, 0.42);
    if (tag === 'flank') return mix(BLUE, CYAN, 0.34);
    return mix(BLUE, VIOLET, 0.22 + 0.52 * smooth((0.8 - p[0]) / 1.8));
  };
  const finCol = (p, tag) => (tag === 'finLead'
    ? mix(CYAN, DIAMOND, 0.42)
    : tag === 'finTrail'
      ? mix(BLUE, CYAN, 0.48)
      : mix(BLUE, VIOLET, 0.35));
  const flukeCol = (p, tag) => (tag === 'flukeTrail'
    ? mix(CYAN, DIAMOND, 0.36)
    : mix(BLUE, VIOLET, 0.32 + 0.35 * smooth((Math.abs(p[1]) - 0.05) / 0.38)));
  const oceanCol = (p, tag) => (tag === 'waveFront'
    ? mix(BLUE, CYAN, 0.45 + 0.35 * Math.sin(p[0] * 1.4))
    : mix(BLUE, VIOLET, 0.22));

  const cols = [
    ...mBody.pts.map((p, i) => bodyCol(p, mBody.tags[i])),
    ...mFinN.pts.map((p, i) => finCol(p, mFinN.tags[i])),
    ...mFinF.pts.map((p, i) => finCol(p, mFinF.tags[i])),
    ...mFluke.pts.map((p, i) => flukeCol(p, mFluke.tags[i])),
    ...mOcean.pts.map((p, i) => oceanCol(p, mOcean.tags[i])),
    ...spray.map((s) => s.col),
  ];

  return {
    mBody, mFinN, mFinF, mFluke, mOcean, spray, cols,
    O_FINN: nBody,
    O_FINF: nBody + nFinN,
    O_FLUKE: nBody + nFinN + nFinF,
    O_OCEAN: nBody + nFinN + nFinF + nFluke,
    O_SPRAY: k - nSpray,
    k,
  };
}

/** Sanfte Artikulation einer Brustflosse um das Schultergelenk (spread + sanfter Schlag). */
function poseFlipper(p, pivot, side, spread, sweep, o) {
  const dx = p[0] - pivot[0], dy = p[1] - pivot[1], dz = p[2] - pivot[2];
  const dist = Math.hypot(dx, dy, dz);
  const a = sweep * (0.4 + 0.6 * Math.min(1, dist / 0.95));
  const c = Math.cos(a), s = Math.sin(a);
  const rx = dx * c - dy * s;
  const ry = dx * s + dy * c;
  o[0] = pivot[0] + rx;
  o[1] = pivot[1] + ry * lerp(0.76, 1.0, spread);
  o[2] = pivot[2] + dz * lerp(0.68, 1.0, spread) + side * 0.04 * Math.sin(a);
  return o;
}

/** Sanfter Flukenschlag um den Schwanzstiel. */
function poseFluke(p, flex, o) {
  const dx = p[0] - FLUKE_PIVOT[0], dy = p[1] - FLUKE_PIVOT[1], dz = p[2] - FLUKE_PIVOT[2];
  const c = Math.cos(flex), s = Math.sin(flex);
  o[0] = FLUKE_PIVOT[0] + dx * c - dy * s;
  o[1] = FLUKE_PIVOT[1] + dx * s + dy * c;
  o[2] = FLUKE_PIVOT[2] + dz;
  return o;
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Majestätischer Buckelwal im langsamen Sprunggleiten & 3/4-Schwenk
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;

function whale3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);

  const pose = (j, t, o) => {
    const cyc = (t * TAU) / 7.0;
    const heave = 0.05 * Math.sin(cyc);
    const bodyTilt = 0.048 * Math.sin(cyc - 0.55);
    const finSweep = 0.085 * Math.sin(cyc - 0.45);
    const flukeFlex = 0.095 * Math.sin(cyc - 1.1);

    if (j < m.O_OCEAN) {
      if (j < m.O_FINN) {
        const p = m.mBody.pts[j];
        o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      } else if (j < m.O_FINF) {
        poseFlipper(m.mFinN.pts[j - m.O_FINN], FIN_PIVOT_NEAR, 1, 1, finSweep, o);
      } else if (j < m.O_FLUKE) {
        poseFlipper(m.mFinF.pts[j - m.O_FINF], FIN_PIVOT_FAR, -1, 1, -finSweep * 0.85, o);
      } else {
        poseFluke(m.mFluke.pts[j - m.O_FLUKE], flukeFlex, o);
      }
      roll(o, bodyTilt, 0.05, 0.14);
      o[1] += heave;
    } else if (j < m.O_SPRAY) {
      const p = m.mOcean.pts[j - m.O_OCEAN];
      o[0] = p[0];
      o[1] = p[1] + 0.022 * Math.sin((t * TAU) / 6.0 + p[0] * 1.6);
      o[2] = p[2];
    } else {
      const sp = m.spray[j - m.O_SPRAY];
      o[0] = sp.goal[0];
      o[1] = sp.goal[1] + 0.028 * Math.sin(cyc - sp.s * 1.4);
      o[2] = sp.goal[2];
    }
    yaw(o, 0.16 + 0.26 * Math.sin((t * TAU) / 14));
    pitch(o, 0.11);
    return o;
  };

  const light = (j, t) => {
    if (j < m.O_FINN) {
      const tag = m.mBody.tags[j], p = m.mBody.pts[j];
      if (tag === 'eye') return 1.5;
      if (tag === 'belly' || tag === 'pleat') return chase(-p[0], t, 0.72, 1.35, 0.80, 1.52);
      return 0.92 + 0.24 * Math.sin(t * 1.4 - p[0] * 1.8);
    }
    if (j < m.O_FLUKE) {
      const p = j < m.O_FINF ? m.mFinN.pts[j - m.O_FINN] : m.mFinF.pts[j - m.O_FINF];
      return chase(-p[0], t, 0.68, 1.30, 0.78, 1.46);
    }
    if (j < m.O_OCEAN) {
      const p = m.mFluke.pts[j - m.O_FLUKE];
      return chase(-p[0], t, 0.72, 1.35, 0.80, 1.48);
    }
    if (j < m.O_SPRAY) {
      const p = m.mOcean.pts[j - m.O_OCEAN];
      return 0.68 + 0.28 * (0.5 + 0.5 * Math.sin(t * 1.3 - p[0] * 2.1));
    }
    return sparkle(j, t, 0.78, 1.52);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...m.cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.5, 7, 10.5, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('koerper', litPts.slice(0, m.O_FINN), { rigid: true }),
    part('flosseVorn', litPts.slice(m.O_FINN, m.O_FINF), { rigid: true }),
    part('flosseHinten', litPts.slice(m.O_FINF, m.O_FLUKE), { rigid: true }),
    part('fluke', litPts.slice(m.O_FLUKE, m.O_OCEAN), { rigid: true }),
    part('ozean', litPts.slice(m.O_OCEAN, m.O_SPRAY), { rigid: true }),
    part('gischt', litPts.slice(m.O_SPRAY), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Buckelwal im majestätischen Sprunggleiten',
        hold: HOLD_3D,
        live: (b, j, t, o) => {
          if (j >= k) { const q = rest[j - k]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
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
// 3D+ Story (3 Akte): Auftauchen → Voller Sprungbogen mit Flossen & Gischt → Majestätisches Abtauchen
// ---------------------------------------------------------------------------------------------------------------------
const ACT = [0, 5.0, 10.5, 16.5];

function whaleStory(n) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);

  // Streng monotone Teilbewegungen mit ruhigem Scheitelpunkt (T = 9.4..10.6 -> toRest = true, null Finten!)
  const pose = (j, T, o) => {
    const rise = ease(T / 9.4); // 0 -> 1 streng monoton bis zum Scheitelpunkt
    const dive = ease((T - 10.6) / 5.4); // 0 -> 1 nach 1,2s Schwebe-Scheitel
    const spread = lerp(0.68, 1.0, ease((T - 1.2) / 7.8));
    const finSweep = lerp(-0.14, 0.08, ease((T - 1.0) / 8.2));
    const flukeFlex = lerp(-0.14, 0.16, ease((T - 3.0) / 12.2));

    const dx = lerp(-0.16, 0.18, ease(T / 16.0));
    const dy = lerp(-0.34, 0.16, rise) - 0.30 * dive;
    const bodyTilt = lerp(0.20, 0.0, rise) - 0.24 * dive;
    const yawAng = lerp(-0.18, 0.26, ease(T / 16.0));

    if (j < m.O_OCEAN) {
      if (j < m.O_FINN) {
        const p = m.mBody.pts[j];
        o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      } else if (j < m.O_FINF) {
        poseFlipper(m.mFinN.pts[j - m.O_FINN], FIN_PIVOT_NEAR, 1, spread, finSweep, o);
      } else if (j < m.O_FLUKE) {
        poseFlipper(m.mFinF.pts[j - m.O_FINF], FIN_PIVOT_FAR, -1, spread, -finSweep * 0.75, o);
      } else {
        poseFluke(m.mFluke.pts[j - m.O_FLUKE], flukeFlex, o);
      }
      roll(o, bodyTilt, 0.02, 0.10);
      o[0] += dx;
      o[1] += dy;
    } else if (j < m.O_SPRAY) {
      const p = m.mOcean.pts[j - m.O_OCEAN];
      o[0] = p[0];
      o[1] = p[1] + 0.018 * Math.sin((T * TAU) / 6.5 + p[0] * 1.5);
      o[2] = p[2];
    } else {
      const sp = m.spray[j - m.O_SPRAY];
      const jetU = ease((T - (sp.kind === 'blow' ? 4.8 : 4.2) - sp.s * 0.9) / 3.8);
      o[0] = lerp(sp.start[0], sp.goal[0], jetU) + dx * (sp.kind === 'blow' ? 0.6 : 0.2);
      o[1] = lerp(sp.start[1], sp.goal[1], jetU) + (sp.kind === 'blow' ? dy * 0.35 : 0);
      o[2] = lerp(sp.start[2], sp.goal[2], jetU);
    }
    yaw(o, yawAng);
    pitch(o, 0.11);
    return o;
  };

  const light = (j, T) => {
    const peakGlow = smooth((T - 4.4) / 1.8);
    if (j < m.O_FINN) {
      const tag = m.mBody.tags[j], p = m.mBody.pts[j];
      if (tag === 'eye') return 1.1 + 0.45 * smooth((T - 1.0) / 1.5);
      const emerge = smooth((T - 0.3 - (1.2 - p[0]) * 1.1) / 1.4);
      if (tag === 'belly' || tag === 'pleat') {
        return 0.42 + 0.58 * emerge * chase(-p[0], T, 0.72, 1.35, 0.85, 1.52);
      }
      return 0.52 + 0.56 * emerge + 0.22 * peakGlow * Math.sin(T * 1.5 - p[0] * 1.6);
    }
    if (j < m.O_FLUKE) {
      const p = j < m.O_FINF ? m.mFinN.pts[j - m.O_FINN] : m.mFinF.pts[j - m.O_FINF];
      const on = smooth((T - 2.4) / 2.2);
      return 0.40 + 0.65 * on * chase(-p[0], T, 0.70, 1.30, 0.82, 1.48);
    }
    if (j < m.O_OCEAN) {
      const p = m.mFluke.pts[j - m.O_FLUKE];
      const on = smooth((T - 3.6) / 2.4);
      const diveGlow = smooth((T - 10.5) / 1.8) * 0.45;
      return 0.42 + 0.62 * on * chase(-p[0], T, 0.76, 1.30, 0.82, 1.48) + diveGlow;
    }
    if (j < m.O_SPRAY) {
      const p = m.mOcean.pts[j - m.O_OCEAN];
      return 0.68 + 0.28 * (0.5 + 0.5 * Math.sin(T * 1.3 - p[0] * 2.1));
    }
    const sp = m.spray[j - m.O_SPRAY];
    const on = smooth((T - 4.6 - sp.s * 0.8) / 1.4);
    return 0.16 + on * sparkle(j, T, 0.82, 1.55);
  };

  const at = (T) => Array.from({ length: k }, (_, j) => [...pose(j, T, [0, 0, 0]), ...m.cols[j]]);
  const rest = n > k ? reserve(n - k, at(ACT[0])) : [];
  const fitPts = [0, 2.5, 5.0, 7.8, 10.5, 13.5, ACT[3]].flatMap((T) => at(T).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const caps = [
    'Der Buckelwal taucht aus dem Meer empor',
    'Im gewaltigen Sprung öffnen sich die Brustflossen',
    'Majestätisch gleitet die Fluke im Lichtschimmer',
  ];

  return {
    beats: caps.map((caption, a) => {
      const litPts = at(ACT[a]);
      const parts = [
        part('koerper', litPts.slice(0, m.O_FINN), { rigid: true }),
        part('flosseVorn', litPts.slice(m.O_FINN, m.O_FINF), { rigid: true }),
        part('flosseHinten', litPts.slice(m.O_FINF, m.O_FLUKE), { rigid: true }),
        part('fluke', litPts.slice(m.O_FLUKE, m.O_OCEAN), { rigid: true }),
        part('ozean', litPts.slice(m.O_OCEAN, m.O_SPRAY), { rigid: true }),
        part('gischt', litPts.slice(m.O_SPRAY), { rigid: true }),
        ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
      ];
      return {
        ...act(parts, {
          caption,
          hold: ACT[a + 1] - ACT[a],
          live: (b, j, t, o) => {
            if (j >= k) { const q = rest[j - k]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
            const T = ACT[a] + t;
            pose(j, T, o);
            o[3] = light(j, T);
          },
        }),
        ...(a > 0 ? { seamless: true } : {}),
        fitPts,
        drones: k,
        shimmer: false,
      };
    }),
  };
}

export const builders = { whale3d, whaleStory };
