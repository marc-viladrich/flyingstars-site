// Rennstrecke — 3D-GT-Sportwagen im Windkanal und auf der Steilkurve (großes Motiv, ab 800 Drohnen, CAP = 700).
// Gebaut als offenes 3D-Linienskelett (kit.js): flache Fastback-Karosserie mit seitlichen Lufteinlässen, Heckflügel,
// Diffusor, LED-Lichtleisten vorn/hinten, vier drehenden Speichenrädern, zwei geneigten Fahrbahnschienen mit Curbs
// und geschwungenen Strömungsbändern von der Nase über das Dach bis ins Heck. Schnelle Lichtläufe erzeugen das
// Fahrtempo, während die Drohnen selbst ruhig und fliegbar bleiben.
//
//   sportsCarTrack3d:    GT-Sportwagen im 3/4-Schwenk auf der Strecke, Räder drehen, Fahrtwind und Curbs jagen vorbei.
//   sportsCarTrackStory: Start auf der Strecke → Vollgas-Sprint durch den leuchtenden Zielbogen → Siegesleuchten.
import { TAU, GOLD, WARM, ORANGE, RED, CYAN, BLUE, DIAMOND, mix, smooth, yaw, roll, pitch, chase, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 700;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

const circleXY = (cx, cy, z, r, k = 32) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
  }),
  closed: true,
});

// ---------------------------------------------------------------------------------------------------------------------
// GT-Sportwagen im eigenen Rahmen (Nase +x, Heck -x, oben +y, z quer)
// ---------------------------------------------------------------------------------------------------------------------
const WX_F = 0.56, WX_R = -0.56, WY = -0.22, WR = 0.155;
const HALF = 0.34, ROAD_Y = WY - WR - 0.025;

function archPts(cx, r, k = 9) {
  return Array.from({ length: k }, (_, i) => {
    const a = Math.PI - (i / (k - 1)) * Math.PI;
    return [cx + Math.cos(a) * r, WY + Math.sin(a) * r];
  });
}

// Flache GT-Seitenkontur [x, y, Breitenfaktor] von hinten unten nach vorn und über das Fastback-Dach zurück
const PROFILE = [
  [-0.96, -0.24, 0.96],
  [-0.76, -0.25, 1.0],
  ...archPts(WX_R, WR + 0.04, 7).map(([x, y]) => [x, y, 1.02]),
  [-0.32, -0.25, 1.0],
  [0.32, -0.25, 1.0],
  ...archPts(WX_F, WR + 0.04, 7).map(([x, y]) => [x, y, 1.02]),
  [0.80, -0.25, 0.96],
  [1.04, -0.21, 0.84], // Frontsplitter
  [1.06, -0.13, 0.86], // Nase vorn
  [0.94, -0.05, 0.92], // Haubenansatz
  [0.54, 0.01, 0.94],  // Kotflügelkante
  [0.36, 0.03, 0.90],  // Windschutzscheibenfuß
  [0.06, 0.21, 0.68],  // Dachscheitel vorn
  [-0.24, 0.21, 0.68], // Dachscheitel hinten
  [-0.64, 0.08, 0.84], // Fastback-Heckscheibe
  [-0.96, 0.05, 0.94], // Heckdeckel
  [-1.02, -0.05, 0.96], // Heckabriss
  [-1.00, -0.18, 0.96], // Diffusor-Oberkante
];

const CROSS_IDX = [0, 17, 19, 21, 22, 23, 24, 25, 26]; // markante Querkanten in 3D

