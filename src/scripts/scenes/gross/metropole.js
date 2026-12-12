// Hafen-Metropole — panoramische 3D-Skyline über drei Tiefenebenen mit Schrägseilbrücke (ab 1200 Drohnen, CAP = 1000).
// Gebaut als offenes architektonisches Linienskelett (kit.js): gestaffelte Hochhäuser und Stufentürme auf drei
// Z-Ebenen, ikonische Schrägseilbrücke mit zwei Pylonen und Seilharfen im Vordergrund, leuchtender Expresszug auf
// der Brücke, schimmernde Wasserspiegelung darunter und himmelwärts strahlende Lichtkegel.
//
//   harborMetropolis3d:    Panoramaschwenk mit Tiefenparallaxe, Expresszug quert die Brücke, Lichtstrahlen wandern.
//   harborMetropolisStory: Abenddämmerung → Skyline & Brücke erwachen → Expresszug quert → Himmelsstrahlen-Finale.
import { TAU, GOLD, WARM, ORANGE, RED, CYAN, BLUE, DIAMOND, VIOLET, mix, smooth, yaw, roll, pitch, chase, sparkle, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 1000;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

const WATER_Y = -0.34;
const DECK_Y = -0.18;
const BRIDGE_Z = 0.52;

function rectY(x0, x1, y, z0, z1) {
  return { pts: [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], closed: true };
}

function towerEdges(x0, x1, y0, y1, z0, z1, floors = 0, spire = 0) {
  const e = [
    rectY(x0, x1, y1, z0, z1),
    [[x0, y0, z0], [x0, y1, z0]],
    [[x1, y0, z0], [x1, y1, z0]],
    [[x1, y0, z1], [x1, y1, z1]],
    [[x0, y0, z1], [x0, y1, z1]],
  ];
  for (let i = 1; i <= floors; i++) {
    const y = lerp(y0, y1, i / (floors + 1));
    e.push([[x0, y, z1], [x1, y, z1]]);
  }
  if (spire > 0) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    e.push([[cx, y1, cz], [cx, y1 + spire, cz]]);
  }
  return e;
}

// ---------------------------------------------------------------------------------------------------------------------
// Skyline über 3 Tiefenebenen (hinten z = -0.68, Mitte z = -0.24, vorn Uferpromenade z = +0.16)
// ---------------------------------------------------------------------------------------------------------------------
function skylineParts() {
  const back = [
    ...towerEdges(-1.38, -1.04, WATER_Y, 0.56, -0.82, -0.54, 3, 0),
    ...towerEdges(-0.56, -0.18, WATER_Y, 0.96, -0.84, -0.52, 5, 0.34), // Supertall-Nadel
    ...towerEdges(0.34, 0.72, WATER_Y, 0.78, -0.82, -0.54, 4, 0.16),   // Stufenkrone
    ...towerEdges(1.06, 1.42, WATER_Y, 0.62, -0.80, -0.54, 3, 0),
  ];
  // Gestufte Krönung auf dem Stufenturm
  back.push(...towerEdges(0.42, 0.64, 0.78, 0.94, -0.76, -0.60, 0, 0));

  const mid = [
    ...towerEdges(-1.54, -1.24, WATER_Y, 0.32, -0.36, -0.12, 2, 0),
    ...towerEdges(-0.98, -0.64, WATER_Y, 0.58, -0.38, -0.10, 3, 0.12),
    ...towerEdges(-0.10, 0.24, WATER_Y, 0.50, -0.36, -0.10, 3, 0),
    ...towerEdges(0.76, 1.06, WATER_Y, 0.44, -0.36, -0.12, 2, 0),
    ...towerEdges(1.30, 1.56, WATER_Y, 0.28, -0.34, -0.12, 1, 0),
  ];

  // Uferpromenade + modernes Wellen-Kulturhaus links + Hafenturm rechts
  const waveRoof = (z) => Array.from({ length: 19 }, (_, i) => {
    const u = i / 18, x = lerp(-1.32, -0.74, u);
    return [x, WATER_Y + 0.26 + 0.08 * Math.sin(u * Math.PI * 2), z];
  });
  const front = [
    [[-1.62, WATER_Y, 0.22], [1.62, WATER_Y, 0.22]],
    waveRoof(0.06), waveRoof(0.22),
    [[-1.32, WATER_Y, 0.22], [-1.32, WATER_Y + 0.26, 0.22]],
    [[-0.74, WATER_Y, 0.22], [-0.74, WATER_Y + 0.26, 0.22]],
    ...towerEdges(1.16, 1.34, WATER_Y, 0.18, 0.06, 0.20, 1, 0.08),
  ];

  return [
    curves('back', back, { w: 0.95 }),
    curves('mid', mid, { w: 1.0 }),
    curves('front', front, { w: 0.95 }),
    spot('beacon', [-0.37, 1.31, -0.68], 2, 0.022),
    spot('beacon', [0.53, 1.11, -0.68], 2, 0.022),
    spot('beacon', [-0.81, 0.71, -0.24], 1, 0.02),
  ];
}

