// Dampflok — gestochen scharfe 3D-Dampflokomotive in Kupfer-Gold über einem offenen Zweibogen-Viadukt (CAP = 580).
// Bewusst auf klare Silhouette und großzügigen Dunkelraum reduziert: zylindrischer Kessel mit 4 Konturlinien und
// 2 Messingbändern, trichterförmiger Schornstein, Dampfdom, offenes Führerhaus mit goldenem Fenster, schlanker
// Kuhfänger, Kohletender, drei großzügig getrennte Treibräder mit 4-Speichen-Stern und laufender Kuppelstange,
// luftig wallende Dampfbahnen und ein klar gegliederter Stein-Viadukt.
//
//   steamTrain3d:    Dampflok in 3/4-Ansicht auf dem Viadukt, Treibräder und Gestänge arbeiten synchron, Dampf steigt auf.
//   steamTrainStory: Anfahren am linken Brückenkopf → volle Fahrt über beide Bögen → goldene Brückenwelle im Finale.
import { TAU, GOLD, WARM, ORANGE, RED, BLUE, DIAMOND, mix, smooth, yaw, roll, pitch, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 580;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

const COPPER = [242, 118, 48];
const CAB_RED = [226, 76, 52];

const ringX = (x, cy, r, k = 24) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [x, cy + Math.cos(a) * r, Math.sin(a) * r];
  }),
  closed: true,
});
const ringY = (cx, y, r, k = 20) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [cx + Math.cos(a) * r, y, Math.sin(a) * r];
  }),
  closed: true,
});
const circleXY = (cx, cy, z, r, k = 24) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
  }),
  closed: true,
});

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
// Lokomotive + Tender im eigenen Rahmen (Fahrtrichtung +x, Schienenoberkante bei RAIL_Y)
// ---------------------------------------------------------------------------------------------------------------------
const RAIL_Y = -0.36;
const DRIVE_X = [-0.08, 0.27, 0.62], DRIVE_R = 0.126, DRIVE_Y = RAIL_Y + DRIVE_R + 0.022;
const CRANK_R = 0.064;
const Z_WH = 0.21, Z_ROD = 0.248;
const STACK_X = 0.64, STACK_TOP = 0.54;
const BOILER_Y = 0.125, BOILER_R = 0.168;

function locoBodyParts() {
  // Zylindrischer Kessel: 4 klare Silhouette-Längslinien (oben, unten, vorn, hinten — kein dichtes Gitter!)
  const boiler = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * TAU;
    return [
      [-0.12, BOILER_Y + Math.cos(a) * BOILER_R, Math.sin(a) * BOILER_R],
      [0.76, BOILER_Y + Math.cos(a) * BOILER_R, Math.sin(a) * BOILER_R],
    ];
  });
  // Nur 2 markante Messingringe: Rauchkammerring vorn + ein kräftiges mittleres Messingband
  const brass = [0.30, 0.76].map((x) => ringX(x, BOILER_Y, BOILER_R + 0.008, 22));

  // Klarer trichterförmiger Schornstein (2 Flanken + oberer Trichterring)
  const stack = [
    [[STACK_X - 0.042, BOILER_Y + BOILER_R - 0.005, 0], [STACK_X - 0.08, STACK_TOP, 0]],
    [[STACK_X + 0.042, BOILER_Y + BOILER_R - 0.005, 0], [STACK_X + 0.08, STACK_TOP, 0]],
    ringY(STACK_X, STACK_TOP, 0.082, 18),
  ];

  // Ikonischer Messing-Dampfdom (ein klarer Bogen in der Silhouette, null Überfrachtung)
  const domes = [
    Array.from({ length: 11 }, (_, i) => {
      const a = (i / 10) * Math.PI;
      return [0.30 - Math.cos(a) * 0.085, BOILER_Y + BOILER_R + Math.sin(a) * 0.12, 0];
    }),
  ];

  // Schlanker, gestochen scharfer 3D-Kuhfänger (3 offene Kanten statt 5 gedrängter Streben)
  const cow = [
    [[0.76, -0.06, -0.18], [1.03, RAIL_Y + 0.035, 0], [0.76, -0.06, 0.18]],
    [[0.76, RAIL_Y + 0.035, -0.18], [1.03, RAIL_Y + 0.035, 0], [0.76, RAIL_Y + 0.035, 0.18]],
    [[0.76, -0.06, 0], [1.03, RAIL_Y + 0.035, 0]],
  ];

  // Führerhaus: klare Seitenkonturen, gewölbtes Dach & leuchtendes Seitenfenster vorn (ohne Doppelrahmen dahinter)
  const cx0 = -0.48, cx1 = -0.12, cy0 = -0.06, cy1 = 0.41, cz = 0.205;
  const cab = [];
  for (const s of [-1, 1]) {
    cab.push([[cx0, cy0, s * cz], [cx1, cy0, s * cz], [cx1, cy1, s * cz], [cx0, cy1, s * cz], [cx0, cy0, s * cz]]);
  }
  const roof = Array.from({ length: 9 }, (_, i) => {
    const u = -1 + (2 * i) / 8;
    return [cx0 - 0.05, cy1 + 0.055 * (1 - u * u), u * (cz + 0.03)];
  });
  const roofF = roof.map(([_, y, z]) => [cx1 + 0.03, y, z]);
  cab.push(roof, roofF, [[cx0 - 0.05, cy1 + 0.055, 0], [cx1 + 0.03, cy1 + 0.055, 0]]);

  // Klares goldenes Führerhausfenster auf der Schauseite
  const win = [{
    pts: [[cx0 + 0.08, 0.16, cz + 0.005], [cx1 - 0.07, 0.16, cz + 0.005], [cx1 - 0.07, 0.33, cz + 0.005], [cx0 + 0.08, 0.33, cz + 0.005]],
    closed: true,
  }];

  // Durchgehender Fahrwerksrahmen klar über den Rädern + offener Kohletender
  const frame = [-1, 1].map((s) => [[-1.02, -0.065, s * 0.185], [0.78, -0.065, s * 0.185]]);
  const tx0 = -1.02, tx1 = -0.54, ty0 = -0.065, ty1 = 0.20, tz = 0.19;
  const tender = [];
  for (const s of [-1, 1]) tender.push([[tx0, ty0, s * tz], [tx1, ty0, s * tz], [tx1, ty1, s * tz], [tx0, ty1, s * tz], [tx0, ty0, s * tz]]);
  tender.push([[tx0, ty1, -tz], [tx0, ty1, tz]], [[tx1, ty1, -tz], [tx1, ty1, tz]]);
  const coal = [[[tx0 + 0.07, ty1, 0], [-0.78, ty1 + 0.08, 0], [tx1 - 0.07, ty1, 0]]];

  return [
    curves('boiler', [...boiler, ...cow, ...frame], { w: 1.0 }),
    curves('brass', [...brass, ...domes], { w: 1.05 }),
    curves('stack', stack, { w: 1.05 }),
    curves('cab', [...cab, ...tender], { w: 0.92 }),
    curves('window', win, { w: 1.0 }),
    curves('coal', coal, { w: 0.95 }),
    spot('headlamp', [0.80, BOILER_Y + 0.05, 0], 1, 0.024, [1, 0, 0]),
  ];
}

