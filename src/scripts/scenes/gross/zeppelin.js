// Zeppelin — geodätisches 3D-Luftschiff mit Gondel, Kreuzleitwerk und Doppelpropellern (ab 800 Drohnen, CAP = 680).
// Gebaut als offenes Linienskelett (kit.js): langgestreckter Ellipsoid-Rumpf aus Längsrippen und Spantenringen,
// Kreuzleitwerk am Heck, untergehängte Panoramagondel mit Fenstern, zwei Ausleger-Motorgondeln mit drehenden
// Dreiblatt-Propellern sowie Positions- und Suchscheinwerfern.
//
//   zeppelin3d:    Majestätischer Reiseflug im sanften Gierschwenk, Propeller drehen, Positionslichter blitzen.
//   zeppelinStory: Festgemacht am leuchtenden Ankermast → sanftes Ablegen und Aufsteigen → hoher Reiseflug.
import { TAU, GOLD, WARM, ORANGE, RED, CYAN, BLUE, DIAMOND, GREEN, mix, smooth, yaw, pitch, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 680;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

// ---------------------------------------------------------------------------------------------------------------------
// Luftschiff im eigenen Rahmen (Nase +x, Heck -x, oben +y, Backbord +z, Steuerbord -z)
// ---------------------------------------------------------------------------------------------------------------------
const HULL = { cy: 0.18, rx: 1.18, ry: 0.37, rz: 0.37 };
const PROP = { x: -0.34, y: -0.22, z: 0.33, r: 0.125 };

function hullPoint(u, theta) {
  // u in [-1, 1], leicht gestreckte Zeppelinform (etwas schlankeres Heck)
  const taper = u < 0 ? 1 - 0.10 * (-u) : 1;
  const rr = Math.sqrt(Math.max(0, 1 - u * u)) * taper;
  return [u * HULL.rx, HULL.cy + Math.sin(theta) * HULL.ry * rr, Math.cos(theta) * HULL.rz * rr];
}

function hullParts() {
  // 8 Längsrippen (mit kleinem Abstand vor Bug- und Heckspitze, damit Drohnen an den Polen nie knubbeln)
  const ribs = Array.from({ length: 8 }, (_, k) => {
    const th = (k / 8) * TAU;
    return Array.from({ length: 29 }, (_, i) => hullPoint(lerp(-0.94, 0.94, i / 28), th));
  });
  // 7 Spantenringe quer zur Längsachse
  const frames = [-0.76, -0.52, -0.26, 0.0, 0.26, 0.52, 0.76].map((u) => ({
    pts: Array.from({ length: 36 }, (_, i) => hullPoint(u, (i / 36) * TAU)),
    closed: true,
  }));
  // Bugkappe und Heckspitze
  const caps = [
    spot('nose', [HULL.rx, HULL.cy, 0], 4, 0.032, [1, 0, 0]),
    spot('tailTip', [-HULL.rx, HULL.cy, 0], 1, 0.02, [-1, 0, 0]),
  ];
  return [
    curves('rib', ribs, { w: 1.0 }),
    curves('frame', frames, { w: 0.95 }),
    ...caps,
  ];
}

function finParts() {
  // Kreuzleitwerk: vier klar geschnittene Trapezflossen (oben, unten, Backbord, Steuerbord)
  const finV = (sy) => ({
    pts: [
      [-0.66, HULL.cy + sy * 0.28, 0],
      [-0.96, HULL.cy + sy * 0.47, 0],
      [-1.12, HULL.cy + sy * 0.42, 0],
      [-1.08, HULL.cy + sy * 0.15, 0],
    ],
  });
  const finH = (sz) => ({
    pts: [
      [-0.66, HULL.cy, sz * 0.28],
      [-0.96, HULL.cy, sz * 0.48],
      [-1.12, HULL.cy, sz * 0.43],
      [-1.08, HULL.cy, sz * 0.15],
    ],
  });
  return [
    curves('fin', [finV(1), finV(-1), finH(1), finH(-1)], { w: 1.05 }),
    spot('port', [-1.04, HULL.cy, 0.48], 1, 0.02),
    spot('starboard', [-1.04, HULL.cy, -0.48], 1, 0.02),
    spot('strobe', [-1.04, HULL.cy + 0.47, 0], 1, 0.02),
  ];
}

function gondolaParts() {
  // Stromlinienförmige Panoramagondel unter dem Rumpf + Ausleger zu den Motorgondeln
  const gx0 = -0.18, gx1 = 0.46, gy0 = -0.35, gy1 = -0.17, gz = 0.10;
  const side = (s) => ({
    pts: [
      [gx0, gy1, s * gz * 0.85],
      [gx1 - 0.06, gy1, s * gz * 0.9],
      [gx1 + 0.06, (gy0 + gy1) / 2, s * gz * 0.55],
      [gx1 - 0.04, gy0, s * gz * 0.8],
      [gx0 + 0.04, gy0, s * gz * 0.8],
      [gx0 - 0.06, (gy0 + gy1) / 2, s * gz * 0.65],
    ],
    closed: true,
  });
  const struts = [
    [[0.30, gy1, gz * 0.8], [0.28, -0.14, gz * 1.1]],
    [[0.30, gy1, -gz * 0.8], [0.28, -0.14, -gz * 1.1]],
    [[-0.08, gy1, gz * 0.8], [-0.08, -0.15, gz * 1.1]],
    [[-0.08, gy1, -gz * 0.8], [-0.08, -0.15, -gz * 1.1]],
  ];
  const win = [1, -1].map((s) => [[gx0 + 0.08, gy1 - 0.055, s * (gz * 0.92)], [gx1 - 0.05, gy1 - 0.055, s * (gz * 0.92)]]);
  // Zwei seitliche Ausleger + Motorgondeln für die Doppelpropeller
  const pods = [1, -1].flatMap((s) => {
    const z = s * PROP.z;
    return [
      [[-0.14, -0.10, s * 0.24], [PROP.x + 0.12, PROP.y, z]],
      [[-0.32, -0.08, s * 0.24], [PROP.x + 0.02, PROP.y, z]],
      [[PROP.x, PROP.y + 0.035, z], [PROP.x + 0.22, PROP.y + 0.035, z], [PROP.x + 0.26, PROP.y, z], [PROP.x + 0.22, PROP.y - 0.035, z], [PROP.x, PROP.y - 0.035, z]],
    ];
  });
  return [
    curves('gondola', [side(1), side(-1), ...struts, ...pods], { w: 1.0 }),
    curves('cabin', [...win, [[gx1 + 0.06, (gy0 + gy1) / 2, -gz * 0.55], [gx1 + 0.06, (gy0 + gy1) / 2, gz * 0.55]]], { w: 1.2 }),
    spot('lamp', [gx1 + 0.08, gy0 + 0.06, 0], 2, 0.022, [1, -0.2, 0]),
  ];
}

function propParts(side) {
  const zc = side * PROP.z;
  const blades = [0, 1, 2].map((i) => {
    const a = (i / 3) * TAU + (side > 0 ? 0.2 : 0.7);
    return [
      [PROP.x, PROP.y + Math.cos(a) * 0.022, zc + Math.sin(a) * 0.022],
      [PROP.x, PROP.y + Math.cos(a) * PROP.r, zc + Math.sin(a) * PROP.r],
    ];
  });
  const rim = {
    pts: Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * TAU;
      return [PROP.x, PROP.y + Math.cos(a) * PROP.r * 0.92, zc + Math.sin(a) * PROP.r * 0.92];
    }),
    closed: true,
  };
  return [curves('prop', [...blades, rim], { w: 1.0 })];
}