// Ikonische Schrägseilbrücke über die gesamte Hafenbreite
const PYLONS = [-0.64, 0.64];
const PYLON_TOP = 0.62;

function bridgeParts() {
  const xMin = -1.62, xMax = 1.62;
  const deck = [
    [[xMin, DECK_Y, BRIDGE_Z - 0.055], [xMax, DECK_Y, BRIDGE_Z - 0.055]],
    [[xMin, DECK_Y, BRIDGE_Z + 0.055], [xMax, DECK_Y, BRIDGE_Z + 0.055]],
    [[xMin, DECK_Y - 0.045, BRIDGE_Z], [xMax, DECK_Y - 0.045, BRIDGE_Z]],
  ];
  const pylons = [];
  const cables = [];
  for (const px of PYLONS) {
    // A-förmiger Brückenpylon mit Querriegel
    pylons.push(
      [[px, WATER_Y - 0.08, BRIDGE_Z - 0.14], [px, PYLON_TOP, BRIDGE_Z]],
      [[px, WATER_Y - 0.08, BRIDGE_Z + 0.14], [px, PYLON_TOP, BRIDGE_Z]],
      [[px, DECK_Y + 0.22, BRIDGE_Z - 0.09], [px, DECK_Y + 0.22, BRIDGE_Z + 0.09]],
    );
    // 5 Seilharfen je Seite pro Pylon
    for (let i = 1; i <= 5; i++) {
      const yTop = lerp(DECK_Y + 0.34, PYLON_TOP - 0.03, i / 5);
      const dx = 0.14 + i * 0.115;
      cables.push([[px, yTop, BRIDGE_Z], [px - dx, DECK_Y, BRIDGE_Z]]);
      cables.push([[px, yTop, BRIDGE_Z], [px + dx, DECK_Y, BRIDGE_Z]]);
    }
  }
  return [
    curves('deck', deck, { w: 1.05 }),
    curves('pylon', pylons, { w: 1.2 }),
    curves('cable', cables, { w: 0.92 }),
    ...PYLONS.map((px) => spot('pylonCap', [px, PYLON_TOP + 0.025, BRIDGE_Z], 2, 0.02)),
  ];
}

// Gleitender 5-teiliger Licht-Expresszug auf der Brücke (im lokalen Rahmen um x = 0)
function trainParts() {
  const len = 0.52, y0 = DECK_Y + 0.04, y1 = DECK_Y + 0.11, hz = 0.032;
  const lines = [
    [[-len / 2, y0, BRIDGE_Z + hz], [len / 2, y0, BRIDGE_Z + hz]],
    [[-len / 2 + 0.03, y1, BRIDGE_Z + hz], [len / 2 - 0.04, y1, BRIDGE_Z + hz], [len / 2, y0, BRIDGE_Z + hz]],
    [[-len / 2, y0, BRIDGE_Z - hz], [len / 2, y0, BRIDGE_Z - hz]],
    [[-len / 2 + 0.03, y1, BRIDGE_Z - hz], [len / 2 - 0.04, y1, BRIDGE_Z - hz], [len / 2, y0, BRIDGE_Z - hz]],
  ];
  return [curves('train', lines, { w: 1.1 }), spot('trainNose', [len / 2 + 0.015, y0 + 0.03, BRIDGE_Z], 2, 0.02, [1, 0, 0])];
}