function carBodyParts() {
  const side = (s) => ({ pts: PROFILE.map(([x, y, f = 1]) => [x, y, s * HALF * f]), closed: true });
  const cross = CROSS_IDX.map((i) => {
    const [x, y, f = 1] = PROFILE[i];
    return [[x, y, -HALF * f], [x, y, HALF * f]];
  });
  // Seitliche Lufteinlässe (C-förmige Aero-Scoops auf beiden Flanken)
  const scoops = [1, -1].map((s) => [
    [0.18, -0.18, s * (HALF + 0.01)],
    [-0.14, -0.16, s * (HALF + 0.02)],
    [-0.22, -0.04, s * (HALF + 0.015)],
    [0.08, -0.02, s * (HALF * 0.96)],
  ]);
  // Fastback-Seitenscheiben und Mittelsteg
  const win = (s) => ({
    pts: [
      [0.32, 0.03, s * HALF * 0.88],
      [0.06, 0.185, s * HALF * 0.70],
      [-0.22, 0.185, s * HALF * 0.70],
      [-0.50, 0.09, s * HALF * 0.82],
      [-0.18, 0.03, s * HALF * 0.90],
    ],
    closed: true,
  });
  // Erhöhter GT-Heckflügel mit zwei Pylonen und Endplatten
  const wingY = 0.22, wingX0 = -1.04, wingX1 = -0.84, wingZ = HALF * 1.04;
  const wing = [
    [[wingX0, wingY, -wingZ], [wingX0, wingY, wingZ]],
    [[wingX1, wingY - 0.02, -wingZ], [wingX1, wingY - 0.02, wingZ]],
    [[wingX0, wingY - 0.05, wingZ], [wingX0, wingY + 0.05, wingZ], [wingX1, wingY + 0.03, wingZ]],
    [[wingX0, wingY - 0.05, -wingZ], [wingX0, wingY + 0.05, -wingZ], [wingX1, wingY + 0.03, -wingZ]],
    [[-0.90, 0.05, 0.16], [-0.94, wingY - 0.01, 0.16]],
    [[-0.90, 0.05, -0.16], [-0.94, wingY - 0.01, -0.16]],
  ];
  // LED-Scheinwerferleisten vorn, durchgehendes Rücklichtband + Diffusor-Finnen hinten
  const head = [1, -1].map((s) => [
    [1.03, -0.12, s * 0.16],
    [0.98, -0.09, s * 0.29],
  ]);
  const tail = [
    [[-1.02, -0.06, -HALF * 0.88], [-1.02, -0.06, HALF * 0.88]],
    [[-1.00, -0.22, -0.16], [-0.96, -0.16, -0.16]],
    [[-1.00, -0.22, 0.0], [-0.96, -0.16, 0.0]],
    [[-1.00, -0.22, 0.16], [-0.96, -0.16, 0.16]],
  ];
  return [
    curves('body', [side(1), side(-1), ...cross, ...scoops], { w: 1.05 }),
    curves('window', [win(1), win(-1), [[0.06, 0.185, HALF * 0.70], [0.06, 0.185, -HALF * 0.70]]], { w: 0.9 }),
    curves('wing', wing, { w: 1.0 }),
    curves('head', head, { w: 1.35 }),
    curves('tail', tail, { w: 1.35 }),
    spot('headCoreL', [1.04, -0.12, 0.23], 3, 0.022, [1, 0, 0]),
    spot('headCoreR', [1.04, -0.12, -0.23], 3, 0.022, [1, 0, 0]),
  ];
}

function axleParts(cx, tag) {
  const lines = [];
  for (const s of [1, -1]) {
    const z = s * (HALF + 0.025);
    lines.push(circleXY(cx, WY, z, WR, 32));
    lines.push(circleXY(cx, WY, z, WR * 0.42, 16));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.25;
      lines.push([
        [cx + Math.cos(a) * WR * 0.42, WY + Math.sin(a) * WR * 0.42, z],
        [cx + Math.cos(a) * WR * 0.94, WY + Math.sin(a) * WR * 0.94, z],
      ]);
    }
  }
  return [curves(tag, lines, { w: 1.0 })];
}

// 5 geschwungene 3D-Strömungsbänder (Nase → Haube → Dach → über den Flügel → Nachlauf)
function slipstreamParts() {
  const zLanes = [-0.28, -0.14, 0, 0.14, 0.28];
  const lines = zLanes.map((zl, li) => {
    const pts = [];
    const k = 28;
    const mid = 1 - Math.abs(zl) / 0.34;
    for (let i = 0; i <= k; i++) {
      const u = i / k; // 0 = weit vor der Nase, 1 = im Nachlauf hinter dem Heck
      const x = lerp(1.36, -1.58, u);
      // Aerodynamische Kontur über das Auto hinweg
      const noseRise = Math.exp(-(((x - 0.55) / 0.48) ** 2)) * 0.12;
      const roofArch = Math.exp(-(((x + 0.08) / 0.55) ** 2)) * (0.28 + 0.12 * mid);
      const wingKick = Math.exp(-(((x + 0.95) / 0.32) ** 2)) * 0.22;
      const wakeWave = x < -0.95 ? 0.035 * Math.sin((x + 0.95) * 4.5 + li) : 0;
      const y = -0.10 + noseRise + roofArch + wingKick + wakeWave + 0.05 * (1 - mid);
      const zSpread = zl * (1 + 0.28 * Math.max(0, (-x - 0.85) / 0.8));
      pts.push([x, y, zSpread]);
    }
    return pts;
  });
  return [curves('stream', lines, { w: 1.0 })];
}

