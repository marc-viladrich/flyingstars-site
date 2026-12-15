// Hafen-Metropole — luftige 3D-Skyline über gestaffelte Tiefenebenen mit Schrägseilbrücke (CAP = 580).
// Bewusst auf Laptop-Schärfe und klaren Dunkelraum abgestimmt: drei ikonische Hintertürme mit weiten
// Himmelslücken, drei versetzte Mittelbauten, eine klar gegliederte Schrägseilbrücke mit zwei A-Pylonen und
// je vier weit gespannten Seilen pro Seite, ein schlanker Licht-Expresszug (~22 Drohnen ohne Überstrahlen),
// ruhige Wasserspiegelung und sanft in den Nachthimmel auslaufende Lichtstrahlen.
//
//   harborMetropolis3d:    Panoramaschwenk mit Tiefenparallaxe, Expresszug quert die Brücke, Lichtstrahlen wandern.
//   harborMetropolisStory: Abenddämmerung → Skyline & Brücke erwachen → Expresszug quert → Himmelsstrahlen-Finale.
import { TAU, GOLD, WARM, ORANGE, RED, CYAN, BLUE, DIAMOND, VIOLET, mix, smooth, yaw, pitch, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';
import { t as message } from '../../../i18n/ui.mjs';
import { posedBeat } from '../contour.js';
import { CITY_COUNT, FACADE_POINTS, FLOORS } from '../formation-budgets.js';

const CAP = 580;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

const WATER_Y = -0.34;
const DECK_Y = -0.18;
const BRIDGE_Z = 0.54;
const PYLONS = [-0.72, 0.72];
const PYLON_TOP = 0.62;

function rectY(x0, x1, y, z0, z1) {
  return { pts: [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], closed: true };
}

/** Offenes Hochhaus-Skelett: Dachrahmen, vier Ecken, 1–2 klare Etagenlinien vorn und optionale Turmspitze. */
function towerEdges(x0, x1, y0, y1, z0, z1, floors = 1, spire = 0) {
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

function partsLength(parts) {
  let total = 0;
  for (const p of parts) {
    if (!p.lines) continue;
    const w = p.w ?? 1;
    for (const l of p.lines) {
      const pts = l.pts ?? l;
      for (let i = 1; i < pts.length; i++) {
        total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], (pts[i][2] || 0) - (pts[i - 1][2] || 0)) * w;
      }
      if (l.closed && pts.length > 2) {
        const a = pts[0], b = pts[pts.length - 1];
        total += Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)) * w;
      }
    }
  }
  return total;
}

// ---------------------------------------------------------------------------------------------------------------------
// Aufgelockerte Skyline: 3 ikonische Hintertürme + 3 klar abgesetzte Mittelbauten mit echtem Dunkelraum dazwischen
// ---------------------------------------------------------------------------------------------------------------------
function skylineParts() {
  const back = [
    ...towerEdges(-1.52, -1.16, WATER_Y, 0.58, -0.82, -0.56, 1, 0.10), // linker Hafenturm
    ...towerEdges(-0.50, -0.10, WATER_Y, 0.96, -0.84, -0.54, 2, 0.34), // Supertall-Nadel
    ...towerEdges(0.60, 1.00, WATER_Y, 0.78, -0.82, -0.56, 2, 0),      // Stufenkrone
    ...towerEdges(0.68, 0.92, 0.78, 0.94, -0.76, -0.62, 0, 0.16),      // gestufte Krone + Antenne
  ];

  // Drei klar getrennte Mittelbauten in den Lücken der Hintertürme (null Überlagerungs-Wirrwarr)
  const mid = [
    ...towerEdges(-1.04, -0.70, WATER_Y, 0.44, -0.34, -0.12, 1, 0),
    ...towerEdges(0.06, 0.42, WATER_Y, 0.50, -0.34, -0.12, 2, 0),
    ...towerEdges(1.22, 1.56, WATER_Y, 0.42, -0.32, -0.12, 1, 0),
  ];

  // Eine einzige klare Uferpromenaden-Linie als ruhige Horizont-Basis
  const front = [
    [[-1.72, WATER_Y, 0.18], [1.72, WATER_Y, 0.18]],
  ];

  return [
    curves('back', back, { w: 0.95 }),
    curves('mid', mid, { w: 1.0 }),
    curves('front', front, { w: 0.85 }),
    spot('beacon', [-0.30, 1.31, -0.69], 1, 0.02),
    spot('beacon', [0.80, 1.11, -0.69], 1, 0.02),
  ];
}