// Schimmernde Wasserspiegelungen unter der Skyline und den Brückenpylonen
function waterParts() {
  const lines = [];
  // Waagerechte Spiegelungsbänder in gestaffelter Tiefe
  const rows = [
    [-1.42, 1.42, WATER_Y - 0.10, 0.36],
    [-1.24, 1.24, WATER_Y - 0.22, 0.44],
    [-0.96, 0.96, WATER_Y - 0.34, 0.50],
    [-0.64, 0.64, WATER_Y - 0.45, 0.54],
  ];
  for (const [x0, x1, y, z] of rows) lines.push([[x0, y, z], [x1, y, z]]);
  // Senkrechte Lichtspiegelung der Brückenpylone und Supertalls im Wasser
  for (const [px, z, d] of [[-0.64, BRIDGE_Z, 0.38], [0.64, BRIDGE_Z, 0.38], [-0.37, 0.0, 0.32], [0.53, 0.0, 0.28]]) {
    lines.push([[px, WATER_Y - 0.05, z], [px, WATER_Y - 0.05 - d, z]]);
  }
  return [curves('water', lines, { w: 0.95 })];
}

// 4 vertikale Himmelsstrahlen (Sky-Beams), die von den Türmen in den Nachthimmel ragen
const BEAMS = [
  { x: -1.10, y0: 0.52, z: -0.58, tilt: -0.18 },
  { x: -0.37, y0: 0.96, z: -0.68, tilt: -0.07 },
  { x: 0.53, y0: 0.94, z: -0.68, tilt: 0.08 },
  { x: 1.24, y0: 0.60, z: -0.58, tilt: 0.18 },
];

function beamSlots(count) {
  const per = share(count, [1, 1.15, 1.15, 1]);
  const out = [];
  per.forEach((c, bi) => {
    for (let i = 0; i < c; i++) {
      out.push({ bi, u: (i + 0.5) / Math.max(1, c) });
    }
  });
  return out;
}

function beamPos(slot, spread, o) {
  const B = BEAMS[slot.bi];
  const h = 0.62 * slot.u;
  const a = B.tilt * spread;
  o[0] = B.x + Math.sin(a) * h;
  o[1] = B.y0 + 0.09 + Math.cos(a) * h;
  o[2] = B.z - 0.06;
  return o;
}