/** Großes Treibrad: klarer Reifen + 4 schlanke Speichen vorn, dezenter Tiefenreifen hinten (null Rad-Salat!). */
function driveWheelParts(cx, tag) {
  const near = [circleXY(cx, DRIVE_Y, Z_WH, DRIVE_R, 22)];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    near.push([
      [cx + Math.cos(a) * 0.024, DRIVE_Y + Math.sin(a) * 0.024, Z_WH],
      [cx + Math.cos(a) * (DRIVE_R - 0.012), DRIVE_Y + Math.sin(a) * (DRIVE_R - 0.012), Z_WH],
    ]);
  }
  return [
    curves(`${tag}N`, near, { w: 1.05 }),
    curves(`${tag}F`, [circleXY(cx, DRIVE_Y, -Z_WH, DRIVE_R, 16)], { w: 0.65 }),
  ];
}

function smallWheelsParts() {
  const specs = [[0.86, 0.072], [-0.90, 0.086], [-0.64, 0.086]];
  const near = [], far = [];
  for (const [cx, r] of specs) {
    near.push(circleXY(cx, RAIL_Y + r + 0.022, Z_WH, r, 16));
    far.push(circleXY(cx, RAIL_Y + r + 0.022, -Z_WH, r, 12));
  }
  return [curves('smallWhN', near, { w: 0.95 }), curves('smallWhF', far, { w: 0.58 })];
}

function rodParts() {
  const lines = [[
    [DRIVE_X[0] + CRANK_R, DRIVE_Y, Z_ROD],
    [DRIVE_X[2] + CRANK_R, DRIVE_Y, Z_ROD],
  ]];
  return [curves('rod', lines, { w: 1.15 })];
}

// 2 luftig wallende Dampfbahnen (wie gemalte Rauchwolken-Schleier, kein greller weißer Strahl!)
function steamSlots(count) {
  const out = [];
  const per = share(count, [1.1, 0.9]);
  per.forEach((c, si) => {
    for (let i = 0; i < c; i++) {
      out.push({ si, u: (i + 0.5) / Math.max(1, c) });
    }
  });
  return out;
}