// Leuchtender Ankermast für die Story-Fassung
const MAST = { x: 1.32, y0: -0.96, y1: -0.24 };
function mastParts() {
  const r0 = 0.16, r1 = 0.045;
  const legs = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * TAU + Math.PI / 4;
    return [
      [MAST.x + Math.cos(a) * r0, MAST.y0, Math.sin(a) * r0],
      [MAST.x + Math.cos(a) * r1, MAST.y1, Math.sin(a) * r1],
    ];
  });
  const ringAt = (y, r, k = 28) => ({
    pts: Array.from({ length: k }, (_, i) => {
      const a = (i / k) * TAU;
      return [MAST.x + Math.cos(a) * r, y, Math.sin(a) * r];
    }),
    closed: true,
  });
  const pad = {
    pts: Array.from({ length: 44 }, (_, i) => {
      const a = (i / 44) * TAU;
      return [0.2 + Math.cos(a) * 1.25, MAST.y0, Math.sin(a) * 0.52];
    }),
    closed: true,
  };
  return [
    curves('tower', [...legs, ringAt(lerp(MAST.y0, MAST.y1, 0.45), 0.11, 20), ringAt(MAST.y0, r0, 24)], { w: 1.0 }),
    curves('collar', [ringAt(MAST.y1 + 0.02, 0.085, 22)], { w: 1.3 }),
    curves('pad', [pad], { w: 0.75 }),
  ];
}