// Zwei leicht überhöhte Fahrbahnschienen + Curbs + Mittellinie
function trackParts(xMin, xMax, banked = true) {
  const k = 32;
  const rail = (side, curb = false) =>
    Array.from({ length: k + 1 }, (_, i) => {
      const u = i / k, x = lerp(xMin, xMax, u);
      const curve = banked ? 0.14 * Math.sin((u - 0.5) * Math.PI) : 0;
      const bankY = banked && side < 0 ? 0.08 * Math.sin(u * Math.PI) : 0;
      const zOff = curb ? side * 0.68 : side * 0.58;
      return [x, ROAD_Y + bankY + (curb ? 0.015 : 0), zOff + curve];
    });
  const center = Array.from({ length: 24 }, (_, i) => {
    const u = i / 23, x = lerp(xMin, xMax, u);
    const curve = banked ? 0.14 * Math.sin((u - 0.5) * Math.PI) : 0;
    return [x, ROAD_Y, curve];
  });
  return [
    curves('rail', [rail(1, false), rail(-1, false)], { w: 1.0 }),
    curves('curb', [rail(1, true), rail(-1, true)], { w: 0.75 }),
    curves('dash', [center], { w: 0.7 }),
  ];
}

// Leuchtender Start-/Zielbogen für die Story-Fassung
function gantryParts(gx) {
  const W = 0.74, H = 0.96, D = 0.09;
  const arch = (dx) => [
    [gx + dx, ROAD_Y, -W],
    [gx + dx, ROAD_Y + H * 0.72, -W],
    [gx + dx, ROAD_Y + H, -W * 0.55],
    [gx + dx, ROAD_Y + H, W * 0.55],
    [gx + dx, ROAD_Y + H * 0.72, W],
    [gx + dx, ROAD_Y, W],
  ];
  const banner = [
    [[gx + D, ROAD_Y + H * 0.86, -W * 0.62], [gx + D, ROAD_Y + H * 0.86, W * 0.62]],
    [[gx - D, ROAD_Y + H * 0.86, -W * 0.62], [gx - D, ROAD_Y + H * 0.86, W * 0.62]],
    [[gx, ROAD_Y + 0.01, -W * 0.88], [gx, ROAD_Y + 0.01, W * 0.88]],
  ];
  return [curves('arch', [arch(-D), arch(D)], { w: 1.0 }), curves('banner', banner, { w: 1.1 })];
}

function bodyColor(tag, p) {
  if (tag === 'window') return mix(CYAN, DIAMOND, 0.35);
  if (tag === 'wing') return mix(GOLD, ORANGE, 0.35);
  if (tag === 'head' || tag.startsWith('headCore')) return DIAMOND;
  if (tag === 'tail') return RED;
  return mix(RED, ORANGE, 0.18 + 0.42 * Math.max(0, Math.min(1, (p[1] + 0.25) / 0.48)));
}

