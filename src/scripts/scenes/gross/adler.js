// Großes Motiv: Gleitender 3D-Steinadler in majestätischem 3/4-Kurvenflug (3D und 3D+, ab 500 Drohnen, CAP = 600).
// Monumentales, offenes 3D-Linienskelett (kit.js) im heroischen 3/4-Profil: kraftvoller geneigter Rumpf,
// stolzer Adlerkopf mit markantem Hakenschnabel, edler Braue und goldweißer Kopfkrone, eng angezogene Fänge,
// breit gefächerter Schwanz aus sieben klaren Federkielen und gewaltige ~3,1 Einheiten breite Schwingen mit
// geschwungener Diamant-Leitkante, sauberem inneren Armschwingenbogen und je sechs deutlich getrennten, leicht
// nach oben gebogenen Handschwingen-Spitzen.
//
//   eagle3d:    Ruhiger, erhabener Thermik-Gleitflug im 3/4-Schwenk mit tiefem, langsamem Schwingenschlag
//     (FLAP_PERIOD = 4,6 s, sanfte Welle von der Schulter zur Spitze) und goldenem Lichtlauf über die Federn.
//   eagleStory: Drei Akte — weiter Gleitanflug mit hoch gewölbten Schwingen → kraftvolles Öffnen zur vollen
//     Spannweite in der Kurvenneigung → edles Kreisen im goldenen Höhenlicht über den Handschwingen.
import { TAU, WARM, GOLD, ORANGE, DIAMOND, mix, smooth, yaw, roll, pitch, chase, sparkle, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 600;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

function bezCurve(ctrl, k = 24) {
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
// Anatomisches 3D-Skelett im Flugrahmen (+z Flugrichtung vorn, +x rechter Flügel, +y oben)
// ---------------------------------------------------------------------------------------------------------------------
const SHOULDER_X = 0.16;
const SHOULDER_Y = 0.14;
const SHOULDER_Z = 0.12;

/** Kraftvoller Rumpf, stolzer Adlerkopf im Profil (Hakenschnabel, Braue, weiße Kopfkrone) & angezogene Fänge. */
function bodyParts() {
  // 1. Aerodynamischer Rumpf: gewölbte Rückenlinie, tiefe Brust und zwei schlanke Flankenlinien
  const dorsal = bezCurve([
    [0, -0.10, -0.52],
    [0, 0.16, -0.04],
    [0, 0.34, 0.32],
    [0, 0.46, 0.62],
  ], 24);
  const keel = bezCurve([
    [0, -0.16, -0.48],
    [0, -0.24, 0.06],
    [0, -0.02, 0.42],
    [0, 0.24, 0.68],
  ], 24);
  const flank = (s) => bezCurve([
    [s * 0.07, -0.12, -0.48],
    [s * 0.20, 0.00, 0.04],
    [s * 0.16, 0.20, 0.38],
    [s * 0.07, 0.36, 0.64],
  ], 22);
  // Eine einzige dezente Brustrippe für echte 3D-Fülle ohne Gitterballung
  const chestRib = {
    pts: Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * TAU;
      return [Math.cos(a) * 0.20, -0.04 + Math.sin(a) * 0.19, 0.08 + Math.sin(a) * 0.05];
    }),
    closed: true,
  };

  // 2. Stolzer Adlerkopf: weiße Kopfkrone, überhängende Braue & scharfer goldener Hakenschnabel
  const crown = bezCurve([
    [0, 0.42, 0.48],
    [0, 0.54, 0.64],
    [0, 0.52, 0.80],
    [0, 0.44, 0.86], // markante Adlerbraue
  ], 16);
  // Zwei nach hinten fließende Nacken-/Kronenfedern
  const hackleL = [[-0.05, 0.49, 0.62], [-0.09, 0.48, 0.44], [-0.08, 0.40, 0.26]];
  const hackleR = [[0.05, 0.49, 0.62], [0.09, 0.48, 0.44], [0.08, 0.40, 0.26]];

  // Scharfer Hakenschnabel im klaren Profil
  const beakUpper = [
    [0, 0.44, 0.86],
    [0, 0.43, 1.00],
    [0, 0.35, 1.08],
    [0, 0.25, 1.06], // Hakenspitze
  ];
  const beakLower = [
    [0, 0.29, 0.80],
    [0, 0.28, 0.94],
    [0, 0.30, 0.99],
  ];

  // 3. Angezogene Fänge unter dem unteren Brustkorb (wie im echten Gleitflug, klar getrennt)
  const talonLines = [];
  for (const s of [-1, 1]) {
    talonLines.push(
      [[s * 0.10, -0.18, -0.10], [s * 0.12, -0.36, -0.18], [s * 0.10, -0.40, -0.02]], // Schenkel + vordere Kralle
      [[s * 0.16, -0.38, -0.12], [s * 0.20, -0.44, -0.04]], // äußere Kralle
      [[s * 0.12, -0.39, -0.24], [s * 0.11, -0.43, -0.34]], // hintere Kralle
    );
  }

  return [
    curves('torso', [dorsal, keel, flank(1), flank(-1), chestRib], { w: 0.96 }),
    curves('crown', [crown, hackleL, hackleR], { w: 1.08 }),
    curves('beak', [beakUpper, beakLower], { w: 1.15 }),
    curves('talon', talonLines, { w: 0.95 }),
    spot('eye', [0.070, 0.42, 0.78], 1, 0.02),
    spot('eye', [-0.070, 0.42, 0.78], 1, 0.02),
  ];
}

