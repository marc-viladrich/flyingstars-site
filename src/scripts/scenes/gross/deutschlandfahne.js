// Großes Motiv: Deutschland-Umriss mit Schwarz-Rot-Gold-Band & Europäische Union (3D und 3D+,
// ab 400–600 Drohnen, optimal bis 680 beleuchtete Drohnen).
//
//   germanyFlag3d / germanyFlagStory: originalgetreue geografische Silhouette Deutschlands
//     (Schleswig-Holstein, Ostsee, Oder-Neiße, Alpen, Basel-Knie, Rhein, Nordsee) mit feinen inneren
//     Konturbögen großer Bundesländer (Bayern, Baden-Württemberg, NRW, Berlin/Brandenburg) sowie einem
//     wehenden 3D-Fahnenband in dunklem Bernstein-Gold (oberes Band lesbar vor Nachthimmel), leuchtendem
//     Rot und hellem Gold. In Story: erst Außengrenze → Bundesländer → das Fahnenband hebt sich monoton
//     in den Wind und weht.
//   euFlag3d / euFlagStory: majestätische wehende 3D-Europafahne im Verhältnis 3:2 aus offenem
//     königsblauem Lichtgewebe (mit freiem Kranz um das Zentrum) und dem exakten Kreis aus zwölf
//     aufrecht stehenden goldenen fünfzackigen Sternen, die exakt auf derselben Tuchwelle reiten.
import { TAU, GOLD, RED, BLUE, CYAN, DIAMOND, ORANGE, mix, smooth, yaw, pitch, part, act, trace, breathe, sparkle, share } from '../../show-motion.js';
import { curves, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 680;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

// =====================================================================================================================
// Teil A: Deutschland-Silhouette + Bundesländer + wehendes 3D-Band Schwarz-Rot-Gold
// =====================================================================================================================
const DE_LON0 = 10.45;
const DE_LAT0 = 51.16;
const DE_SY = 1.82 / 7.79; // 47.27°N .. 55.06°N -> 1.82 Einheiten hoch
const DE_SX = DE_SY * 0.628; // cos(51.16°) für unverzerrte Geografie
const DE_CX = -0.34;
const DE_Z = -0.2;

const geo = ([lon, lat], z = DE_Z) => [DE_CX + (lon - DE_LON0) * DE_SX, (lat - DE_LAT0) * DE_SY, z];

// Geografische Hauptkontur Deutschlands im Uhrzeigersinn ab Nordfriesland/Sylt
const DE_BORDER_LL = [
  [8.4, 54.9], [9.45, 54.85], [10.12, 54.35], [11.15, 54.44], [10.85, 53.95],
  [12.12, 54.15], [13.42, 54.64], [14.22, 53.88], [14.42, 53.26], [14.72, 52.08],
  [15.04, 51.26], [14.12, 50.84], [12.88, 50.44], [12.16, 50.25], [13.18, 49.14],
  [13.84, 48.77], [13.45, 48.55], [12.82, 48.1], [13.02, 47.55], [12.18, 47.66],
  [11.0, 47.42], [10.22, 47.27], [9.65, 47.55], [8.55, 47.66], [7.58, 47.58],
  [7.55, 48.16], [8.2, 48.98], [7.35, 49.12], [6.36, 49.47], [6.13, 50.13],
  [6.05, 50.78], [5.87, 51.05], [6.2, 51.85], [7.06, 52.26], [7.2, 53.35],
  [7.92, 53.68], [8.55, 53.54], [8.7, 53.88], [9.0, 54.1], [8.6, 54.46],
];

// Feine innere Konturbögen großer Bundesländer (ohne die Außengrenze zu überlagern)
const LAENDER_LL = {
  bayern: [[9.15, 50.08], [9.95, 50.32], [10.85, 50.25], [11.82, 50.22]],
  bayernWest: [[9.15, 50.08], [9.65, 49.55], [10.12, 48.92], [10.02, 48.35], [10.12, 47.72]],
  bwNord: [[8.38, 49.08], [8.95, 49.42], [9.62, 49.55]],
  nrw: [[6.45, 50.48], [7.35, 50.74], [8.25, 50.85], [8.92, 51.35], [8.85, 52.12], [7.55, 52.24]],
  brandenburg: [[11.65, 53.05], [12.6, 53.24], [13.75, 53.26]],
  brandenburgSud: [[12.35, 52.08], [13.3, 51.68], [14.32, 51.62]],
};
const BERLIN_PT = geo([13.4, 52.52], DE_Z + 0.03);

// Farben Deutschland: oberes Band warmes dunkles Bernstein-Gold (gut lesbar statt unsichtbarem Schwarz)
const DE_OUTLINE = clampRGB(mix(DIAMOND, GOLD, 0.35));
const DE_LAENDER = clampRGB(mix(CYAN, DIAMOND, 0.45));
const DE_BERLIN = clampRGB([255, 224, 118]);
const BAND_DARK = clampRGB([176, 118, 42]);
const BAND_RED = clampRGB([244, 46, 58]);
const BAND_GOLD = clampRGB([255, 212, 62]);
const POLE_COL = clampRGB(mix(DIAMOND, GOLD, 0.3));

const FLAG_X0 = -0.06;
const FLAG_W = 1.22;
const FLAG_H = 0.78;
const FLAG_Z0 = 0.2;

function buildGermanyModel(k) {
  const nMap = Math.round(k * 0.56);
  const nFlag = k - nMap;

  // Karte: Außenkontur, Bundesländer, Berlin-Stern
  const mapParts = [
    curves('border', [{ pts: DE_BORDER_LL.map((p) => geo(p)), closed: true }], { w: 1.55 }),
    curves('laender', Object.values(LAENDER_LL).map((line) => line.map((p) => geo(p, DE_Z + 0.015))), { w: 0.72 }),
    curves('berlin', [
      [[BERLIN_PT[0] - 0.055, BERLIN_PT[1], BERLIN_PT[2]], [BERLIN_PT[0] + 0.055, BERLIN_PT[1], BERLIN_PT[2]]],
      [[BERLIN_PT[0], BERLIN_PT[1] - 0.055, BERLIN_PT[2]], [BERLIN_PT[0], BERLIN_PT[1] + 0.055, BERLIN_PT[2]]],
    ], { w: 1.1 }),
  ];
  const map = assemble(mapParts, nMap);

  // Fahne: Stange + je 3 offene horizontale Bandlinien für Schwarz (Bernstein), Rot, Gold (9 saubere Linien)
  const nPole = Math.max(12, Math.round(nFlag * 0.07));
  const nRibbons = nFlag - nPole;
  const rows = 9;
  const perRow = share(nRibbons, Array(rows).fill(1));
  const flag = [];

  for (let i = 0; i < nPole; i++) {
    const f = i / Math.max(1, nPole - 1);
    flag.push({ u: 0, y0: lerp(-0.56, 0.46, f), band: -1, col: POLE_COL });
  }
  for (let r = 0; r < rows; r++) {
    const band = Math.floor(r / 3); // 0 = oben (dunkel), 1 = Mitte (rot), 2 = unten (gold)
    const sub = r % 3;
    // Leichter Abstand zwischen den drei Farbbändern für klare Farbtrennung
    const yTop = FLAG_H / 2 - band * (FLAG_H / 3) - 0.025;
    const yBot = FLAG_H / 2 - (band + 1) * (FLAG_H / 3) + 0.025;
    const y0 = lerp(yTop, yBot, sub / 2);
    const col = band === 0 ? BAND_DARK : band === 1 ? BAND_RED : BAND_GOLD;
    const m = perRow[r];
    for (let i = 0; i < m; i++) {
      const u = 0.055 + 0.945 * ((i + 0.5) / m);
      flag.push({ u, y0, band, col });
    }
  }

  // Karte sortieren: border | laender | berlin
  const rankMap = (tg) => (tg === 'border' ? 0 : tg === 'laender' ? 1 : 2);
  const ord = [...map.tags.keys()].sort((a, b) => rankMap(map.tags[a]) - rankMap(map.tags[b]) || a - b);
  const mapPts = ord.map((j) => map.pts[j]);
  const mapTags = ord.map((j) => map.tags[j]);
  const mapCols = mapTags.map((tg) => (tg === 'border' ? DE_OUTLINE : tg === 'laender' ? DE_LAENDER : DE_BERLIN));
  const nBorder = mapTags.filter((tg) => tg === 'border').length;
  const nLaender = mapTags.filter((tg) => tg === 'laender').length;
  const nBerlin = nMap - nBorder - nLaender;

  // Entlang der Außengrenze: Winkel ab Nord für sauberen Lichtlauf
  const borderRank = mapPts.map((p) => {
    const a = Math.atan2(p[0] - DE_CX, p[1]);
    return ((a + TAU) % TAU) / TAU;
  });

  return { mapPts, mapTags, mapCols, borderRank, flag, nBorder, nLaender, nBerlin, nMap, k };
}

function germanyFlag3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildGermanyModel(k);
  const iLaender = m.nBorder;
  const iBerlin = iLaender + m.nLaender;
  const iFlag = m.nMap;

  const yawAt = (t) => 0.22 * Math.sin((t * TAU) / 14);
  const poseLit = (j, t, o) => {
    if (j < iFlag) {
      const p = m.mapPts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else {
      const f = m.flag[j - iFlag];
      const wave = Math.sin(4.4 * f.u - 2.1 * t);
      const lift = Math.sin(4.4 * f.u - 2.1 * t - 0.65);
      o[0] = FLAG_X0 + f.u * FLAG_W;
      o[1] = f.y0 + 0.032 * f.u * lift;
      o[2] = FLAG_Z0 + 0.085 * f.u * wave;
    }
    yaw(o, yawAt(t));
    pitch(o, 0.1);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < iLaender) return 0.92 + 0.28 * Math.exp(-((((m.borderRank[j] - ((t / 6.5) % 1) + 1.5) % 1 - 0.5) / 0.08) ** 2));
    if (j < iBerlin) return 0.78 + 0.14 * Math.sin(t * 1.4 + j * 0.1);
    if (j < iFlag) return breathe(t, 2.4) * 1.18;
    const f = m.flag[j - iFlag];
    if (f.band < 0) return 0.92;
    const crest = 0.5 + 0.5 * Math.cos(4.4 * f.u - 2.1 * t);
    return (f.band === 0 ? 0.96 : 0.92) + 0.28 * f.u * crest;
  };

  const allCols = [...m.mapCols, ...m.flag.map((f) => f.col)];
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 3.5, 7, 10.5, 14].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('grenze', pts.slice(0, iLaender), { rigid: true }),
    part('laender', pts.slice(iLaender, iFlag), { rigid: true }),
    part('fahne', pts.slice(iFlag, k), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 14,
        drones: k,
        shimmer: false,
        fitPts,
        live: (b, j, t, o) => {
          if (j >= k) { const q = pts[j]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
          poseLit(j, t, o);
          o[3] = lightLit(j, t);
        },
      }),
    }],
  };
}

function germanyFlagStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildGermanyModel(k);
  const iLaender = m.nBorder;
  const iBerlin = iLaender + m.nLaender;
  const iFlag = m.nMap;

  // Story: erst Außengrenze (0..4s) -> Bundesländer & Berlin (4..7.5s) -> Fahnenband hebt sich monoton in den Wind (7.2..11.2s)
  const poseLit = (j, t, o) => {
    const yawWhole = 0.28 - 0.44 * ease((t - 1.0) / 13.5); // einziger ruhiger Schwenk ohne Umkehr
    if (j < iFlag) {
      const p = m.mapPts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else {
      const f = m.flag[j - iFlag];
      const unfurl = ease((t - 7.2) / 3.8);
      // Hängt anfangs im Winkel -55° ruhig an der Stange (volle Länge -> kein Zusammendrücken!) und hebt sich monoton
      const ang = -0.95 * (1 - unfurl);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const lx = f.u * FLAG_W;
      const ly = f.y0;
      const wave = unfurl * Math.sin(4.4 * f.u - 2.1 * t);
      const lift = unfurl * Math.sin(4.4 * f.u - 2.1 * t - 0.65);
      o[0] = FLAG_X0 + lx * ca - ly * sa * 0.22;
      o[1] = lx * sa * 0.65 + ly + 0.028 * f.u * lift;
      o[2] = FLAG_Z0 + 0.08 * f.u * wave;
    }
    yaw(o, yawWhole);
    pitch(o, 0.1);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < iLaender) {
      const r = m.borderRank[j];
      const on = smooth((t - r * 3.0) / 0.85);
      return 0.24 + 0.8 * on * (t < 4.5 ? trace(r, t, 3.2, { lit: 1 }) : 1);
    }
    if (j < iBerlin) {
      const idx = (j - iLaender) / Math.max(1, m.nLaender);
      const on = smooth((t - 3.8 - idx * 2.4) / 1.0);
      return 0.22 + 0.72 * on;
    }
    if (j < iFlag) {
      const on = smooth((t - 6.0) / 1.0);
      return 0.24 + on * breathe(t, 2.3) * 1.12;
    }
    const f = m.flag[j - iFlag];
    const on = smooth((t - 7.2 - f.u * 2.2) / 0.9);
    const crest = 0.5 + 0.5 * Math.cos(4.4 * f.u - 2.1 * t);
    return 0.22 + on * ((f.band === 0 ? 0.82 : 0.78) + 0.26 * f.u * crest);
  };

  const allCols = [...m.mapCols, ...m.flag.map((f) => f.col)];
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 4, 8, 11.5, 15.5].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('grenze', pts.slice(0, iLaender), { rigid: true }),
    part('laender', pts.slice(iLaender, iFlag), { rigid: true }),
    part('fahne', pts.slice(iFlag, k), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 16,
        drones: k,
        shimmer: false,
        fitPts,
        live: (b, j, t, o) => {
          if (j >= k) { const q = pts[j]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
          poseLit(j, t, o);
          o[3] = lightLit(j, t);
        },
      }),
    }],
  };
}