function skyColor(tag, p) {
  if (tag === 'beacon') return RED;
  if (tag === 'back') return mix(BLUE, VIOLET, 0.32 + 0.38 * Math.max(0, (p[1] + 0.34) / 1.4));
  if (tag === 'mid') return mix(CYAN, DIAMOND, 0.25 + 0.4 * Math.max(0, (p[1] + 0.34) / 0.95));
  return mix(GOLD, WARM, 0.35);
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Panoramische Hafen-Metropole mit Brücke, Expresszug und Sky-Beams
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;

function harborMetropolis3d(n, caption) {
  const k = Math.min(n, CAP);
  const [nSky, nBr, nTr, nWat, nBeam] = share(k, [0.46, 0.27, 0.07, 0.12, 0.08]);
  const mSky = assemble(skylineParts(), nSky);
  const mBr = assemble(bridgeParts(), nBr);
  const mTr = assemble(trainParts(), nTr);
  const mWat = assemble(waterParts(), nWat);
  const sBeam = beamSlots(nBeam);

  const O_BR = nSky, O_TR = O_BR + nBr, O_WA = O_TR + nTr, O_BE = O_WA + nWat;
  const cols = [
    ...mSky.pts.map((p, i) => skyColor(mSky.tags[i], p)),
    ...mBr.pts.map((_, i) => (mBr.tags[i] === 'pylon' || mBr.tags[i] === 'pylonCap' ? GOLD : mBr.tags[i] === 'deck' ? mix(GOLD, WARM, 0.35) : mix(CYAN, DIAMOND, 0.35))),
    ...mTr.pts.map((_, i) => (mTr.tags[i] === 'trainNose' ? WARM : mix(GOLD, ORANGE, 0.2))),
    ...mWat.pts.map((p) => (Math.abs(Math.abs(p[0]) - 0.64) < 0.08 ? mix(GOLD, CYAN, 0.35) : mix(BLUE, CYAN, 0.45))),
    ...sBeam.map((b) => mix(GOLD, CYAN, b.u * 0.65)),
  ];

  // Expresszug fährt ruhig & streng monoton von links nach rechts über die gesamte Brücke
  const trainX = (t) => lerp(-1.18, 1.18, ease(t / HOLD_3D));

  const pose = (j, t, o) => {
    if (j < O_BR) {
      const p = mSky.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O_TR) {
      const p = mBr.pts[j - O_BR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O_WA) {
      const p = mTr.pts[j - O_TR];
      o[0] = p[0] + trainX(t); o[1] = p[1]; o[2] = p[2];
    } else if (j < O_BE) {
      const p = mWat.pts[j - O_WA];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else {
      beamPos(sBeam[j - O_BE], 1 + 0.35 * Math.sin((t * TAU) / 10), o);
    }
    yaw(o, 0.26 * Math.sin((t * TAU) / 18));
    pitch(o, 0.14);
    return o;
  };

  const light = (j, t) => {
    if (j < O_BR) {
      const tag = mSky.tags[j], p = mSky.pts[j];
      if (tag === 'beacon') return (t % 1.8) < 0.35 ? 1.55 : 0.4;
      const sweep = Math.exp(-((((p[0] + 1.8 - ((t * 0.52) % 3.8)) / 0.36) ** 2)));
      return 0.92 + 0.42 * sweep;
    }
    if (j < O_TR) {
      const p = mBr.pts[j - O_BR];
      const near = Math.exp(-(((p[0] - trainX(t)) / 0.38) ** 2));
      return 0.92 + 0.55 * near;
    }
    if (j < O_WA) return 1.55;
    if (j < O_BE) {
      const p = mWat.pts[j - O_WA];
      return 0.55 + 0.45 * sparkle(j, t, 0.5, 1.35) + 0.3 * Math.exp(-(((p[0] - trainX(t)) / 0.45) ** 2));
    }
    const b = sBeam[j - O_BE];
    return (1 - 0.35 * b.u) * chase(b.u, t + b.bi * 0.4, 0.55, 0.45, 0.5, 1.65);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.5, 7.0, 10.5, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('skyline', litPts.slice(0, O_BR), { rigid: true }),
    part('bruecke', litPts.slice(O_BR, O_TR), { rigid: true }),
    part('zug', litPts.slice(O_TR, O_WA), { rigid: true }),
    part('wasser', litPts.slice(O_WA, O_BE), { rigid: true }),
    part('strahlen', litPts.slice(O_BE), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Hafen-Metropole mit Schrägseilbrücke',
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
// 3D+ Story: Abenddämmerung → Brücke & Expresszug queren → Himmelsstrahlen-Finale
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_STORY = 17;

function harborMetropolisStory(n, caption) {
  const k = Math.min(n, CAP);
  const [nSky, nBr, nTr, nWat, nBeam] = share(k, [0.45, 0.27, 0.07, 0.12, 0.09]);
  const mSky = assemble(skylineParts(), nSky);
  const mBr = assemble(bridgeParts(), nBr);
  const mTr = assemble(trainParts(), nTr);
  const mWat = assemble(waterParts(), nWat);
  const sBeam = beamSlots(nBeam);

  const O_BR = nSky, O_TR = O_BR + nBr, O_WA = O_TR + nTr, O_BE = O_WA + nWat;
  const cols = [
    ...mSky.pts.map((p, i) => skyColor(mSky.tags[i], p)),
    ...mBr.pts.map((_, i) => (mBr.tags[i] === 'pylon' || mBr.tags[i] === 'pylonCap' ? GOLD : mBr.tags[i] === 'deck' ? mix(GOLD, WARM, 0.35) : mix(CYAN, DIAMOND, 0.35))),
    ...mTr.pts.map((_, i) => (mTr.tags[i] === 'trainNose' ? WARM : mix(GOLD, ORANGE, 0.2))),
    ...mWat.pts.map((p) => (Math.abs(Math.abs(p[0]) - 0.64) < 0.08 ? mix(GOLD, CYAN, 0.35) : mix(BLUE, CYAN, 0.45))),
    ...sBeam.map((b) => mix(GOLD, CYAN, b.u * 0.65)),
  ];

  const TRAIN_T0 = 4.0, TRAIN_DUR = 7.6, FINALE_T0 = 11.6;
  const trainX = (t) => lerp(-1.26, 1.26, ease((t - TRAIN_T0) / TRAIN_DUR));
  // Himmelsstrahlen fächern sich im Finale monoton nach außen auf
  const beamFan = (t) => lerp(0.35, 1.45, ease((t - FINALE_T0) / 4.2));
  const yawAt = (t) => -0.22 + 0.48 * ease((t - FINALE_T0) / 5.0);

  const pose = (j, t, o) => {
    if (j < O_BR) {
      const p = mSky.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O_TR) {
      const p = mBr.pts[j - O_BR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O_WA) {
      const p = mTr.pts[j - O_TR];
      o[0] = p[0] + trainX(t); o[1] = p[1]; o[2] = p[2];
    } else if (j < O_BE) {
      const p = mWat.pts[j - O_WA];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else {
      beamPos(sBeam[j - O_BE], beamFan(t), o);
    }
    yaw(o, yawAt(t));
    pitch(o, 0.14);
    return o;
  };

  const light = (j, t) => {
    const finale = smooth((t - FINALE_T0) / 1.2);
    if (j < O_BR) {
      const tag = mSky.tags[j], p = mSky.pts[j];
      if (tag === 'beacon') return (t % 1.8) < 0.35 ? 1.55 : 0.4;
      // Skyline erwacht Etage für Etage von unten nach oben
      const rise = smooth((t - 0.5 - (p[1] - WATER_Y) * 1.4) / 1.0);
      const pulse = finale * 0.45 * Math.exp(-((((p[0] + 1.8 - ((t - FINALE_T0) * 1.1)) / 0.35) ** 2)));
      return 0.32 + 0.72 * rise + pulse;
    }
    if (j < O_TR) {
      const p = mBr.pts[j - O_BR];
      const brOn = smooth((t - 2.6 - (p[0] + 1.6) * 0.35) / 0.8);
      const trainGlow = Math.exp(-(((p[0] - trainX(t)) / 0.36) ** 2)) * smooth((t - TRAIN_T0) / 0.6);
      return 0.35 + 0.65 * brOn + 0.68 * trainGlow;
    }
    if (j < O_WA) return 0.4 + 1.25 * smooth((t - TRAIN_T0 + 0.4) / 0.8);
    if (j < O_BE) {
      const p = mWat.pts[j - O_WA];
      const wake = smooth((t - 1.4) / 1.8);
      return 0.22 + wake * (0.45 + 0.45 * sparkle(j, t, 0.5, 1.35) + 0.35 * Math.exp(-(((p[0] - trainX(t)) / 0.42) ** 2)));
    }
    // Himmelsstrahlen zünden im Finale und strahlen aufwärts
    const b = sBeam[j - O_BE];
    const on = smooth((t - FINALE_T0 - b.u * 0.8) / 0.6);
    return 0.14 + on * (1 - 0.25 * b.u) * chase(b.u, t, 0.72, 0.42, 0.55, 1.75);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 4.0, 8.0, 12.0, HOLD_STORY].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('skyline', litPts.slice(0, O_BR), { rigid: true }),
    part('bruecke', litPts.slice(O_BR, O_TR), { rigid: true }),
    part('zug', litPts.slice(O_TR, O_WA), { rigid: true }),
    part('wasser', litPts.slice(O_WA, O_BE), { rigid: true }),
    part('strahlen', litPts.slice(O_BE), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Hafen-Metropole erwacht zum Lichterfinale',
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

export const builders = { harborMetropolis3d, harborMetropolisStory };