/** Breit gefächerter Schwanz aus genau 7 klaren, strahlenförmigen Schwanzfedern + Abschlussbogen. */
function tailParts() {
  const plumes = [];
  const tips = [];
  const root = [0, -0.12, -0.52];
  const COUNT = 7;
  for (let i = 0; i < COUNT; i++) {
    const f = i / (COUNT - 1) - 0.5; // -0.5 .. +0.5
    const ang = f * 1.32; // ~76° Fächer
    const len = 0.80 - 0.12 * (f * 2) ** 2; // mittlere Federn länger (typische Keilform des Steinadlers)
    const tx = Math.sin(ang) * len;
    const ty = -0.36 - 0.06 * Math.cos(ang);
    const tz = -0.52 - Math.cos(ang) * len;
    // Start & Ende sauber vom Ansatz und Abschlussbogen abgesetzt -> null Klumpung
    const pStart = [tx * 0.18, lerp(root[1], ty, 0.16), lerp(root[2], tz, 0.16)];
    const pMid = [tx * 0.52, lerp(root[1], ty, 0.50) + 0.03, lerp(root[2], tz, 0.52)];
    const pEnd = [tx * 0.90, lerp(root[1], ty, 0.90), lerp(root[2], tz, 0.90)];
    plumes.push([pStart, pMid, pEnd]);
    tips.push([tx, ty, tz]);
  }
  return [
    curves('tailPlume', plumes, { w: 1.0 }),
    curves('tailArc', [tips], { w: 0.96 }),
  ];
}

/**
 * Gewaltige Schwinge (s = +1 rechts, -1 links, projizierte Gesamtspannweite ~3,15 Einheiten):
 * - Geschwungene Diamant-Leitkante mit natürlichem Handgelenk-Knick
 * - 1 klarer innerer Armschwingenbogen + 3 weit getrennte Armschwingen-Kiele
 * - 6 lange, deutlich getrennte Handschwingen-Finger, die sich im Aufwind leicht nach oben biegen!
 */