// Drehung um die Längsachse (x) am Propellerzentrum (PROP.y, zc)
function spinPropX(o, a, zc) {
  const y = o[1] - PROP.y, z = o[2] - zc, c = Math.cos(a), s = Math.sin(a);
  o[1] = PROP.y + y * c - z * s;
  o[2] = zc + y * s + z * c;
}

function hullColor(tag, p) {
  if (tag === 'nose') return GOLD;
  if (tag === 'tailTip') return WARM;
  if (tag === 'frame') return mix(DIAMOND, CYAN, 0.28);
  return mix(WARM, GOLD, 0.24 + 0.28 * Math.max(0, (p[1] - HULL.cy + HULL.ry) / (2 * HULL.ry)));
}

function finColor(tag) {
  if (tag === 'port') return RED;
  if (tag === 'starboard') return GREEN;
  if (tag === 'strobe') return WARM;
  return mix(ORANGE, GOLD, 0.35);
}

function gondolaColor(tag) {
  if (tag === 'cabin') return CYAN;
  if (tag === 'lamp') return DIAMOND;
  return mix(GOLD, ORANGE, 0.3);
}

const strobePulse = (t, period = 2.2) => {
  const u = ((t % period) + period) % period;
  return 0.55 + 1.15 * Math.exp(-(((u - 0.14) / 0.07) ** 2));
};

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Zeppelin im majestätischen Reiseflug
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 13;