// =====================================================================================================================
// Teil B: Europäische Union — wehende 3D-Flagge mit 12 aufrechten goldenen Sternen
// =====================================================================================================================
const EU_W = 2.08;
const EU_H = 1.38;
const EU_X0 = -EU_W / 2;
const EU_R = 0.45; // Kreisradius der 12 Sterne (1/3 der Fahnenhöhe)
const EU_BLUE = clampRGB([42, 92, 246]);
const EU_BLUE_HI = clampRGB([78, 134, 255]);
const EU_GOLD = clampRGB([255, 214, 58]);
const EU_POLE = clampRGB(mix(DIAMOND, GOLD, 0.35));

/** Exakte 10 Eckpunkte (5 äußere Spitzen + 5 innere Kerben) eines aufrecht stehenden 5-zackigen EU-Sterns. */
function euStarPoints(cx, cy, rOut, rIn) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * TAU;
    const r = i % 2 === 0 ? rOut : rIn;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/** Schneidet eine waagerechte/senkrechte Tuchlinie sauber um den Sternenkranz aus, damit kein Punkt kollidiert. */
function clipAnnulus(p0, p1, rMin, rMax, steps = 80) {
  const runs = [];
  let cur = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const x = lerp(p0[0], p1[0], f);
    const y = lerp(p0[1], p1[1], f);
    const r = Math.hypot(x, y);
    if (r > rMin && r < rMax) {
      if (cur.length > 1) runs.push(cur);
      cur = [];
    } else {
      cur.push([x, y, 0]);
    }
  }
  if (cur.length > 1) runs.push(cur);
  return runs;
}