function wingParts(s) {
  // 1. Geschwungene Leitkante: Schulter -> kräftiger Flügelbug (Handgelenk) -> hochgebogene Spitze
  const leading = bezCurve([
    [s * SHOULDER_X, SHOULDER_Y, SHOULDER_Z + 0.08],
    [s * 0.68, 0.28, 0.42],
    [s * 1.28, 0.30, 0.34],
    [s * 1.76, 0.48, 0.18],
  ], 26);

  // 2. Ein sauberer innerer Armschwingenbogen (Hinterkante) + dezente Deckfederlinie + 3 weite Armschwingen-Kiele
  const innerSecondary = bezCurve([
    [s * 0.20, 0.02, -0.44],
    [s * 0.52, 0.08, -0.52],
    [s * 0.88, 0.11, -0.50],
    [s * 1.18, 0.09, -0.50],
  ], 22);
  const innerCovert = bezCurve([
    [s * 0.28, 0.16, -0.02],
    [s * 0.64, 0.22, 0.05],
    [s * 0.98, 0.22, -0.03],
    [s * 1.24, 0.18, -0.12],
  ], 18);
  const secQuills = [0.42, 0.66, 0.90].map((qx) => [
    [s * qx, 0.14, -0.08],
    [s * (qx + 0.04), 0.11, -0.26],
    [s * (qx + 0.07), 0.08, -0.42],
  ]);

  // 3. Sechs lange, deutlich voneinander getrennte Handschwingen ("gespreizte Adlerfinger") mit Aufwind-Schwung
  const primarySpecs = [
    { base: [1.04, 0.26, 0.26], tip: [1.80, 0.54, 0.20], curlY: 0.10 }, // 1. vorderste Handschwinge
    { base: [1.00, 0.24, 0.12], tip: [1.84, 0.48, 0.01], curlY: 0.095 }, // 2. längste Schwingenspitze
    { base: [0.96, 0.21, -0.02], tip: [1.78, 0.39, -0.17], curlY: 0.08 }, // 3.
    { base: [0.92, 0.18, -0.15], tip: [1.66, 0.29, -0.33], curlY: 0.065 }, // 4.
    { base: [0.88, 0.15, -0.27], tip: [1.50, 0.19, -0.46], curlY: 0.048 }, // 5.
    { base: [0.84, 0.12, -0.37], tip: [1.32, 0.11, -0.54], curlY: 0.034 }, // 6. innerste Handschwinge
  ];
  const primaries = primarySpecs.map(({ base, tip, curlY }) => Array.from({ length: 16 }, (_, i) => {
    const q = i / 15;
    const x = s * lerp(base[0], tip[0], q);
    // Charakteristisches leichtes Aufwärtsbiegen der äußeren Federspitzen im Thermik-Auftrieb
    const liftCurl = curlY * q * q * q;
    const y = lerp(base[1], tip[1], q) + 0.035 * Math.sin(q * Math.PI) + liftCurl;
    const z = lerp(base[2], tip[2], q) + 0.035 * Math.sin(q * Math.PI);
    return [x, y, z];
  }));

  return [
    curves('lead', [leading], { w: 1.08 }),
    curves('secondary', [innerSecondary, ...secQuills], { w: 0.94 }),
    curves('covert', [innerCovert], { w: 0.84 }),
    curves('primary', primaries, { w: 1.02 }),
  ];
}

function buildModel(k) {
  const pBody = bodyParts(), pTail = tailParts(), pWL = wingParts(-1), pWR = wingParts(1);
  const lens = [partsLen(pBody), partsLen(pTail), partsLen(pWL), partsLen(pWR)];
  const [nBody, nTail, nWL, nWR] = share(k, lens);

  const mBody = assemble(pBody, nBody);
  const mTail = assemble(pTail, nTail);
  const mWL = assemble(pWL, nWL);
  const mWR = assemble(pWR, nWR);

  const bodyCol = (p, tag) => {
    if (tag === 'crown') return mix(WARM, GOLD, 0.24);
    if (tag === 'beak' || tag === 'talon') return GOLD;
    if (tag === 'eye') return DIAMOND;
    return p[1] > 0.10 ? mix(GOLD, ORANGE, 0.34) : mix(WARM, GOLD, 0.48);
  };
  const tailCol = (p, tag) => {
    const u = smooth((-0.46 - p[2]) / 0.64);
    if (tag === 'tailArc') return mix(WARM, GOLD, 0.30);
    return mix(mix(GOLD, ORANGE, 0.25), mix(WARM, GOLD, 0.22), u);
  };
  const wingCol = (p, tag) => {
    const spanU = Math.min(1, Math.abs(p[0]) / 1.76);
    if (tag === 'lead') return mix(DIAMOND, GOLD, 0.34 + 0.25 * (1 - spanU));
    if (tag === 'primary') return mix(GOLD, ORANGE, 0.38 + 0.45 * smooth((spanU - 0.52) / 0.48));
    if (tag === 'covert') return mix(GOLD, ORANGE, 0.28);
    return mix(GOLD, ORANGE, 0.48);
  };

  const cols = [
    ...mBody.pts.map((p, i) => bodyCol(p, mBody.tags[i])),
    ...mTail.pts.map((p, i) => tailCol(p, mTail.tags[i])),
    ...mWL.pts.map((p, i) => wingCol(p, mWL.tags[i])),
    ...mWR.pts.map((p, i) => wingCol(p, mWR.tags[i])),
  ];

  return {
    mBody, mTail, mWL, mWR, cols,
    O_TAIL: nBody,
    O_WL: nBody + nTail,
    O_WR: nBody + nTail + nWL,
    k,
  };
}

