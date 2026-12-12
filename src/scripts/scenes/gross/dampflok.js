// Dampflok — historische 3D-Dampflokomotive in Kupfer-Gold über einem offenen Zweibogen-Viadukt (CAP = 820).
// Gebaut als offenes Linienskelett (kit.js): zylindrischer Kessel mit Messingbändern, trichterförmiger Schornstein,
// Dampfdom mit Glocke, Führerhaus, Kuhfänger, Tender, drei gekuppelte Treibräder mit laufender Kuppelstange,
// geschwungene Dampffahnen und ein offener Zweibogen-Viadukt darunter.
//
//   steamTrain3d:    Dampflok in 3/4-Ansicht auf dem Viadukt, Treibräder und Gestänge arbeiten synchron, Dampf steigt auf.
//   steamTrainStory: Anfahren am linken Brückenkopf → volle Fahrt über beide Bögen → goldene Brückenwelle im Finale.
import { TAU, GOLD, WARM, ORANGE, RED, CYAN, BLUE, DIAMOND, mix, smooth, yaw, roll, pitch, chase, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 820;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

const ringX = (x, cy, r, k = 28) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [x, cy + Math.cos(a) * r, Math.sin(a) * r];
  }),
  closed: true,
});
const ringY = (cx, y, r, k = 24) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [cx + Math.cos(a) * r, y, Math.sin(a) * r];
  }),
  closed: true,
});
const circleXY = (cx, cy, z, r, k = 28) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
  }),
  closed: true,
});

// ---------------------------------------------------------------------------------------------------------------------
// Lokomotive + Tender im eigenen Rahmen (Fahrtrichtung +x, Schienenoberkante bei RAIL_Y)
// ---------------------------------------------------------------------------------------------------------------------
const RAIL_Y = -0.36;
const DRIVE_X = [-0.02, 0.28, 0.58], DRIVE_R = 0.135, DRIVE_Y = RAIL_Y + DRIVE_R + 0.025;
const CRANK_R = 0.072; // Kurbelradius der Kuppelstange
const Z_WH = 0.215, Z_ROD = 0.255;
const STACK_X = 0.62, STACK_TOP = 0.44;
const BOILER_Y = 0.04, BOILER_R = 0.175;