function streamColor(p) {
  const u = Math.max(0, Math.min(1, (1.36 - p[0]) / 2.94));
  return u < 0.5 ? mix(CYAN, DIAMOND, u * 0.6) : mix(GOLD, ORANGE, (u - 0.5) * 2);
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: GT-Sportwagen auf der Steilkurve mit Strömungsbändern
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 13;
const VIEW_PITCH = 0.22;

function sportsCarTrack3d(n, caption) {
  const k = Math.min(n, CAP);
  const [nBody, nWF, nWR, nStream, nTrack] = share(k, [0.40, 0.10, 0.10, 0.20, 0.20]);
  const mBody = assemble(carBodyParts(), nBody);
  const mWF = assemble(axleParts(WX_F, 'wf'), nWF);
  const mWR = assemble(axleParts(WX_R, 'wr'), nWR);
  const mStream = assemble(slipstreamParts(), nStream);
  const mTrack = assemble(trackParts(-1.62, 1.62, true), nTrack);

  const O_WF = nBody, O_WR = O_WF + nWF, O_ST = O_WR + nWR, O_TR = O_ST + nStream;
  const WHEEL_W = 2.4;

  const cols = [
    ...mBody.pts.map((p, i) => bodyColor(mBody.tags[i], p)),
    ...mWF.pts.map(() => mix(WARM, GOLD, 0.25)),
    ...mWR.pts.map(() => mix(WARM, GOLD, 0.25)),
    ...mStream.pts.map((p) => streamColor(p)),
    ...mTrack.pts.map((p, i) => {
      const t = mTrack.tags[i];
      if (t === 'curb') return Math.floor((p[0] + 2) * 3.5) % 2 === 0 ? RED : WARM;
      if (t === 'dash') return GOLD;
      return mix(BLUE, CYAN, 0.45);
    }),
  ];

  const pose = (j, t, o) => {
    if (j < O_WF) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1] + 0.009 * Math.sin((t * TAU) / 1.8); o[2] = p[2];
    } else if (j < O_WR) {
      const p = mWF.pts[j - O_WF];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, -WHEEL_W * t, WX_F, WY);
    } else if (j < O_ST) {
      const p = mWR.pts[j - O_WR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, -WHEEL_W * t, WX_R, WY);
    } else if (j < O_TR) {
      const p = mStream.pts[j - O_ST];
      o[0] = p[0]; o[1] = p[1] + 0.014 * Math.sin((t * TAU) / 3.2 + p[0] * 1.4); o[2] = p[2];
    } else {
      const p = mTrack.pts[j - O_TR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    }
    yaw(o, -0.44 + 0.26 * Math.sin((t * TAU) / 16));
    pitch(o, VIEW_PITCH);
    return o;
  };

  const light = (j, t) => {
    if (j < O_WF) {
      const tag = mBody.tags[j], p = mBody.pts[j];
      if (tag === 'head' || tag.startsWith('headCore')) return 1.45;
      if (tag === 'tail') return 1.3;
      return 0.95 + 0.42 * Math.exp(-((((p[0] + 1.2 - ((t * 1.15) % 2.8)) / 0.22) ** 2)));
    }
    if (j < O_ST) return 1.05;
    if (j < O_TR) {
      const p = mStream.pts[j - O_ST];
      // Schneller Fahrtwind-Lichtlauf von der Nase (+x) nach hinten (-x)
      return chase(-p[0], t, 2.2, 0.72, 0.35, 1.65);
    }
    const p = mTrack.pts[j - O_TR], tag = mTrack.tags[j - O_TR];
    if (tag === 'dash') return chase(-p[0], t, 2.6, 0.85, 0.28, 1.55);
    if (tag === 'curb') return chase(-p[0], t, 2.0, 1.1, 0.55, 1.35);
    return 0.82 + 0.35 * chase(-p[0], t, 2.4, 1.4, 0, 1);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.2, 6.5, 9.8, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('wagen', litPts.slice(0, O_WF), { rigid: true }),
    part('raederV', litPts.slice(O_WF, O_WR), { rigid: true }),
    part('raederH', litPts.slice(O_WR, O_ST), { rigid: true }),
    part('luftstrom', litPts.slice(O_ST, O_TR), { rigid: true }),
    part('strecke', litPts.slice(O_TR), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'GT-Sportwagen im Strömungskanal',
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
// 3D+ Story: Start → Vollgas-Sprint durch den Zielbogen → Siegesleuchten
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_STORY = 16;
const SPRINT_T0 = 3.2, SPRINT_DUR = 7.4;
const X_FROM = -0.72, X_TO = 0.56, GATE_X = 0.62;

function sportsCarTrackStory(n, caption) {
  const k = Math.min(n, CAP);
  const [nBody, nWF, nWR, nStream, nTrack, nGate] = share(k, [0.34, 0.085, 0.085, 0.17, 0.18, 0.14]);
  const mBody = assemble(carBodyParts(), nBody);
  const mWF = assemble(axleParts(WX_F, 'wf'), nWF);
  const mWR = assemble(axleParts(WX_R, 'wr'), nWR);
  const mStream = assemble(slipstreamParts(), nStream);
  const mTrack = assemble(trackParts(-1.92, 1.86, false), nTrack);
  const mGate = assemble(gantryParts(GATE_X), nGate);

  const O_WF = nBody, O_WR = O_WF + nWF, O_ST = O_WR + nWR, O_TR = O_ST + nStream, O_GA = O_TR + nTrack;
  const cols = [
    ...mBody.pts.map((p, i) => bodyColor(mBody.tags[i], p)),
    ...mWF.pts.map(() => mix(WARM, GOLD, 0.25)),
    ...mWR.pts.map(() => mix(WARM, GOLD, 0.25)),
    ...mStream.pts.map((p) => streamColor(p)),
    ...mTrack.pts.map((p, i) => (mTrack.tags[i] === 'curb' ? (Math.floor((p[0] + 3) * 3.2) % 2 === 0 ? RED : WARM) : mTrack.tags[i] === 'dash' ? GOLD : mix(BLUE, CYAN, 0.45))),
    ...mGate.pts.map((_, i) => (mGate.tags[i] === 'banner' ? GOLD : mix(CYAN, DIAMOND, 0.35))),
  ];

  const carX = (t) => lerp(X_FROM, X_TO, ease((t - SPRINT_T0) / SPRINT_DUR));
  // C²-glatter, rein monotoner Radwinkel: echtes Abrollen entlang des Sprintwegs (null Geschwindigkeitssprung)
  const wheelAngle = (t) => (carX(t) - X_FROM) / WR;
  // Monotoner Kamera-Schwenk erst im Ziel-Finale (kein Gegenlauf während des Sprints → keine Finte)
  const yawAt = (t) => -0.52 + 0.38 * ease((t - 10.8) / 4.6);

  const pose = (j, t, o) => {
    const dx = carX(t);
    if (j < O_WF) {
      const p = mBody.pts[j];
      o[0] = p[0] + dx; o[1] = p[1]; o[2] = p[2];
    } else if (j < O_WR) {
      const p = mWF.pts[j - O_WF];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, -wheelAngle(t), WX_F, WY);
      o[0] += dx;
    } else if (j < O_ST) {
      const p = mWR.pts[j - O_WR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, -wheelAngle(t), WX_R, WY);
      o[0] += dx;
    } else if (j < O_TR) {
      const p = mStream.pts[j - O_ST];
      o[0] = p[0] + dx; o[1] = p[1]; o[2] = p[2];
    } else if (j < O_GA) {
      const p = mTrack.pts[j - O_TR];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else {
      const p = mGate.pts[j - O_GA];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    }
    yaw(o, yawAt(t));
    pitch(o, VIEW_PITCH);
    return o;
  };

  const crossT = SPRINT_T0 + SPRINT_DUR * 0.62;
  const light = (j, t) => {
    const sprint = smooth((t - SPRINT_T0) / 1.0);
    if (j < O_WF) {
      const tag = mBody.tags[j], p = mBody.pts[j];
      if (tag === 'head' || tag.startsWith('headCore')) return 1.15 + 0.55 * smooth((t - 1.2) / 1.4);
      if (tag === 'tail') return 1.2 + 0.4 * Math.exp(-(((t - SPRINT_T0) / 0.6) ** 2));
      return 0.95 + 0.45 * sprint * Math.exp(-((((p[0] + 1.1 - ((t * 1.4) % 2.6)) / 0.24) ** 2)));
    }
    if (j < O_ST) return 1.0;
    if (j < O_TR) {
      const p = mStream.pts[j - O_ST];
      // Strömung erwacht erst beim Beschleunigen zu voller Kraft
      const wake = 0.22 + 0.78 * sprint;
      return wake * chase(-p[0], t, 2.4, 0.75, 0.45, 1.75);
    }
    if (j < O_GA) {
      const p = mTrack.pts[j - O_TR], tag = mTrack.tags[j - O_TR];
      const passed = smooth((carX(t) + 0.9 - p[0]) / 0.35);
      if (tag === 'dash') return 0.5 + 0.95 * passed * chase(-p[0], t, 2.1, 0.9, 0.55, 1.5);
      return 0.65 + 0.55 * passed;
    }
    // Zielbogen: blitzt bei Zieldurchfahrt goldhell auf und pulsiert im Finale
    const burst = Math.exp(-(((t - crossT) / 0.75) ** 2));
    const finale = smooth((t - crossT) / 0.9) * (0.35 * (0.5 + 0.5 * Math.sin((t - crossT) * 3.5)));
    return 0.85 + 0.85 * burst + finale;
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.2, 6.8, 10.6, 13.5, HOLD_STORY].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('wagen', litPts.slice(0, O_WF), { rigid: true }),
    part('raederV', litPts.slice(O_WF, O_WR), { rigid: true }),
    part('raederH', litPts.slice(O_WR, O_ST), { rigid: true }),
    part('luftstrom', litPts.slice(O_ST, O_TR), { rigid: true }),
    part('strecke', litPts.slice(O_TR, O_GA), { rigid: true }),
    part('zielbogen', litPts.slice(O_GA), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'GT-Sprint durch den Zielbogen',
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

export const builders = { sportsCarTrack3d, sportsCarTrackStory };
