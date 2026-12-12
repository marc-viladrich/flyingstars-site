// Großes Motiv: Märchenschloss in 3D mit schlanken Saphirspitzen & Sternenbögen (3D und 3D+, ab 500 Drohnen, CAP = 660).
// Offenes, lichtes 3D-Architekturskelett (kit.js) im Stil von Neuschwanstein: erhabene Steinterrasse mit großem
// goldenen Rundbogentor, zentraler Palas mit drei hohen Spitzbogenfenstern, hoch aufragender Hauptturm (y ≈ +0,92)
// flankiert von vier schlanken, asymmetrisch in Höhe und Tiefe (z) gestaffelten Seitentürmen mit spitzen Kegeldächern
// und kleinen Wimpeln, dahinter drei zarte aufsteigende Sternenbögen im Nachthimmel.
//
//   castle3d:    Ruhiger, königlicher 3/4-Architekturschwenk mit echter Tiefenparallaxe zwischen den Türmen,
//     warmem Laternenschimmer in Tor und Fenstern sowie funkelnden Himmelssternen.
//   castleStory: Drei Akte — Fundament und goldenes Burgtor erstrahlen zuerst → schlanke Türme und Saphirspitzen
//     wachsen majestätisch in den Himmel → Sternenbögen und Himmelsfunken blühen im Finale auf.
import { TAU, WARM, GOLD, DIAMOND, BLUE, VIOLET, mix, smooth, yaw, pitch, breathe, chase, sparkle, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 660;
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

const ringY = (cx, y, cz, r, k = 24) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
  }),
  closed: true,
});