function zeppelin3d(n, caption) {
  const k = Math.min(n, CAP);
  const [nHull, nFin, nGon, nPL, nPR] = share(k, [0.54, 0.16, 0.16, 0.07, 0.07]);
  const mHull = assemble(hullParts(), nHull);
  const mFin = assemble(finParts(), nFin);
  const mGon = assemble(gondolaParts(), nGon);
  const mPL = assemble(propParts(1), nPL);
  const mPR = assemble(propParts(-1), nPR);

  const O_FI = nHull, O_GO = O_FI + nFin, O_PL = O_GO + nGon, O_PR = O_PL + nPL;
  const PROP_W = 2.6;

  const cols = [
    ...mHull.pts.map((p, i) => hullColor(mHull.tags[i], p)),
    ...mFin.pts.map((_, i) => finColor(mFin.tags[i])),
    ...mGon.pts.map((_, i) => gondolaColor(mGon.tags[i])),
    ...mPL.pts.map(() => mix(CYAN, DIAMOND, 0.4)),
    ...mPR.pts.map(() => mix(CYAN, DIAMOND, 0.4)),
  ];

  const pose = (j, t, o) => {
    const hover = 0.032 * Math.sin((t * TAU) / 8.0);
    if (j < O_FI) {
      const p = mHull.pts[j];
      o[0] = p[0]; o[1] = p[1] + hover; o[2] = p[2];
    } else if (j < O_GO) {
      const p = mFin.pts[j - O_FI];
      o[0] = p[0]; o[1] = p[1] + hover; o[2] = p[2];
    } else if (j < O_PL) {
      const p = mGon.pts[j - O_GO];
      o[0] = p[0]; o[1] = p[1] + hover; o[2] = p[2];
    } else if (j < O_PR) {
      const p = mPL.pts[j - O_PL];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      spinPropX(o, PROP_W * t, PROP.z);
      o[1] += hover;
    } else {
      const p = mPR.pts[j - O_PR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      spinPropX(o, -PROP_W * t, -PROP.z);
      o[1] += hover;
    }
    yaw(o, -0.38 + 0.28 * Math.sin((t * TAU) / 16));
    pitch(o, 0.16);
    return o;
  };

  const light = (j, t) => {
    if (j < O_FI) {
      const p = mHull.pts[j], tag = mHull.tags[j];
      if (tag === 'nose') return 1.3;
      const sweep = Math.exp(-((((p[0] + 1.3 - ((t * 0.72) % 3.0)) / 0.26) ** 2)));
      return 0.92 + 0.45 * sweep;
    }
    if (j < O_GO) {
      const tag = mFin.tags[j - O_FI];
      if (tag === 'strobe') return strobePulse(t, 2.0);
      if (tag === 'port' || tag === 'starboard') return 1.35;
      return 0.98;
    }
    if (j < O_PL) {
      const tag = mGon.tags[j - O_GO];
      if (tag === 'lamp') return 1.5;
      if (tag === 'cabin') return 1.15 + 0.25 * Math.sin((t * TAU) / 4.5);
      return 1.0;
    }
    return 1.1 + 0.25 * Math.sin(t * 5 + j);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.2, 6.5, 9.8, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('huelle', litPts.slice(0, O_FI), { rigid: true }),
    part('leitwerk', litPts.slice(O_FI, O_GO), { rigid: true }),
    part('gondel', litPts.slice(O_GO, O_PL), { rigid: true }),
    part('propellerL', litPts.slice(O_PL, O_PR), { rigid: true }),
    part('propellerR', litPts.slice(O_PR), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Geodätischer Zeppelin im Reiseflug',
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
// 3D+ Story: Vom leuchtenden Ankermast sanft in den Nachthimmel
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_STORY = 16;

function zeppelinStory(n, caption) {
  const k = Math.min(n, CAP);
  const [nHull, nFin, nGon, nPL, nPR, nMast] = share(k, [0.45, 0.13, 0.14, 0.06, 0.06, 0.16]);
  const mHull = assemble(hullParts(), nHull);
  const mFin = assemble(finParts(), nFin);
  const mGon = assemble(gondolaParts(), nGon);
  const mPL = assemble(propParts(1), nPL);
  const mPR = assemble(propParts(-1), nPR);
  const mMast = assemble(mastParts(), nMast);

  const O_FI = nHull, O_GO = O_FI + nFin, O_PL = O_GO + nGon, O_PR = O_PL + nPL, O_MA = O_PR + nPR;
  const cols = [
    ...mHull.pts.map((p, i) => hullColor(mHull.tags[i], p)),
    ...mFin.pts.map((_, i) => finColor(mFin.tags[i])),
    ...mGon.pts.map((_, i) => gondolaColor(mGon.tags[i])),
    ...mPL.pts.map(() => mix(CYAN, DIAMOND, 0.4)),
    ...mPR.pts.map(() => mix(CYAN, DIAMOND, 0.4)),
    ...mMast.pts.map((_, i) => (mMast.tags[i] === 'collar' ? GOLD : mMast.tags[i] === 'pad' ? mix(BLUE, CYAN, 0.4) : mix(GOLD, ORANGE, 0.45))),
  ];

  // Startposition: Nase dockt am Mastkopf (x = 1.24, y = -0.22 → Schiffsmittelpunkt bei x = 0.02, y = -0.40)
  const DOCK_Y = -0.40, RISE_T0 = 3.0, RISE_DUR = 7.6;
  const shiftY = (t) => DOCK_Y + 0.72 * ease((t - RISE_T0) / RISE_DUR);
  const shiftX = (t) => -0.42 * ease((t - 4.4) / 7.2);
  // Sanft anlaufende Propellerdrehung (analytisches Integral: C²-glatt, streng monoton)
  const propAngle = (t) => {
    const dur = 2.4, w = 2.6;
    if (t <= 0) return 0;
    if (t < dur) { const u = t / dur; return w * dur * (u * u * u - 0.5 * u * u * u * u); }
    return w * (0.5 * dur + (t - dur));
  };
  // Monotoner Kamera-Schwenk ab dem Aufstieg
  const yawAt = (t) => -0.24 - 0.34 * ease((t - 10.6) / 5.0);

  const pose = (j, t, o) => {
    const dx = shiftX(t), dy = shiftY(t);
    if (j < O_FI) {
      const p = mHull.pts[j];
      o[0] = p[0] + dx; o[1] = p[1] + dy; o[2] = p[2];
    } else if (j < O_GO) {
      const p = mFin.pts[j - O_FI];
      o[0] = p[0] + dx; o[1] = p[1] + dy; o[2] = p[2];
    } else if (j < O_PL) {
      const p = mGon.pts[j - O_GO];
      o[0] = p[0] + dx; o[1] = p[1] + dy; o[2] = p[2];
    } else if (j < O_PR) {
      const p = mPL.pts[j - O_PL];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      spinPropX(o, propAngle(t), PROP.z);
      o[0] += dx; o[1] += dy;
    } else if (j < O_MA) {
      const p = mPR.pts[j - O_PR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      spinPropX(o, -propAngle(t), -PROP.z);
      o[0] += dx; o[1] += dy;
    } else {
      const p = mMast.pts[j - O_MA];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    }
    yaw(o, yawAt(t));
    pitch(o, 0.16);
    return o;
  };

  const light = (j, t) => {
    const airborne = smooth((t - RISE_T0) / 1.4);
    if (j < O_FI) {
      const p = mHull.pts[j], tag = mHull.tags[j];
      if (tag === 'nose') return 1.15 + 0.65 * Math.exp(-(((t - RISE_T0) / 0.65) ** 2));
      const glint = Math.exp(-((((p[0] + 1.3 - ((t * 0.78) % 3.0)) / 0.28) ** 2)));
      return 0.85 + 0.2 * airborne + 0.45 * glint;
    }
    if (j < O_GO) {
      const tag = mFin.tags[j - O_FI];
      if (tag === 'strobe') return strobePulse(t, 2.0);
      if (tag === 'port' || tag === 'starboard') return 1.35;
      return 0.95;
    }
    if (j < O_PL) {
      const tag = mGon.tags[j - O_GO];
      if (tag === 'lamp') return 1.1 + 0.55 * airborne;
      if (tag === 'cabin') return 0.9 + 0.45 * smooth((t - 0.8) / 1.8);
      return 1.0;
    }
    if (j < O_MA) return 0.9 + 0.45 * smooth(t / 2.2);
    // Ankermast: Dockring blitzt beim Ablegen auf, danach ruhiges Bodenleuchtfeuer
    const tag = mMast.tags[j - O_MA];
    if (tag === 'collar') return 1.05 + 0.8 * Math.exp(-(((t - RISE_T0) / 0.6) ** 2)) + 0.25 * Math.sin(t * 3.2);
    if (tag === 'pad') return 0.72 + 0.35 * Math.sin(t * 2.0 + mMast.pts[j - O_MA][0]);
    return 0.92;
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.0, 6.8, 10.6, 13.5, HOLD_STORY].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('huelle', litPts.slice(0, O_FI), { rigid: true }),
    part('leitwerk', litPts.slice(O_FI, O_GO), { rigid: true }),
    part('gondel', litPts.slice(O_GO, O_PL), { rigid: true }),
    part('propellerL', litPts.slice(O_PL, O_PR), { rigid: true }),
    part('propellerR', litPts.slice(O_PR, O_MA), { rigid: true }),
    part('mast', litPts.slice(O_MA), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Zeppelin steigt vom Ankermast auf',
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

export const builders = { zeppelin3d, zeppelinStory };