function locoBodyParts() {
  // Zylindrischer Kessel: 6 Längslinien + Rauchkammertür vorn
  const boiler = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * TAU;
    return [
      [-0.12, BOILER_Y + Math.cos(a) * BOILER_R, Math.sin(a) * BOILER_R],
      [0.74, BOILER_Y + Math.cos(a) * BOILER_R, Math.sin(a) * BOILER_R],
    ];
  });
  // Messingbänder um den Kessel + Rauchkammerring
  const brass = [0.02, 0.24, 0.46, 0.74].map((x) => ringX(x, BOILER_Y, BOILER_R + 0.008, 26));
  // Trichterförmiger Schornstein
  const stack = [
    [[STACK_X - 0.045, BOILER_Y + BOILER_R - 0.01, 0], [STACK_X - 0.075, STACK_TOP, 0]],
    [[STACK_X + 0.045, BOILER_Y + BOILER_R - 0.01, 0], [STACK_X + 0.075, STACK_TOP, 0]],
    ringY(STACK_X, STACK_TOP, 0.078, 20),
    ringY(STACK_X, BOILER_Y + BOILER_R + 0.08, 0.052, 16),
  ];
  // Dampfdom & Messingglocke auf dem Kessel
  const domes = [
    Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [0.34 - Math.cos(a) * 0.075, BOILER_Y + BOILER_R + Math.sin(a) * 0.11, 0]; }),
    Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [0.34, BOILER_Y + BOILER_R + Math.sin(a) * 0.11, Math.cos(a) * 0.075]; }),
    ringY(0.14, BOILER_Y + BOILER_R + 0.075, 0.052, 16),
    [[0.14, BOILER_Y + BOILER_R, 0], [0.14, BOILER_Y + BOILER_R + 0.11, 0]],
  ];
  // Kuhfänger (3D-Fächer vor dem Fahrgestell)
  const cow = [
    [[0.74, -0.14, -0.18], [0.98, RAIL_Y + 0.03, 0], [0.74, -0.14, 0.18]],
    [[0.74, RAIL_Y + 0.03, -0.18], [0.98, RAIL_Y + 0.03, 0], [0.74, RAIL_Y + 0.03, 0.18]],
    [[0.74, -0.14, 0], [0.98, RAIL_Y + 0.03, 0]],
    [[0.74, -0.14, 0.10], [0.89, RAIL_Y + 0.03, 0.08]],
    [[0.74, -0.14, -0.10], [0.89, RAIL_Y + 0.03, -0.08]],
  ];
  // Führerhaus (Kastengerüst + gewölbtes Dach + Fensterrahmen)
  const cx0 = -0.46, cx1 = -0.11, cy0 = -0.16, cy1 = 0.33, cz = 0.205;
  const cab = [];
  for (const s of [-1, 1]) {
    cab.push([[cx0, cy0, s * cz], [cx1, cy0, s * cz], [cx1, cy1, s * cz], [cx0, cy1, s * cz], [cx0, cy0, s * cz]]);
  }
  for (const [x, y] of [[cx0, cy0], [cx1, cy0], [cx0, cy1], [cx1, cy1]]) cab.push([[x, y, -cz], [x, y, cz]]);
  // Gewölbtes Dach über dem Führerhaus
  const roof = Array.from({ length: 9 }, (_, i) => {
    const u = -1 + (2 * i) / 8;
    return [cx0 - 0.04, cy1 + 0.045 * (1 - u * u), u * (cz + 0.03)];
  });
  const roofF = roof.map(([_, y, z]) => [cx1 + 0.02, y, z]);
  cab.push(roof, roofF, [[cx0 - 0.04, cy1 + 0.045, 0], [cx1 + 0.02, cy1 + 0.045, 0]]);
  // Warme Führerhausfenster
  const win = [-1, 1].map((s) => ({
    pts: [[cx0 + 0.08, 0.07, s * (cz + 0.004)], [cx1 - 0.06, 0.07, s * (cz + 0.004)], [cx1 - 0.06, 0.25, s * (cz + 0.004)], [cx0 + 0.08, 0.25, s * (cz + 0.004)]],
    closed: true,
  }));
  // Fahrwerksrahmen + gekuppelter Kohletender
  const frame = [-1, 1].map((s) => [[-0.98, -0.15, s * 0.18], [0.76, -0.15, s * 0.18]]);
  const tx0 = -0.98, tx1 = -0.52, ty0 = -0.15, ty1 = 0.15, tz = 0.19;
  const tender = [];
  for (const s of [-1, 1]) tender.push([[tx0, ty0, s * tz], [tx1, ty0, s * tz], [tx1, ty1, s * tz], [tx0, ty1, s * tz], [tx0, ty0, s * tz]]);
  tender.push([[tx0, ty1, -tz], [tx0, ty1, tz]], [[tx1, ty1, -tz], [tx1, ty1, tz]], [[tx0, ty0, -tz], [tx0, ty0, tz]]);
  // Glühender Kohlehaufen im Tender
  const coal = [[[tx0 + 0.06, ty1, 0], [-0.75, ty1 + 0.075, 0], [tx1 - 0.06, ty1, 0]]];

  return [
    curves('boiler', [...boiler, ...cow, ...frame], { w: 1.0 }),
    curves('brass', [...brass, ...domes], { w: 1.15 }),
    curves('stack', stack, { w: 1.05 }),
    curves('cab', [...cab, ...tender], { w: 0.95 }),
    curves('window', win, { w: 1.1 }),
    curves('coal', coal, { w: 1.0 }),
    spot('headlamp', [0.77, BOILER_Y + 0.06, 0], 4, 0.038, [1, 0, 0]),
  ];
}