/** Gotisches Lanzettfenster (Spitzbogen + zarter Mittelpfosten) an der Vorderfassade. */
function lancetLines(cx, y0, y1, z, hw = 0.068) {
  const springY = lerp(y0, y1, 0.56);
  const arch = Array.from({ length: 13 }, (_, i) => {
    const u = i / 12;
    const x = lerp(cx - hw, cx + hw, u);
    const y = springY + (y1 - springY) * Math.sin(u * Math.PI) ** 0.72;
    return [x, y, z];
  });
  return [
    [[cx - hw, y0, z], [cx - hw, springY, z]],
    [[cx + hw, y0, z], [cx + hw, springY, z]],
    arch,
    [[cx - hw, y0, z], [cx + hw, y0, z]],
    [[cx, y0 + 0.02, z], [cx, y1 - 0.04, z]], // Mittelpfosten
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// 1. Fundament, Steinterrasse, Ringmauer & großes goldenes Burgtor
// ---------------------------------------------------------------------------------------------------------------------
function baseParts() {
  const yBot = -0.78, yTer = -0.50, yWall = -0.18;
  const zF = 0.30, zB = -0.26;
  const stone = [
    // Steinterrasse vorn, oben und seitlich
    [[-1.48, yBot, zF], [-0.30, yBot, zF]],
    [[0.30, yBot, zF], [1.48, yBot, zF]],
    [[-1.48, yTer, zF], [-0.36, yTer, zF]],
    [[0.36, yTer, zF], [1.48, yTer, zF]],
    [[-1.44, yTer, zB], [1.44, yTer, zB]],
    // Eckpfeiler der Terrasse
    [[-1.48, yBot, zF], [-1.48, yTer, zF]],
    [[1.48, yBot, zF], [1.48, yTer, zF]],
    [[-1.48, yTer, zF], [-1.44, yTer, zB]],
    [[1.48, yTer, zF], [1.44, yTer, zB]],
    // Ringmauern links & rechts des Hauptbaus
    [[-1.12, yWall, 0.16], [-0.42, yWall, 0.16]],
    [[0.42, yWall, 0.16], [1.12, yWall, 0.16]],
    [[-1.12, yWall, -0.16], [-0.42, yWall, -0.16]],
    [[0.42, yWall, -0.16], [1.12, yWall, -0.16]],
    // Torpfeiler links & rechts
    [[-0.34, yBot, zF], [-0.34, yWall + 0.04, zF]],
    [[0.34, yBot, zF], [0.34, yWall + 0.04, zF]],
    [[-0.34, yWall + 0.04, zF], [0.34, yWall + 0.04, zF]],
  ];

  // Großes gewölbtes Burgtor + inneres warmes Lichtportal
  const outerArch = Array.from({ length: 19 }, (_, i) => {
    const a = Math.PI - (i / 18) * Math.PI;
    return [Math.cos(a) * 0.25, -0.44 + Math.sin(a) * 0.26, zF];
  });
  const innerArch = Array.from({ length: 15 }, (_, i) => {
    const a = Math.PI - (i / 14) * Math.PI;
    return [Math.cos(a) * 0.15, -0.48 + Math.sin(a) * 0.18, zF - 0.04];
  });
  const gate = [
    [[-0.25, yBot, zF], [-0.25, -0.44, zF]],
    [[0.25, yBot, zF], [0.25, -0.44, zF]],
    outerArch,
    [[-0.15, yBot + 0.02, zF - 0.04], [-0.15, -0.48, zF - 0.04]],
    [[0.15, yBot + 0.02, zF - 0.04], [0.15, -0.48, zF - 0.04]],
    innerArch,
    // Warmes goldenes Torlicht im Durchgang
    [[0, yBot + 0.04, zF - 0.08], [0, -0.34, zF - 0.08]],
  ];

  return [
    curves('terrace', stone, { w: 0.96 }),
    curves('gate', gate, { w: 1.08 }),
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// 2. Zentraler Palas, Hauptturm (y ≈ +0,92) & vier z-gestaffelte asymmetrische Seitentürme mit Kegeldächern
// ---------------------------------------------------------------------------------------------------------------------
const TURRETS = [
  // { cx, cz, r, yBase, yEaves, yPeak, hasWindow, dir } — yBase sauber oberhalb der Terrasse (-0.50) abgesetzt
  { cx: -1.16, cz: 0.22, r: 0.13, yBase: -0.44, yEaves: 0.06, yPeak: 0.42, hasWindow: false, dir: 1 },
  { cx: -0.68, cz: -0.26, r: 0.15, yBase: -0.44, yEaves: 0.28, yPeak: 0.70, hasWindow: true, dir: 1 },
  { cx: 0.64, cz: 0.18, r: 0.15, yBase: -0.44, yEaves: 0.20, yPeak: 0.58, hasWindow: true, dir: 1 },
  { cx: 1.18, cz: -0.24, r: 0.12, yBase: -0.44, yEaves: 0.02, yPeak: 0.36, hasWindow: false, dir: 1 },
];

const MAIN_SPIRE = { cx: -0.02, cz: -0.02, r: 0.155, yBase: 0.28, yEaves: 0.54, yPeak: 0.89 };

function spireLines(t, roofOut, shaftOut, flagOut, winOut) {
  const { cx, cz, r, yBase, yEaves, yPeak } = t;
  // Vier schlanke senkrechte Turmrippen + Kranzgesims
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * TAU) / 4;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    shaftOut.push([[x, yBase, z], [x, yEaves, z]]);
    // Steile Kegeldach-Rippen bis knapp unter die Spitze (keine Klumpung an der Spitze)
    const tipInset = 0.06;
    const tx = lerp(x, cx, 1 - tipInset), tz = lerp(z, cz, 1 - tipInset);
    const ty = lerp(yEaves, yPeak, 1 - tipInset);
    roofOut.push([[x, yEaves, z], [tx, ty, tz]]);
  }
  roofOut.push(ringY(cx, yEaves, cz, r * 1.08, 22));
  // Kleines, stolzes Wimpelfähnchen an der Spitze
  flagOut.push([[cx, yPeak, cz], [cx + 0.11, yPeak + 0.025, cz], [cx + 0.07, yPeak - 0.02, cz]]);
  if (t.hasWindow) {
    winOut.push(...lancetLines(cx, yEaves - 0.24, yEaves - 0.04, cz + r + 0.01, 0.052));
  }
}

function towersParts() {
  const keepLines = [];
  const roofLines = [];
  const windowLines = [];
  const flagLines = [];

  // Zentraler Palas (y = -0.44 bis +0.26, z = ±0.20, sauber über der Terrasse abgesetzt)
  const kx = 0.42, kz = 0.20, ky0 = -0.44, ky1 = 0.26;
  keepLines.push(
    [[-kx, ky0, kz], [-kx, ky1, kz]],
    [[kx, ky0, kz], [kx, ky1, kz]],
    [[-kx, ky0, -kz], [-kx, ky1, -kz]],
    [[kx, ky0, -kz], [kx, ky1, -kz]],
    { pts: [[-kx, ky1, kz], [kx, ky1, kz], [kx, ky1, -kz], [-kx, ky1, -kz]], closed: true },
    // Feines Simsband unter den Palas-Fenstern
    [[-kx, -0.05, kz], [kx, -0.05, kz]],
  );

  // Drei edle, lichtdurchflutete Lanzettfenster am zentralen Palas
  for (const wx of [-0.24, 0, 0.24]) {
    windowLines.push(...lancetLines(wx, -0.02, 0.21, kz + 0.015, 0.065));
  }

  // Hoher zentraler Hauptturm & die 4 asymmetrisch gestaffelten Seitentürme
  spireLines(MAIN_SPIRE, roofLines, keepLines, flagLines, windowLines);
  for (const t of TURRETS) spireLines(t, roofLines, keepLines, flagLines, windowLines);

  return [
    curves('keep', keepLines, { w: 0.98 }),
    curves('window', windowLines, { w: 1.05 }),
    curves('roof', roofLines, { w: 1.02 }),
    curves('pennant', flagLines, { w: 1.05 }),
    spot('finial', [MAIN_SPIRE.cx, MAIN_SPIRE.yPeak + 0.015, MAIN_SPIRE.cz], 1, 0.02),
    ...TURRETS.map((t) => spot('finial', [t.cx, t.yPeak + 0.015, t.cz], 1, 0.018)),
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// 3. Drei zarte aufsteigende Sternenbögen & funkelnde Himmelssterne hinter den Türmen
// ---------------------------------------------------------------------------------------------------------------------
function starParts() {
  const arcLeft = bezCurve([
    [-0.92, 0.32, -0.44],
    [-1.12, 0.58, -0.46],
    [-1.32, 0.74, -0.48],
    [-1.46, 0.78, -0.50],
  ], 18);
  const arcCrown = bezCurve([
    [-0.56, 0.60, -0.48],
    [-0.24, 0.88, -0.50],
    [0.24, 0.89, -0.50],
    [0.54, 0.64, -0.48],
  ], 24);
  const arcRight = bezCurve([
    [0.90, 0.34, -0.44],
    [1.12, 0.58, -0.46],
    [1.32, 0.74, -0.48],
    [1.46, 0.76, -0.50],
  ], 18);

  // Drei kleine, klare 4-Strahl-Sterne über den Bogenkämmen
  const starCross = (cx, cy, cz, r) => [
    [[cx - r, cy, cz], [cx + r, cy, cz]],
    [[cx, cy - r * 1.15, cz], [cx, cy + r * 1.15, cz]],
  ];
  const burstLines = [
    ...starCross(-1.42, 0.80, -0.50, 0.068),
    ...starCross(0.0, 0.90, -0.52, 0.074),
    ...starCross(1.42, 0.78, -0.50, 0.068),
  ];

  // Verstreute zarte Himmelsfunken (klar getrennt)
  const skyCoords = [
    [-1.24, 0.84, -0.52], [-0.94, 0.78, -0.52], [-0.42, 0.86, -0.52],
    [0.42, 0.86, -0.52], [0.92, 0.78, -0.52], [1.22, 0.84, -0.52],
    [-0.78, 0.58, -0.50], [0.78, 0.58, -0.50], [-1.50, 0.58, -0.50], [1.50, 0.58, -0.50],
  ];

  return [
    curves('starArc', [arcLeft, arcCrown, arcRight], { w: 0.9 }),
    curves('starBurst', burstLines, { w: 0.95 }),
    ...skyCoords.map((c) => spot('skyStar', c, 1, 0.018)),
  ];
}

function buildModel(k) {
  const pBase = baseParts(), pTowers = towersParts(), pStars = starParts();
  const lens = [partsLen(pBase), partsLen(pTowers), partsLen(pStars) * 1.05];
  const [nBase, nTowers, nStars] = share(k, lens);

  const mBase = assemble(pBase, nBase);
  const mTowers = assemble(pTowers, nTowers);
  const mStars = assemble(pStars, nStars);

  const baseCol = (p, tag) => {
    if (tag === 'gate') return mix(GOLD, WARM, 0.34);
    const h = smooth((p[1] + 0.78) / 0.62);
    return mix(mix(WARM, GOLD, 0.42), mix(WARM, DIAMOND, 0.25), h * 0.6);
  };
  const towerCol = (p, tag) => {
    if (tag === 'window') return mix(GOLD, WARM, 0.26);
    if (tag === 'pennant' || tag === 'finial') return GOLD;
    if (tag === 'roof') {
      const roofU = smooth((p[1] - 0.02) / 0.92);
      return mix(BLUE, VIOLET, 0.26 + 0.48 * roofU);
    }
    const h = smooth((p[1] + 0.50) / 1.0);
    return mix(mix(WARM, GOLD, 0.32), mix(WARM, DIAMOND, 0.28), h);
  };
  const starCol = (p, tag, i) => {
    if (tag === 'starBurst' || tag === 'skyStar') return i % 2 === 0 ? DIAMOND : GOLD;
    return mix(DIAMOND, GOLD, 0.35 + 0.35 * smooth((p[1] - 0.34) / 0.64));
  };

  const cols = [
    ...mBase.pts.map((p, i) => baseCol(p, mBase.tags[i])),
    ...mTowers.pts.map((p, i) => towerCol(p, mTowers.tags[i])),
    ...mStars.pts.map((p, i) => starCol(p, mStars.tags[i], i)),
  ];

  // Turm-Zuordnung für gestaffeltes Wachstum in der Story (Mitte steigt zuerst, Seitentürme folgen harmonisch)
  const towerDelay = mTowers.pts.map((p) => Math.min(1, Math.abs(p[0]) / 1.25) * 0.7);
  // Ursprung für das Aufblühen der Sternenbögen im Finale
  const starOrigin = mStars.pts.map((p) => {
    if (p[0] < -0.68) return [-0.90, 0.32, -0.46];
    if (p[0] > 0.68) return [0.88, 0.34, -0.46];
    return [0.0, 0.56, -0.50];
  });

  return {
    mBase, mTowers, mStars, cols, towerDelay, starOrigin,
    O_TOW: nBase,
    O_STAR: nBase + nTowers,
    k,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Königlicher 3/4-Architekturschwenk mit warmem Laternenschimmer & Himmelsfunken
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;

function castle3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);

  const pose = (j, t, o) => {
    if (j < m.O_TOW) {
      const p = m.mBase.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < m.O_STAR) {
      const idx = j - m.O_TOW, p = m.mTowers.pts[idx], tag = m.mTowers.tags[idx];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      // Zartes Flattern der Wimpelfähnchen an den Turmspitzen
      if (tag === 'pennant') {
        o[2] += 0.016 * Math.sin(t * 2.2 + p[0] * 3.1);
        o[1] += 0.008 * Math.cos(t * 2.2 + p[0] * 2.4);
      }
    } else {
      const p = m.mStars.pts[j - m.O_STAR];
      o[0] = p[0];
      o[1] = p[1] + 0.015 * Math.sin((t * TAU) / 7.5 + p[0] * 2.0);
      o[2] = p[2];
    }
    yaw(o, 0.12 + 0.30 * Math.sin((t * TAU) / 16));
    pitch(o, 0.11);
    return o;
  };

  const light = (j, t) => {
    if (j < m.O_TOW) {
      const tag = m.mBase.tags[j], p = m.mBase.pts[j];
      if (tag === 'gate') return 1.08 + 0.36 * breathe(t, 3.0, p[1] * 1.4);
      return 0.88 + 0.16 * Math.sin(t * 1.1 + p[0] * 1.5);
    }
    if (j < m.O_STAR) {
      const idx = j - m.O_TOW, tag = m.mTowers.tags[idx], p = m.mTowers.pts[idx];
      if (tag === 'window') return 1.05 + 0.38 * breathe(t, 2.8, p[0] * 2.2);
      if (tag === 'finial' || tag === 'pennant') return 1.28 + 0.22 * Math.sin(t * 2.1 + p[0] * 3);
      if (tag === 'roof') return chase(p[1], t, 0.36, 0.95, 0.82, 1.42);
      return 0.92 + 0.16 * Math.sin(t * 1.2 + p[1] * 2.2);
    }
    const idx = j - m.O_STAR, tag = m.mStars.tags[idx], p = m.mStars.pts[idx];
    if (tag === 'starArc') return chase(Math.abs(p[0]), t, 0.48, 0.88, 0.72, 1.48);
    return sparkle(j, t, 0.78, 1.58);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...m.cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.5, 7, 10.5, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('fundament', litPts.slice(0, m.O_TOW), { rigid: true }),
    part('tuerme', litPts.slice(m.O_TOW, m.O_STAR), { rigid: true }),
    part('sterne', litPts.slice(m.O_STAR), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Märchenschloss mit leuchtenden Saphirspitzen',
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
// 3D+ Story (3 Akte): Fundament & Tor erstrahlen → Türme & Spitzen wachsen → Sternenfinale über dem Schloss
// ---------------------------------------------------------------------------------------------------------------------
const ACT = [0, 5.0, 10.5, 16.5];

function castleStory(n) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);

  // Jede Bewegung streng monoton (kein Ausholen, kein Überschwingen -> 0 Finten!)
  const pose = (j, T, o) => {
    const yawAng = lerp(-0.24, 0.28, ease(T / ACT[3]));
    if (j < m.O_TOW) {
      const p = m.mBase.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < m.O_STAR) {
      const idx = j - m.O_TOW, p = m.mTowers.pts[idx];
      // Türme wachsen in Akt 1 streng monoton aus dem Fundament in ihre volle Höhe (linear skaliert ab Terrasse -> keine Klumpung)
      const rise = ease((T - 4.8 - m.towerDelay[idx]) / 4.2);
      const scaleY = lerp(0.80, 1.0, rise);
      o[0] = p[0];
      o[1] = -0.44 + (p[1] + 0.44) * scaleY;
      o[2] = p[2];
    } else {
      const idx = j - m.O_STAR, p = m.mStars.pts[idx], orig = m.starOrigin[idx];
      // Sternenbögen & Himmelsfunken steigen und öffnen sich in Akt 2 streng monoton hinter den Spitzen
      const bloom = ease((T - 10.6) / 4.4);
      const sc = lerp(0.74, 1.0, bloom);
      o[0] = lerp(orig[0], p[0], sc);
      o[1] = lerp(orig[1], p[1], sc) + lerp(-0.18, 0.0, bloom);
      o[2] = lerp(orig[2], p[2], sc);
    }
    yaw(o, yawAng);
    pitch(o, 0.11);
    return o;
  };

  const light = (j, T) => {
    if (j < m.O_TOW) {
      const tag = m.mBase.tags[j], p = m.mBase.pts[j];
      const revealBase = smooth((T - 0.3 - Math.abs(p[0]) * 1.1) / 1.4);
      if (tag === 'gate') return 0.42 + 0.98 * smooth((T - 0.2) / 1.4) * (0.9 + 0.22 * Math.sin(T * 2.0));
      return 0.26 + 0.72 * revealBase;
    }
    if (j < m.O_STAR) {
      const idx = j - m.O_TOW, tag = m.mTowers.tags[idx], p = m.mTowers.pts[idx];
      const riseOn = smooth((T - 4.6 - (p[1] + 0.50) * 1.6) / 1.4);
      const finaleSweep = smooth((T - 11.2) / 1.6) * 0.26;
      if (tag === 'window') return 0.18 + 1.18 * smooth((T - 6.8 - Math.abs(p[0]) * 0.9) / 1.4) * breathe(T, 2.8, p[0] * 2);
      if (tag === 'finial' || tag === 'pennant') return 0.16 + 1.25 * smooth((T - 8.2) / 1.4);
      if (tag === 'roof') return 0.16 + riseOn * chase(p[1], T, 0.38, 0.95, 0.82, 1.42) + finaleSweep;
      return 0.20 + 0.78 * riseOn + finaleSweep * 0.6;
    }
    const idx = j - m.O_STAR, tag = m.mStars.tags[idx], p = m.mStars.pts[idx];
    const bloomOn = smooth((T - 10.6 - Math.abs(p[0]) * 0.45) / 1.2);
    if (tag === 'starArc') return 0.12 + bloomOn * chase(Math.abs(p[0]), T - 10.5, 0.54, 0.85, 0.78, 1.56);
    return 0.10 + bloomOn * sparkle(j, T, 0.84, 1.62);
  };

  const at = (T) => Array.from({ length: k }, (_, j) => [...pose(j, T, [0, 0, 0]), ...m.cols[j]]);
  const rest = n > k ? reserve(n - k, at(ACT[0])) : [];
  const fitPts = [0, 2.5, 5.0, 7.8, 10.5, 13.5, ACT[3]].flatMap((T) => at(T).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const caps = [
    'Fundament und goldenes Burgtor erstrahlen zuerst',
    'Schlanke Türme und Saphirspitzen wachsen in den Himmel',
    'Sternenbögen blühen über dem Märchenschloss auf',
  ];

  return {
    beats: caps.map((caption, a) => {
      const litPts = at(ACT[a]);
      const parts = [
        part('fundament', litPts.slice(0, m.O_TOW), { rigid: true }),
        part('tuerme', litPts.slice(m.O_TOW, m.O_STAR), { rigid: true }),
        part('sterne', litPts.slice(m.O_STAR), { rigid: true }),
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

export const builders = { castle3d, castleStory };