function steamPos(slot, phase, o) {
  const { si, u } = slot;
  const cx = STACK_X - 0.16 * u - 1.56 * u * u;
  const cy = STACK_TOP + 0.07 + 0.54 * Math.pow(u, 0.66);
  const rad = 0.052 + 0.135 * u;
  const ang = phase + si * Math.PI + u * 6.4;
  o[0] = cx + Math.cos(ang) * rad * 0.35;
  o[1] = cy + Math.sin(ang) * rad * 0.72;
  o[2] = Math.cos(ang) * rad * 0.95;
  return o;
}

// Klar gegliederter offener Zweibogen-Steinviadukt (2 Schienen, 2 weite Bögen, durchgehende Pfeiler)
function viaductParts(xMin, xMax) {
  const baseY = -0.98, halfZ = 0.24;
  const lines = [
    [[xMin, RAIL_Y, Z_WH], [xMax, RAIL_Y, Z_WH]],
    [[xMin, RAIL_Y, -Z_WH], [xMax, RAIL_Y, -Z_WH]],
  ];
  const archSpan = (xMax - xMin) * 0.44;
  const r = Math.min(0.45, archSpan * 0.42);
  const archY = RAIL_Y - 0.11 - r;
  const centers = [lerp(xMin, xMax, 0.28), lerp(xMin, xMax, 0.72)];
  for (const s of [1, -1]) {
    const z = s * halfZ;
    for (const cx of centers) {
      lines.push(Array.from({ length: 19 }, (_, i) => {
        const a = Math.PI * (1 - i / 18);
        return [cx + Math.cos(a) * r, archY + Math.sin(a) * r, z];
      }));
      // Durchgehende Brückenpfeiler bis ins Tal
      lines.push([[cx - r, RAIL_Y - 0.02, z], [cx - r, baseY, z]], [[cx + r, RAIL_Y - 0.02, z], [cx + r, baseY, z]]);
    }
  }
  return [curves('viaduct', lines, { w: 0.92 })];
}

function locoColor(tag, p) {
  if (tag === 'brass') return GOLD;
  if (tag === 'headlamp') return WARM;
  if (tag === 'window') return GOLD;
  if (tag === 'coal') return RED;
  if (tag === 'stack') return mix(COPPER, GOLD, 0.20);
  if (tag === 'cab') return CAB_RED;
  return mix(COPPER, GOLD, 0.14 + 0.24 * Math.max(0, (p[1] + 0.12) / 0.42));
}