/** Sanfter, würdevoller Flügelschlag um die Schulter (s = +1 rechts, -1 links) mit weicher Biegung zur Spitze. */
function poseWing(p, s, flapAng, spread, o) {
  const dx = (p[0] - s * SHOULDER_X) * spread;
  const dy = p[1] - SHOULDER_Y;
  const dz = p[2] - SHOULDER_Z;
  const u = Math.min(1, Math.abs(dx) / 1.64);
  const a = s * flapAng * (0.42 + 0.58 * u);
  const c = Math.cos(a), sn = Math.sin(a);
  o[0] = s * SHOULDER_X + dx * c - dy * sn;
  o[1] = SHOULDER_Y + dx * sn + dy * c;
  o[2] = SHOULDER_Z + dz - 0.12 * (1 - spread) * u;
  return o;
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Erhabener Thermik-Kurvenflug mit ruhigem Schwingenschlag (FLAP_PERIOD = 4,6 s)
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;
const FLAP_PERIOD = 4.6;

function eagle3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);

  const pose = (j, t, o) => {
    const phase = (t * TAU) / FLAP_PERIOD;
    const lift = -0.042 * Math.sin(phase); // Rumpf hebt sich leicht im Abschlag
    const bank = -0.27 + 0.065 * Math.sin((t * TAU) / (FLAP_PERIOD * 2));
    const viewYaw = 0.54 + 0.22 * Math.sin((t * TAU) / 14);

    if (j < m.O_TAIL) {
      const p = m.mBody.pts[j];
      o[0] = p[0]; o[1] = p[1] + lift; o[2] = p[2];
    } else if (j < m.O_WL) {
      const p = m.mTail.pts[j - m.O_TAIL];
      const u = Math.max(0, Math.min(1, (-0.46 - p[2]) / 0.65));
      o[0] = p[0];
      o[1] = p[1] + lift - 0.045 * u * Math.sin(phase - 0.8);
      o[2] = p[2];
    } else if (j < m.O_WR) {
      const p = m.mWL.pts[j - m.O_WL];
      const u = Math.min(1, Math.abs(p[0] + SHOULDER_X) / 1.64);
      poseWing(p, -1, 0.20 * Math.sin(phase - u * 0.62), 1, o);
      o[1] += lift;
    } else {
      const p = m.mWR.pts[j - m.O_WR];
      const u = Math.min(1, Math.abs(p[0] - SHOULDER_X) / 1.64);
      poseWing(p, 1, 0.20 * Math.sin(phase - u * 0.62), 1, o);
      o[1] += lift;
    }

    roll(o, bank, 0, 0.08);
    yaw(o, viewYaw);
    pitch(o, 0.09);
    o[1] -= 0.08;
    return o;
  };

  const light = (j, t) => {
    if (j < m.O_TAIL) {
      const tag = m.mBody.tags[j];
      if (tag === 'eye') return 1.55;
      if (tag === 'beak' || tag === 'crown') return 1.25 + 0.20 * Math.sin(t * 1.8);
      return 0.96 + 0.16 * Math.sin(t * 1.4 + m.mBody.pts[j][2] * 2.5);
    }
    if (j < m.O_WL) {
      const p = m.mTail.pts[j - m.O_TAIL];
      return chase(-p[2], t, 0.56, 0.85, 0.82, 1.44);
    }
    const isL = j < m.O_WR;
    const p = isL ? m.mWL.pts[j - m.O_WL] : m.mWR.pts[j - m.O_WR];
    const tag = isL ? m.mWL.tags[j - m.O_WL] : m.mWR.tags[j - m.O_WR];
    if (tag === 'lead') return chase(Math.abs(p[0]), t, 0.76, 1.25, 0.94, 1.58);
    if (tag === 'primary') return chase(Math.abs(p[0]), t, 0.72, 1.15, 0.78, 1.54);
    return 0.88 + 0.22 * Math.sin(t * 1.6 - Math.abs(p[0]) * 1.8);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...m.cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 1.2, 2.3, 4.6, 7.0, 10.5, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('koerper', litPts.slice(0, m.O_TAIL), { rigid: true }),
    part('schwanz', litPts.slice(m.O_TAIL, m.O_WL), { rigid: true }),
    part('fluegelL', litPts.slice(m.O_WL, m.O_WR), { rigid: true }),
    part('fluegelR', litPts.slice(m.O_WR), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Steinadler im majestätischen Thermikflug',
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
// 3D+ Story (3 Akte): Gleitanflug hoch gewölbt → Volle Spannweite & Kurvenbank → Edles Höhenkreisen im Goldlicht
// ---------------------------------------------------------------------------------------------------------------------
const ACT = [0, 5.0, 10.5, 16.5];

function eagleStory(n) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);

  // Jede Koordinate und jeder Flügelwinkel streng monoton -> 0 Finten in allen Akten!
  const pose = (j, T, o) => {
    const glide = ease(T / ACT[3]);
    const spread = lerp(0.80, 1.0, ease((T - 1.0) / 8.2));
    // Hoch gewölbter Gleitanflug (+0.26) -> kraftvoller, streng monotoner Spannweiten-Schwung (-0.08) -> edler Halt
    const wingAng = lerp(0.26, -0.08, ease((T - 4.6) / 4.8));
    const bank = lerp(-0.18, -0.35, ease((T - 0.6) / 14.8));
    const viewYaw = lerp(0.38, 0.74, glide);
    const dx = lerp(-0.22, 0.20, glide);
    const dy = lerp(-0.22, 0.08, glide);

    if (j < m.O_TAIL) {
      const p = m.mBody.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < m.O_WL) {
      const p = m.mTail.pts[j - m.O_TAIL];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < m.O_WR) {
      poseWing(m.mWL.pts[j - m.O_WL], -1, wingAng, spread, o);
    } else {
      poseWing(m.mWR.pts[j - m.O_WR], 1, wingAng, spread, o);
    }

    roll(o, bank, 0, 0.08);
    yaw(o, viewYaw);
    pitch(o, 0.08);
    o[0] += dx;
    o[1] += dy;
    return o;
  };

  const light = (j, T) => {
    const soarGold = smooth((T - 10.2) / 1.8);
    if (j < m.O_TAIL) {
      const tag = m.mBody.tags[j];
      if (tag === 'eye') return 1.55;
      if (tag === 'beak' || tag === 'crown') return 1.18 + 0.32 * soarGold;
      return 0.92 + 0.22 * smooth((T - 1.2) / 2.2);
    }
    if (j < m.O_WL) {
      const p = m.mTail.pts[j - m.O_TAIL];
      return 0.86 + 0.42 * soarGold * chase(-p[2], T - 10.0, 0.62, 0.85, 0.7, 1.5);
    }
    const isL = j < m.O_WR;
    const p = isL ? m.mWL.pts[j - m.O_WL] : m.mWR.pts[j - m.O_WR];
    const tag = isL ? m.mWL.tags[j - m.O_WL] : m.mWR.tags[j - m.O_WR];
    const dist = Math.abs(p[0]);
    if (tag === 'lead') return chase(dist, T, 0.78, 1.25, 0.92, 1.58 + 0.16 * soarGold);
    if (tag === 'primary') {
      // Im Finale (Akt 2) fließt warmes Goldlicht kraftvoll über alle 6 Handschwingen
      const wave = chase(dist, T, 0.84, 1.10, 0.78, 1.52 + 0.26 * soarGold);
      return wave * (0.9 + 0.14 * sparkle(j, T, 0.85, 1.25) * soarGold);
    }
    return 0.84 + 0.24 * smooth((T - 4.8) / 2.0);
  };

  const at = (T) => Array.from({ length: k }, (_, j) => [...pose(j, T, [0, 0, 0]), ...m.cols[j]]);
  const rest = n > k ? reserve(n - k, at(ACT[0])) : [];
  const fitPts = [0, 2.5, 5.0, 7.8, 10.5, 13.5, ACT[3]].flatMap((T) => at(T).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const caps = [
    'Der Steinadler gleitet mit hoch gewölbten Schwingen herein',
    'In voller Spannweite neigt er sich kraftvoll in die Thermik',
    'Majestätisch kreist er im goldenen Höhenlicht',
  ];

  return {
    beats: caps.map((caption, a) => {
      const litPts = at(ACT[a]);
      const parts = [
        part('koerper', litPts.slice(0, m.O_TAIL), { rigid: true }),
        part('schwanz', litPts.slice(m.O_TAIL, m.O_WL), { rigid: true }),
        part('fluegelL', litPts.slice(m.O_WL, m.O_WR), { rigid: true }),
        part('fluegelR', litPts.slice(m.O_WR), { rigid: true }),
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

export const builders = { eagle3d, eagleStory };