// Klare Schrägseilbrücke: 2-Linien-Deck, 2 A-Pylone, je 4 sauber getrennte Schrägseile pro Seite
function bridgeParts() {
  const xMin = -1.72, xMax = 1.72;
  const deck = [
    [[xMin, DECK_Y, BRIDGE_Z - 0.045], [xMax, DECK_Y, BRIDGE_Z - 0.045]],
    [[xMin, DECK_Y, BRIDGE_Z + 0.045], [xMax, DECK_Y, BRIDGE_Z + 0.045]],
  ];
  const pylons = [];
  const cables = [];
  for (const px of PYLONS) {
    // Klar lesbarer A-Pylon sowohl von vorn (leichte x-Spreizung) als auch im 3/4-Schwenk (z-Tiefe)
    pylons.push(
      [[px - 0.075, WATER_Y - 0.06, BRIDGE_Z - 0.11], [px, PYLON_TOP, BRIDGE_Z]],
      [[px + 0.075, WATER_Y - 0.06, BRIDGE_Z + 0.11], [px, PYLON_TOP, BRIDGE_Z]],
      [[px - 0.045, DECK_Y + 0.24, BRIDGE_Z - 0.06], [px + 0.045, DECK_Y + 0.24, BRIDGE_Z + 0.06]],
    );
    // 4 gut getrennte Schrägseile je Seite (luftig und architektonisch präzise)
    for (let i = 1; i <= 4; i++) {
      const yTop = lerp(DECK_Y + 0.34, PYLON_TOP - 0.04, i / 4);
      const dx = 0.18 + i * 0.155;
      cables.push([[px, yTop, BRIDGE_Z], [px - dx, DECK_Y, BRIDGE_Z]]);
      cables.push([[px, yTop, BRIDGE_Z], [px + dx, DECK_Y, BRIDGE_Z]]);
    }
  }
  return [
    curves('deck', deck, { w: 1.0 }),
    curves('pylon', pylons, { w: 1.15 }),
    curves('cable', cables, { w: 0.90 }),
    ...PYLONS.map((px) => spot('pylonCap', [px, PYLON_TOP + 0.025, BRIDGE_Z], 1, 0.02)),
  ];
}

// Schlanker, lesbarer Licht-Expresszug (~22 Drohnen: klare obere & untere Stromlinie + 1 Scheinwerfer, null Weiß-Blob!)
function trainParts() {
  const len = 0.62, y0 = DECK_Y + 0.042, y1 = DECK_Y + 0.102, zF = BRIDGE_Z + 0.025;
  const lines = [
    [[-len / 2, y0, zF], [len / 2, y0, zF]],
    [[-len / 2 + 0.04, y1, zF], [len / 2 - 0.07, y1, zF], [len / 2, y0, zF]],
  ];
  return [
    curves('train', lines, { w: 1.0 }),
    spot('trainNose', [len / 2 + 0.02, y0 + 0.02, zF], 1, 0.018, [1, 0, 0]),
  ];
}

// Luftige Wasserspiegelung: 3 ruhige horizontale Schimmerlinien + 2 Pylon-Spiegelungen
function waterParts() {
  const lines = [
    [[-1.48, WATER_Y - 0.13, 0.38], [1.48, WATER_Y - 0.13, 0.38]],
    [[-1.18, WATER_Y - 0.27, 0.46], [1.18, WATER_Y - 0.27, 0.46]],
    [[-0.82, WATER_Y - 0.41, 0.52], [0.82, WATER_Y - 0.41, 0.52]],
    // Zwei klare senkrechte Pylon-Spiegelungen im Hafenwasser
    [[PYLONS[0], WATER_Y - 0.06, BRIDGE_Z], [PYLONS[0], WATER_Y - 0.42, BRIDGE_Z]],
    [[PYLONS[1], WATER_Y - 0.06, BRIDGE_Z], [PYLONS[1], WATER_Y - 0.42, BRIDGE_Z]],
  ];
  return [curves('water', lines, { w: 0.85 })];
}