function driveWheelParts(cx, tag) {
  const lines = [];
  for (const s of [1, -1]) {
    const z = s * Z_WH;
    lines.push(circleXY(cx, DRIVE_Y, z, DRIVE_R, 26));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      lines.push([[cx + Math.cos(a) * 0.025, DRIVE_Y + Math.sin(a) * 0.025, z], [cx + Math.cos(a) * (DRIVE_R - 0.01), DRIVE_Y + Math.sin(a) * (DRIVE_R - 0.01), z]]);
    }
  }
  return [curves(tag, lines, { w: 1.0 })];
}

function smallWheelsParts() {
  // Vorläuferrad vorn + zwei Tenderräder hinten
  const specs = [[0.82, 0.08], [-0.86, 0.09], [-0.62, 0.09]];
  const lines = [];
  for (const [cx, r] of specs) {
    for (const s of [1, -1]) lines.push(circleXY(cx, RAIL_Y + r + 0.025, s * Z_WH, r, 18));
  }
  return [curves('smallWh', lines, { w: 1.0 })];
}

function rodParts() {
  // Kuppelstangen auf beiden Seiten (bei Kurbelwinkel 0 bei +CRANK_R in x)
  const lines = [1, -1].map((s) => [
    [DRIVE_X[0] + CRANK_R, DRIVE_Y, s * Z_ROD],
    [DRIVE_X[2] + CRANK_R, DRIVE_Y, s * Z_ROD],
  ]);
  return [curves('rod', lines, { w: 1.2 })];
}

// 3 wendelförmige Dampffahnen über dem Schornstein (Ruheform; in live() sanfte Drehung + laufende Dampfstöße)
function steamSlots(count) {
  const out = [];
  const strands = 3;
  const per = share(count, [1, 1, 1]);
  per.forEach((c, si) => {
    for (let i = 0; i < c; i++) {
      const u = (i + 0.5) / Math.max(1, c); // 0 = am Schornstein, 1 = weit oben hinten
      out.push({ si, u });
    }
  });
  return out;
}

function steamPos(slot, phase, o) {
  const { si, u } = slot;
  const cx = STACK_X - 1.58 * u * u - 0.14 * u;
  const cy = STACK_TOP + 0.04 + 0.56 * Math.pow(u, 0.68);
  const rad = 0.032 + 0.115 * u;
  const ang = phase + (si / 3) * TAU + u * 8.5;
  o[0] = cx + Math.cos(ang) * rad * 0.45;
  o[1] = cy + Math.sin(ang) * rad * 0.65;
  o[2] = Math.cos(ang) * rad;
  return o;
}

// Offener Zweibogen-Viadukt unter den Schienen
function viaductParts(xMin, xMax) {
  const deckY = RAIL_Y - 0.015, baseY = -1.02, halfZ = 0.25;
  const lines = [
    [[xMin, RAIL_Y, Z_WH], [xMax, RAIL_Y, Z_WH]],
    [[xMin, RAIL_Y, -Z_WH], [xMax, RAIL_Y, -Z_WH]],
    [[xMin, deckY, halfZ], [xMax, deckY, halfZ]],
    [[xMin, deckY, -halfZ], [xMax, deckY, -halfZ]],
  ];
  // Zwei große Halbkreisbögen + drei Pfeiler (links, Mitte, rechts)
  const archSpan = (xMax - xMin) * 0.46;
  const r = Math.min(0.46, archSpan * 0.42);
  const archY = deckY - 0.12 - r;
  const centers = [lerp(xMin, xMax, 0.27), lerp(xMin, xMax, 0.73)];
  for (const s of [1, -1]) {
    const z = s * halfZ;
    for (const cx of centers) {
      lines.push(Array.from({ length: 21 }, (_, i) => {
        const a = Math.PI * (1 - i / 20);
        return [cx + Math.cos(a) * r, archY + Math.sin(a) * r, z];
      }));
      // Pfeilerbeine hinunter ins Tal
      lines.push([[cx - r, archY, z], [cx - r, baseY, z]], [[cx + r, archY, z], [cx + r, baseY, z]]);
    }
  }
  // Querverstrebungen an den drei Hauptpfeilern
  for (const px of [centers[0] - r, (centers[0] + centers[1]) / 2, centers[1] + r]) {
    lines.push([[px, baseY, -halfZ], [px, baseY, halfZ]], [[px, archY, -halfZ], [px, archY, halfZ]]);
  }
  return [curves('viaduct', lines, { w: 1.0 })];
}