function buildTrain(k, xMin, xMax) {
  const pBody = locoBodyParts();
  const pW0 = driveWheelParts(DRIVE_X[0], 'w0');
  const pW1 = driveWheelParts(DRIVE_X[1], 'w1');
  const pW2 = driveWheelParts(DRIVE_X[2], 'w2');
  const pWS = smallWheelsParts();
  const pRod = rodParts();
  const pVia = viaductParts(xMin, xMax);

  const nSteam = Math.max(30, Math.min(48, Math.round(k * 0.082)));
  const rem = k - nSteam;
  const [nBody, nW0, nW1, nW2, nWS, nRod, nVia] = share(rem, [
    partsLength(pBody),
    partsLength(pW0) * 0.90,
    partsLength(pW1) * 0.90,
    partsLength(pW2) * 0.90,
    partsLength(pWS) * 0.80,
    partsLength(pRod) * 1.15,
    partsLength(pVia) * 0.78,
  ]);

  const mBody = assemble(pBody, nBody);
  const mW0 = assemble(pW0, nW0);
  const mW1 = assemble(pW1, nW1);
  const mW2 = assemble(pW2, nW2);
  const mWS = assemble(pWS, nWS);
  const mRod = assemble(pRod, nRod);
  const slots = steamSlots(nSteam);
  const mVia = assemble(pVia, nVia);

  const O1 = nBody, O2 = O1 + nW0, O3 = O2 + nW1, O4 = O3 + nW2, O5 = O4 + nWS, O6 = O5 + nRod, O7 = O6 + nSteam;
  const cols = [
    ...mBody.pts.map((p, i) => locoColor(mBody.tags[i], p)),
    ...Array.from({ length: nW0 + nW1 + nW2 }, () => mix(ORANGE, GOLD, 0.45)),
    ...Array.from({ length: nWS }, () => mix(COPPER, GOLD, 0.45)),
    ...Array.from({ length: nRod }, () => GOLD),
    ...slots.map((s) => mix(WARM, DIAMOND, 0.25 + 0.55 * s.u)),
    ...mVia.pts.map((p) => (p[1] >= RAIL_Y - 0.02 ? mix(DIAMOND, GOLD, 0.22) : mix(BLUE, DIAMOND, 0.40))),
  ];

  return { mBody, mW0, mW1, mW2, mWS, mRod, slots, mVia, O1, O2, O3, O4, O5, O6, O7, cols };
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Historische Dampflok auf dem Zweibogen-Viadukt
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 13;

function steamTrain3d(n, caption) {
  const k = Math.min(n, CAP);
  const T = buildTrain(k, -1.56, 1.56);
  const { mBody, mW0, mW1, mW2, mWS, mRod, slots, mVia, O1, O2, O3, O4, O5, O6, O7, cols } = T;
  const WH_W = 2.0;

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
      o[0] = p[0] + CRANK_R * (Math.cos(th) - 1);
      o[1] = p[1] + CRANK_R * Math.sin(th);
      o[2] = p[2];
    } else if (j < O7) {
      steamPos(slots[j - O6], -t * 1.35, o);
    } else {
      const p = mVia.pts[j - O7];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    }
    yaw(o, -0.34 + 0.22 * Math.sin((t * TAU) / 16));
    pitch(o, 0.14);
    return o;
  };

  const light = (j, t) => {
    if (j < O1) {
      const tag = mBody.tags[j];
      if (tag === 'headlamp') return 1.18;
      if (tag === 'coal') return 0.96 + 0.18 * Math.sin(t * 3.8 + j * 0.4);
      if (tag === 'brass') return 0.94 + 0.16 * Math.exp(-((((mBody.pts[j][0] + 0.6 - ((t * 0.55) % 1.8)) / 0.22) ** 2)));
      return 0.88;
    }
    if (j < O2) return mW0.tags[j - O1].endsWith('F') ? 0.42 : 0.94;
    if (j < O3) return mW1.tags[j - O2].endsWith('F') ? 0.42 : 0.94;
    if (j < O4) return mW2.tags[j - O3].endsWith('F') ? 0.42 : 0.94;
    if (j < O5) return mWS.tags[j - O4].endsWith('F') ? 0.40 : 0.88;
    if (j < O6) return 1.02;
    if (j < O7) {
      const s = slots[j - O6];
      const puff = 0.20 * Math.exp(-((((s.u - ((t * 0.52) % 1.25)) / 0.22) ** 2)));
      return Math.max(0.28, lerp(0.84, 0.34, s.u) + puff);
    }
    const p = mVia.pts[j - O7];
    return p[1] >= RAIL_Y - 0.02 ? 0.82 + 0.18 * Math.exp(-((((p[0] + 1.6 - ((t * 0.9) % 3.4)) / 0.38) ** 2))) : 0.72;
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
// 3D+ Story: Überquerung des Zweibogen-Viadukts mit anschwellenden Dampfbahnen
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_STORY = 16;

function steamTrainStory(n, caption) {
  const k = Math.min(n, CAP);
  const T = buildTrain(k, -1.78, 1.78);
  const { mBody, mW0, mW1, mW2, mWS, mRod, slots, mVia, O1, O2, O3, O4, O5, O6, O7, cols } = T;

  const X0 = -0.62, X1 = 0.56, T_GO = 2.8, DUR_GO = 9.4;
  const trainX = (t) => lerp(X0, X1, ease((t - T_GO) / DUR_GO));
  const wheelTh = (t) => -(trainX(t) - X0) / DRIVE_R;
  const yawAt = (t) => -0.40 + 0.30 * ease((t - 12.2) / 3.6);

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
    pitch(o, 0.14);
    return o;
  };

  const light = (j, t) => {
    const dx = trainX(t);
    if (j < O1) {
      const tag = mBody.tags[j];
      if (tag === 'headlamp') return 1.12 + 0.18 * Math.exp(-(((t - 13.0) / 0.35) ** 2)) + 0.18 * Math.exp(-(((t - 13.9) / 0.35) ** 2));
      if (tag === 'coal') return 0.92 + 0.20 * smooth((t - 1.2) / 1.5);
      return 0.88;
    }
    if (j < O2) return mW0.tags[j - O1].endsWith('F') ? 0.42 : 0.94;
    if (j < O3) return mW1.tags[j - O2].endsWith('F') ? 0.42 : 0.94;
    if (j < O4) return mW2.tags[j - O3].endsWith('F') ? 0.42 : 0.94;
    if (j < O5) return mWS.tags[j - O4].endsWith('F') ? 0.40 : 0.88;
    if (j < O6) return 1.02;
    if (j < O7) {
      const s = slots[j - O6], wake = 0.65 + 0.35 * smooth((t - T_GO) / 1.8);
      const puff = 0.18 * Math.exp(-((((s.u - ((t * 0.56) % 1.25)) / 0.22) ** 2)));
      return wake * Math.max(0.28, lerp(0.84, 0.34, s.u) + puff);
    }
    const p = mVia.pts[j - O7];
    const litWave = smooth((dx + 0.72 - p[0]) / 0.45);
    const finale = smooth((t - 12.2) / 1.2) * 0.24 * Math.exp(-((((p[0] + 1.8 - ((t - 12.2) * 1.3)) / 0.42) ** 2)));
    return 0.54 + 0.34 * litWave + finale;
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