function buildEuModel(k) {
  const nPole = Math.max(16, Math.round(k * 0.045));
  const perStar = 10; // genau die 10 scharfen Stern-Ecken -> optimale Lesbarkeit und großer Abstand
  const nStars = 12 * perStar;
  const nCloth = k - nPole - nStars;

  // Fahnenstange links bei x = EU_X0 - 0.06
  const pole = [];
  for (let i = 0; i < nPole; i++) {
    const f = i / Math.max(1, nPole - 1);
    pole.push({ x: EU_X0 - 0.06, y: lerp(-0.88, 0.82, f), u: 0, col: EU_POLE });
  }

  // Offenes königsblaues Tuchgitter: sauberer Außenrahmen + 5 horizontale + 5 vertikale Wellenlinien
  const clothLines = [
    { pts: [[-EU_W / 2, -EU_H / 2, 0], [EU_W / 2, -EU_H / 2, 0], [EU_W / 2, EU_H / 2, 0], [-EU_W / 2, EU_H / 2, 0]], closed: true },
  ];
  for (let r = 1; r <= 5; r++) {
    const y = lerp(-EU_H / 2, EU_H / 2, r / 6);
    for (const seg of clipAnnulus([-EU_W / 2, y], [EU_W / 2, y], EU_R - 0.12, EU_R + 0.12)) clothLines.push(seg);
  }
  for (let c = 1; c <= 5; c++) {
    const x = lerp(-EU_W / 2, EU_W / 2, c / 6);
    for (const seg of clipAnnulus([x, -EU_H / 2], [x, EU_H / 2], EU_R - 0.12, EU_R + 0.12)) clothLines.push(seg);
  }
  const clothAsm = assemble([curves('tuch', clothLines, { w: 1 })], nCloth);
  const cloth = clothAsm.pts.map(([x, y]) => {
    const u = Math.max(0, Math.min(1, (x - EU_X0) / EU_W));
    const edge = Math.abs(Math.abs(x) - EU_W / 2) < 0.04 || Math.abs(Math.abs(y) - EU_H / 2) < 0.04;
    return { x, y, u, col: edge ? EU_BLUE_HI : EU_BLUE };
  });

  // Exakt 12 aufrecht stehende goldene 5-zackige Sterne im Uhrzeigersinn ab 12 Uhr
  const stars = [];
  for (let s = 0; s < 12; s++) {
    const a = Math.PI / 2 - (s / 12) * TAU;
    const cx = Math.cos(a) * EU_R;
    const cy = Math.sin(a) * EU_R;
    for (const [x, y] of euStarPoints(cx, cy, 0.088, 0.04)) {
      const u = Math.max(0, Math.min(1, (x - EU_X0) / EU_W));
      stars.push({ x, y, u, starIdx: s, col: EU_GOLD });
    }
  }

  return { pole, cloth, stars, k };
}