function locoColor(tag, p) {
  if (tag === 'brass') return GOLD;
  if (tag === 'headlamp') return WARM;
  if (tag === 'window') return GOLD;
  if (tag === 'coal') return RED;
  if (tag === 'stack') return mix(ORANGE, GOLD, 0.25);
  if (tag === 'cab') return mix(ORANGE, RED, 0.38);
  return mix(ORANGE, GOLD, 0.18 + 0.35 * Math.max(0, (p[1] + 0.16) / 0.4));
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Historische Dampflok auf dem Zweibogen-Viadukt
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 13;

function steamTrain3d(n, caption) {
  const k = Math.min(n, CAP);
  const [nBody, nW0, nW1, nW2, nWS, nRod, nSteam, nVia] = share(k, [0.35, 0.06, 0.06, 0.06, 0.05, 0.03, 0.16, 0.23]);
  const mBody = assemble(locoBodyParts(), nBody);
  const mW0 = assemble(driveWheelParts(DRIVE_X[0], 'w0'), nW0);
  const mW1 = assemble(driveWheelParts(DRIVE_X[1], 'w1'), nW1);
  const mW2 = assemble(driveWheelParts(DRIVE_X[2], 'w2'), nW2);
  const mWS = assemble(smallWheelsParts(), nWS);
  const mRod = assemble(rodParts(), nRod);
  const slots = steamSlots(nSteam);
  const mVia = assemble(viaductParts(-1.56, 1.56), nVia);

  const O1 = nBody, O2 = O1 + nW0, O3 = O2 + nW1, O4 = O3 + nW2, O5 = O4 + nWS, O6 = O5 + nRod, O7 = O6 + nSteam;
  const WH_W = 2.0;

  const cols = [
    ...mBody.pts.map((p, i) => locoColor(mBody.tags[i], p)),
    ...Array.from({ length: nW0 + nW1 + nW2 }, () => mix(GOLD, ORANGE, 0.3)),
    ...Array.from({ length: nWS }, () => mix(WARM, GOLD, 0.4)),
    ...Array.from({ length: nRod }, () => GOLD),
    ...slots.map((s) => mix(WARM, DIAMOND, 0.25 + 0.55 * s.u)),
    ...mVia.pts.map((p) => (p[1] >= RAIL_Y - 0.02 ? mix(DIAMOND, GOLD, 0.25) : mix(BLUE, DIAMOND, 0.42))),
  ];

  const pose = (j, t, o) => {
    const th = -WH_W * t;
    if (j < O1) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O2) {
      const p = mW0.pts[j - O1];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, th, DRIVE_X[0], DRIVE_Y);
    } else if (j < O3) {
      const p = mW1.pts[j - O2];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, th, DRIVE_X[1], DRIVE_Y);
    } else if (j < O4) {
      const p = mW2.pts[j - O3];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, th, DRIVE_X[2], DRIVE_Y);
    } else if (j < O5) {
      const p = mWS.pts[j - O4];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O6) {
      const p = mRod.pts[j - O5];
      // Exakte Kreisbewegung der Kuppelstange synchron zu den Kurbelzapfen
      o[0] = p[0] + CRANK_R * (Math.cos(th) - 1);
      o[1] = p[1] + CRANK_R * Math.sin(th);
      o[2] = p[2];
    } else if (j < O7) {
      steamPos(slots[j - O6], -t * 1.4, o);
    } else {
      const p = mVia.pts[j - O7];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    }
    yaw(o, -0.36 + 0.24 * Math.sin((t * TAU) / 16));
    pitch(o, 0.16);
    return o;
  };

  const light = (j, t) => {
    if (j < O1) {
      const tag = mBody.tags[j];
      if (tag === 'headlamp') return 1.55;
      if (tag === 'coal') return 1.15 + 0.4 * Math.sin(t * 4.5 + j);
      if (tag === 'brass') return 1.1 + 0.35 * Math.exp(-((((mBody.pts[j][0] + 0.6 - ((t * 0.6) % 1.8)) / 0.2) ** 2)));
      return 0.98;
    }
    if (j < O6) return 1.05;
    if (j < O7) {
      const s = slots[j - O6];
      return (1 - 0.32 * s.u) * chase(s.u, t, 0.55, 0.34, 0.55, 1.55);
    }
    const p = mVia.pts[j - O7];
    return p[1] >= RAIL_Y - 0.02 ? chase(-p[0], t, 1.4, 0.85, 0.55, 1.35) : 0.86;
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.2, 6.5, 9.8, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('lok', litPts.slice(0, O1), { rigid: true }),
    part('rad0', litPts.slice(O1, O2), { rigid: true }),
    part('rad1', litPts.slice(O2, O3), { rigid: true }),
    part('rad2', litPts.slice(O3, O4), { rigid: true }),
    part('radK', litPts.slice(O4, O5), { rigid: true }),
    part('gestaenge', litPts.slice(O5, O6), { rigid: true }),
    part('dampf', litPts.slice(O6, O7), { rigid: true }),
    part('viadukt', litPts.slice(O7), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Dampflokomotive auf dem Viadukt',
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
// 3D+ Story: Überquerung des Zweibogen-Viadukts mit anschwellenden Dampffahnen
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_STORY = 16;

function steamTrainStory(n, caption) {
  const k = Math.min(n, CAP);
  const [nBody, nW0, nW1, nW2, nWS, nRod, nSteam, nVia] = share(k, [0.34, 0.06, 0.06, 0.06, 0.05, 0.03, 0.16, 0.24]);
  const mBody = assemble(locoBodyParts(), nBody);
  const mW0 = assemble(driveWheelParts(DRIVE_X[0], 'w0'), nW0);
  const mW1 = assemble(driveWheelParts(DRIVE_X[1], 'w1'), nW1);
  const mW2 = assemble(driveWheelParts(DRIVE_X[2], 'w2'), nW2);
  const mWS = assemble(smallWheelsParts(), nWS);
  const mRod = assemble(rodParts(), nRod);
  const slots = steamSlots(nSteam);
  const mVia = assemble(viaductParts(-1.78, 1.78), nVia);

  const O1 = nBody, O2 = O1 + nW0, O3 = O2 + nW1, O4 = O3 + nW2, O5 = O4 + nWS, O6 = O5 + nRod, O7 = O6 + nSteam;
  const cols = [
    ...mBody.pts.map((p, i) => locoColor(mBody.tags[i], p)),
    ...Array.from({ length: nW0 + nW1 + nW2 }, () => mix(GOLD, ORANGE, 0.3)),
    ...Array.from({ length: nWS }, () => mix(WARM, GOLD, 0.4)),
    ...Array.from({ length: nRod }, () => GOLD),
    ...slots.map((s) => mix(WARM, DIAMOND, 0.2 + 0.6 * s.u)),
    ...mVia.pts.map((p) => (p[1] >= RAIL_Y - 0.02 ? mix(DIAMOND, GOLD, 0.25) : mix(BLUE, DIAMOND, 0.42))),
  ];

  const X0 = -0.62, X1 = 0.56, T_GO = 2.8, DUR_GO = 9.4;
  const trainX = (t) => lerp(X0, X1, ease((t - T_GO) / DUR_GO));
  // Echtes Abrollen ohne Schlupf: Radwinkel = zurückgelegter Weg / Treibradradius
  const wheelTh = (t) => -(trainX(t) - X0) / DRIVE_R;
  const yawAt = (t) => -0.44 + 0.32 * ease((t - 12.2) / 3.6);

  const pose = (j, t, o) => {
    const dx = trainX(t), th = wheelTh(t);
    if (j < O1) {
      const p = mBody.pts[j];
      o[0] = p[0] + dx; o[1] = p[1]; o[2] = p[2];
    } else if (j < O2) {
      const p = mW0.pts[j - O1];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, th, DRIVE_X[0], DRIVE_Y); o[0] += dx;
    } else if (j < O3) {
      const p = mW1.pts[j - O2];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, th, DRIVE_X[1], DRIVE_Y); o[0] += dx;
    } else if (j < O4) {
      const p = mW2.pts[j - O3];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, th, DRIVE_X[2], DRIVE_Y); o[0] += dx;
    } else if (j < O5) {
      const p = mWS.pts[j - O4];
      o[0] = p[0] + dx; o[1] = p[1]; o[2] = p[2];
    } else if (j < O6) {
      const p = mRod.pts[j - O5];
      o[0] = p[0] + dx + CRANK_R * (Math.cos(th) - 1);
      o[1] = p[1] + CRANK_R * Math.sin(th);
      o[2] = p[2];
    } else if (j < O7) {
      steamPos(slots[j - O6], -t * 1.35, o);
      o[0] += dx;
    } else {
      const p = mVia.pts[j - O7];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    }
    yaw(o, yawAt(t));
    pitch(o, 0.16);
    return o;
  };

  const light = (j, t) => {
    const dx = trainX(t);
    if (j < O1) {
      const tag = mBody.tags[j];
      if (tag === 'headlamp') return 1.3 + 0.5 * Math.exp(-(((t - 13.0) / 0.35) ** 2)) + 0.5 * Math.exp(-(((t - 13.9) / 0.35) ** 2));
      if (tag === 'coal') return 1.1 + 0.45 * smooth((t - 1.2) / 1.5);
      return 0.98;
    }
    if (j < O6) return 1.05;
    if (j < O7) {
      const s = slots[j - O6], wake = 0.55 + 0.55 * smooth((t - T_GO) / 1.8);
      return wake * (1 - 0.28 * s.u) * chase(s.u, t, 0.62, 0.32, 0.5, 1.65);
    }
    // Viaduktbögen leuchten warm auf, sobald die Lok über sie hinwegfährt
    const p = mVia.pts[j - O7];
    const litWave = smooth((dx + 0.72 - p[0]) / 0.45);
    const finale = smooth((t - 12.2) / 1.2) * 0.45 * Math.exp(-((((p[0] + 1.8 - ((t - 12.2) * 1.3)) / 0.42) ** 2)));
    return 0.62 + 0.55 * litWave + finale;
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.0, 7.5, 12.0, HOLD_STORY].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('lok', litPts.slice(0, O1), { rigid: true }),
    part('rad0', litPts.slice(O1, O2), { rigid: true }),
    part('rad1', litPts.slice(O2, O3), { rigid: true }),
    part('rad2', litPts.slice(O3, O4), { rigid: true }),
    part('radK', litPts.slice(O4, O5), { rigid: true }),
    part('gestaenge', litPts.slice(O5, O6), { rigid: true }),
    part('dampf', litPts.slice(O6, O7), { rigid: true }),
    part('viadukt', litPts.slice(O7), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Dampflok überquert den Zweibogen-Viadukt',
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

export const builders = { steamTrain3d, steamTrainStory };