// 3 sanfte Himmelsstrahlen über den drei Haupttürmen (weich nach oben auslaufend)
const BEAMS = [
  { x: -1.34, y0: 0.68, z: -0.69, tilt: -0.20 },
  { x: -0.30, y0: 1.32, z: -0.69, tilt: -0.04 },
  { x: 0.80, y0: 1.12, z: -0.69, tilt: 0.18 },
];

function beamSlots(count) {
  const per = share(count, [1, 1.15, 1]);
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
  const h = 0.12 + 0.62 * slot.u;
  const a = B.tilt * spread;
  o[0] = B.x + Math.sin(a) * h;
  o[1] = B.y0 + Math.cos(a) * h;
  o[2] = B.z - 0.05;
  return o;
}

function skyColor(tag, p) {
  if (tag === 'beacon') return RED;
  if (tag === 'back') return mix(BLUE, VIOLET, 0.28 + 0.36 * Math.max(0, (p[1] + 0.34) / 1.4));
  if (tag === 'mid') return mix(BLUE, CYAN, 0.55 + 0.25 * Math.max(0, (p[1] + 0.34) / 0.85));
  return mix(CYAN, BLUE, 0.45);
}

/** Gemeinsame bogenlängenproportionale Montage: Expresszug fest schlank (~22 Drohnen), Rest ausgewogen verteilt. */
function buildMetropolis(k) {
  const pSky = skylineParts();
  const pBr = bridgeParts();
  const pTr = trainParts();
  const pWat = waterParts();

  const nTr = Math.max(14, Math.min(22, Math.round(k * 0.038)));
  const nBeam = Math.max(15, Math.min(21, Math.round(k * 0.036)));
  const rem = k - nTr - nBeam;
  const [nSky, nBr, nWat] = share(rem, [partsLength(pSky), partsLength(pBr), partsLength(pWat) * 0.72]);

  const mSky = assemble(pSky, nSky);
  const mBr = assemble(pBr, nBr);
  const mTr = assemble(pTr, nTr);
  const mWat = assemble(pWat, nWat);
  const sBeam = beamSlots(nBeam);

  const O_BR = nSky, O_TR = O_BR + nBr, O_WA = O_TR + nTr, O_BE = O_WA + nWat;
  const cols = [
    ...mSky.pts.map((p, i) => skyColor(mSky.tags[i], p)),
    ...mBr.pts.map((_, i) => (
      mBr.tags[i] === 'pylon' || mBr.tags[i] === 'pylonCap'
        ? GOLD
        : mBr.tags[i] === 'deck'
          ? mix(GOLD, ORANGE, 0.28)
          : mix(GOLD, WARM, 0.48)
    )),
    ...mTr.pts.map((_, i) => (mTr.tags[i] === 'trainNose' ? WARM : mix(ORANGE, GOLD, 0.35))),
    ...mWat.pts.map((p) => (
      Math.abs(Math.abs(p[0]) - Math.abs(PYLONS[0])) < 0.06
        ? mix(GOLD, BLUE, 0.45)
        : mix(BLUE, CYAN, 0.40)
    )),
    ...sBeam.map((b) => mix(CYAN, DIAMOND, 0.25 + b.u * 0.45)),
  ];

  return { mSky, mBr, mTr, mWat, sBeam, O_BR, O_TR, O_WA, O_BE, cols };
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Panoramische Hafen-Metropole mit Brücke, Expresszug und sanften Sky-Beams
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;

function harborMetropolis3d(n, caption) {
  const k = Math.min(n, CAP);
  const { mSky, mBr, mTr, mWat, sBeam, O_BR, O_TR, O_WA, O_BE, cols } = buildMetropolis(k);

  const trainX = (t) => lerp(-1.26, 1.26, ease(t / HOLD_3D));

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
      beamPos(sBeam[j - O_BE], 1 + 0.30 * Math.sin((t * TAU) / 10), o);
    }
    yaw(o, 0.24 * Math.sin((t * TAU) / 18));
    pitch(o, 0.13);
    return o;
  };

  // Sanfte, laptop-freundliche Helligkeiten (0.38–1.05): keine überstrahlten Weiß-Flecken!
  const light = (j, t) => {
    if (j < O_BR) {
      const tag = mSky.tags[j], p = mSky.pts[j];
      if (tag === 'beacon') return (t % 2.0) < 0.35 ? 1.08 : 0.35;
      const sweep = Math.exp(-((((p[0] + 1.9 - ((t * 0.48) % 4.0)) / 0.40) ** 2)));
      return 0.78 + 0.24 * sweep;
    }
    if (j < O_TR) {
      const p = mBr.pts[j - O_BR];
      const near = Math.exp(-(((p[0] - trainX(t)) / 0.38) ** 2));
      return 0.80 + 0.24 * near;
    }
    if (j < O_WA) {
      return mTr.tags[j - O_TR] === 'trainNose' ? 1.05 : 0.96;
    }
    if (j < O_BE) {
      // Ruhige, gedimmte Wasserspiegelung (unter 0.56 -> bleibt weich unter lift())
      const p = mWat.pts[j - O_WA];
      const ripple = 0.06 * Math.sin(t * 1.9 + p[0] * 3.8);
      const trainReflect = 0.14 * Math.exp(-(((p[0] - trainX(t)) / 0.46) ** 2));
      return 0.38 + ripple + trainReflect;
    }
    // Himmelsstrahlen laufen nach oben sanft aus
    const b = sBeam[j - O_BE];
    const pulse = 0.14 * Math.exp(-((((b.u - ((t * 0.45 + b.bi * 0.33) % 1.3)) / 0.22) ** 2)));
    return Math.max(0.24, lerp(0.88, 0.30, b.u) + pulse);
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
// 3D+ Story: Abenddämmerung → Skyline & Brücke erwachen → Expresszug quert → Himmelsstrahlen-Finale
// ---------------------------------------------------------------------------------------------------------------------
// Ein Lichtimpuls läuft die Stadt entlang und die Fassaden hinauf. Jeder
// Punkt bleibt an seiner Etage. Der Fuß reagiert zuerst, die Dachkante
// federt nach. Die unterschiedlichen Höhen zeichnen die Silhouette.
function pulseCity() {
  const life = 12, pts = [], rows = [];
  const dusk = [59, 93, 231], ice = [64, 226, 255], rose = [240, 98, 211];
  for (const [tower, count] of FLOORS.entries()) {
    const center = (tower - (FLOORS.length - 1) / 2) * 0.238;
    for (let floor = 0; floor < count; floor++) {
      const row = { floor, center };
      rows.push(row);
      const h = floor / (count - 1);
      const tint = mix(mix(dusk, ice, h), rose, 0.5 + 0.45 * Math.sin(center * 3.3 - h * 2));
      for (let side = 0; side < FACADE_POINTS; side++) {
        const d = side - 3;
        const shade = d > 0 ? 0.64 : 1;
        const c = floor === count - 1 ? ice : tint;
        pts.push([center + (d + 0.5) * 0.033, floor * 0.043 - 0.63 - Math.abs(d) * 0.009,
          0.08 * Math.cos(center * 5) - Math.abs(d) * 0.036, ...c.map(v => Math.round(v * shade))]);
      }
    }
  }
  // Einmal je Etage und Frame berechnen. Eine breite mechanische Welle
  // läuft dem schmalen, warmweißen Leuchtkamm etwas hinterher.
  let last;
  function update(t) {
    last = t;
    const front = -1.65 + 3.95 * t / life;
    for (const row of rows) {
      const { floor, center } = row;
      const delay = front - center - floor * 0.021;
      const phase = 5.2 * delay;
      const crest = Math.exp(-((delay / 0.19) ** 2));
      const swell = Math.exp(-(((delay - 0.14) / 0.46) ** 2));
      const flex = floor / 30;
      row.dx = flex * (0.022 * Math.sin(phase - 0.6) + 0.028 * swell);
      row.dy = 0.084 * Math.sin(phase) + 0.22 * swell + 0.03 * Math.cos(3 * center);
      row.dz = 0.105 * Math.cos(phase) + 0.16 * swell * flex;
      row.crest = crest;
      row.trail = 0.88 * Math.exp(-(((delay - 0.29) / 0.37) ** 2));
    }
  }
  const flare = [255, 247, 215], amber = [255, 144, 48];
  return posedBeat({
    pts, drones: CITY_COUNT, caption: message('showConfigurator.metropole.wave'), shimmer: false,
    live(p, j, t, o) {
      if (last !== t) update(t);
      const row = rows[Math.floor(j / FACADE_POINTS)];
      o[0] += row.dx; o[1] += row.dy; o[2] += row.dz;
      o[3] = 0.84 + 0.34 * row.crest;
      for (let k = 0; k < 3; k++) {
        const c = lerp(p[3 + k], amber[k], row.trail);
        o[4 + k] = lerp(c, flare[k], row.crest);
      }
    },
  }, life);
}

const HOLD_STORY = 17;

function harborMetropolisStory(n, caption) {
  const k = Math.min(n, CAP);
  const { mSky, mBr, mTr, mWat, sBeam, O_BR, O_TR, O_WA, O_BE, cols } = buildMetropolis(k);

  const TRAIN_T0 = 4.0, TRAIN_DUR = 7.6, FINALE_T0 = 11.6;
  const trainX = (t) => lerp(-1.32, 1.32, ease((t - TRAIN_T0) / TRAIN_DUR));
  const beamFan = (t) => lerp(0.40, 1.35, ease((t - FINALE_T0) / 4.4));
  const yawAt = (t) => -0.20 + 0.44 * ease((t - FINALE_T0) / 5.0);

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
    pitch(o, 0.13);
    return o;
  };

  const light = (j, t) => {
    const finale = smooth((t - FINALE_T0) / 1.4);
    if (j < O_BR) {
      const tag = mSky.tags[j], p = mSky.pts[j];
      if (tag === 'beacon') return (t % 2.0) < 0.35 ? 1.08 : 0.35;
      const rise = smooth((t - 0.5 - (p[1] - WATER_Y) * 1.4) / 1.0);
      const pulse = finale * 0.22 * Math.exp(-((((p[0] + 1.9 - ((t - FINALE_T0) * 1.0)) / 0.38) ** 2)));
      return 0.32 + 0.54 * rise + pulse;
    }
    if (j < O_TR) {
      const p = mBr.pts[j - O_BR];
      const brOn = smooth((t - 2.6 - (p[0] + 1.7) * 0.32) / 0.8);
      const trainGlow = Math.exp(-(((p[0] - trainX(t)) / 0.38) ** 2)) * smooth((t - TRAIN_T0) / 0.6);
      return 0.34 + 0.50 * brOn + 0.22 * trainGlow;
    }
    if (j < O_WA) {
      const base = mTr.tags[j - O_TR] === 'trainNose' ? 1.05 : 0.96;
      return 0.35 + (base - 0.35) * smooth((t - TRAIN_T0 + 0.4) / 0.8);
    }
    if (j < O_BE) {
      const p = mWat.pts[j - O_WA];
      const wake = smooth((t - 1.4) / 1.8);
      const ripple = 0.05 * Math.sin(t * 1.9 + p[0] * 3.8);
      const trainReflect = 0.14 * Math.exp(-(((p[0] - trainX(t)) / 0.44) ** 2)) * smooth((t - TRAIN_T0) / 0.6);
      return 0.22 + wake * (0.20 + ripple + trainReflect);
    }
    const b = sBeam[j - O_BE];
    const on = smooth((t - FINALE_T0 - b.u * 0.8) / 0.7);
    return 0.16 + on * Math.max(0.20, lerp(0.76, 0.24, b.u));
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
    }, ...(n === CITY_COUNT ? [pulseCity()] : [])],
  };
}

export const builders = { harborMetropolis3d, harborMetropolisStory };