/** Gemeinsame 3D-Tuchwelle für blaues Gewebe und alle 12 Sterne (am linken Mast verankert). */
function clothWave(x, y, u, t, zOff, amp, o) {
  const ph = 4.6 * u - 2.0 * t;
  const dz = amp * 0.135 * u * Math.sin(ph);
  const dy = amp * 0.032 * u * Math.sin(ph - 0.55);
  o[0] = x;
  o[1] = y + dy;
  o[2] = zOff + dz;
  return o;
}

function euFlag3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildEuModel(k);
  const iCloth = m.pole.length;
  const iStars = iCloth + m.cloth.length;

  const poseLit = (j, t, o) => {
    if (j < iCloth) {
      const p = m.pole[j];
      o[0] = p.x; o[1] = p.y; o[2] = 0;
    } else if (j < iStars) {
      const q = m.cloth[j - iCloth];
      clothWave(q.x, q.y, q.u, t, 0, 1, o);
    } else {
      const s = m.stars[j - iStars];
      clothWave(s.x, s.y, s.u, t, 0.055, 1, o);
    }
    yaw(o, -0.22 + 0.16 * Math.sin((t * TAU) / 15));
    pitch(o, 0.08);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < iCloth) return 0.92;
    if (j < iStars) {
      const q = m.cloth[j - iCloth];
      return 0.88 + 0.28 * q.u * (0.5 + 0.5 * Math.cos(4.6 * q.u - 2.0 * t));
    }
    const s = m.stars[j - iStars];
    return 1.05 + 0.34 * Math.exp(-((((s.starIdx / 12 - ((t / 4.8) % 1) + 1.5) % 1 - 0.5) / 0.14) ** 2));
  };

  const allCols = [...m.pole.map((p) => p.col), ...m.cloth.map((p) => p.col), ...m.stars.map((p) => p.col)];
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 3.5, 7, 10.5, 14].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('mast', pts.slice(0, iCloth), { rigid: true }),
    part('tuch', pts.slice(iCloth, iStars), { rigid: false }),
    part('sterne', pts.slice(iStars, k), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 14,
        drones: k,
        shimmer: false,
        fitPts,
        live: (b, j, t, o) => {
          if (j >= k) { const q = pts[j]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
          poseLit(j, t, o);
          o[3] = lightLit(j, t);
        },
      }),
    }],
  };
}

function euFlagStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildEuModel(k);
  const iCloth = m.pole.length;
  const iStars = iCloth + m.cloth.length;

  // Story: 12 goldene Sterne zünden reihum im Uhrzeigersinn (0..4.8s), die Fahne schwenkt ruhig aus dem
  // Profil in die Dreiviertelansicht (monoton!), das königsblaue Tuch erstrahlt vom Mast aus und weht stolz.
  const poseLit = (j, t, o) => {
    const yawWhole = 0.48 - 0.72 * ease((t - 0.6) / 7.5);
    if (j < iCloth) {
      const p = m.pole[j];
      o[0] = p.x; o[1] = p.y; o[2] = 0;
    } else if (j < iStars) {
      const q = m.cloth[j - iCloth];
      clothWave(q.x, q.y, q.u, t, 0, 1, o);
    } else {
      const s = m.stars[j - iStars];
      clothWave(s.x, s.y, s.u, t, 0.055, 1, o);
    }
    yaw(o, yawWhole);
    pitch(o, 0.08);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < iCloth) return 0.75 + 0.25 * smooth((t - 3.5) / 1.5);
    if (j < iStars) {
      const q = m.cloth[j - iCloth];
      const on = smooth((t - 4.0 - q.u * 3.0) / 1.1);
      const crest = 0.5 + 0.5 * Math.cos(4.6 * q.u - 2.0 * t);
      return 0.24 + on * (0.7 + 0.3 * q.u * crest);
    }
    const s = m.stars[j - iStars];
    const ignite = smooth((t - 0.35 - s.starIdx * 0.32) / 0.75);
    const crown = smooth((t - 8.2) / 1.2) * 0.4 * Math.exp(-((((s.starIdx / 12 - ((t / 4.2) % 1) + 1.5) % 1 - 0.5) / 0.14) ** 2));
    return 0.24 + ignite * (0.92 * sparkle(j, t, 0.92, 1.14) + crown);
  };

  const allCols = [...m.pole.map((p) => p.col), ...m.cloth.map((p) => p.col), ...m.stars.map((p) => p.col)];
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 4, 8, 12, 15.5].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('mast', pts.slice(0, iCloth), { rigid: true }),
    part('tuch', pts.slice(iCloth, iStars), { rigid: false }),
    part('sterne', pts.slice(iStars, k), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 16,
        drones: k,
        shimmer: false,
        fitPts,
        live: (b, j, t, o) => {
          if (j >= k) { const q = pts[j]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
          poseLit(j, t, o);
          o[3] = lightLit(j, t);
        },
      }),
    }],
  };
}

export const builders = { germanyFlag3d, germanyFlagStory, euFlag3d, euFlagStory };
