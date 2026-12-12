// Großes Motiv: Großer 3D-Kompass (3D und 3D+, ab 600 Drohnen, optimal bis 600 beleuchtete Drohnen).
// Monumentaler Navigationskompass: doppelter Messingring mit 16 Teilstrichen und den Himmelsrichtungen
// N/E/S/W, geschwungener 3D-Kardanbügel mit Standfuß, plastische 8-strahlige Windrose in Cyan und Gold,
// frei schwebende Rubin-/Diamant-Kompassnadel und Nord-Leuchtfeuer.
//
//   compassRose3d: ruhiger 3D-Schwenk; die Kompassnadel schwingt streng monoton ohne Überschwinger auf
//     Nord ein und rastet ein, worauf das Nord-Leuchtfeuer und der N-Strahl aufglühen.
//   compassRoseStory: Messinggehäuse und Kardanbügel zeichnen sich in Dreiviertelansicht, der Kompass
//     dreht sich ruhig zum Publikum, die Windrose erstrahlt, die Nadel schwingt aus Südost streng monoton
//     auf Nord und zündet das Nord-Leuchtfeuer.
import { TAU, GOLD, WARM, CYAN, DIAMOND, RED, ORANGE, mix, smooth, yaw, roll, pitch, part, act, trace, breathe, sparkle } from '../../show-motion.js';
import { curves, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 600;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

const BRASS = clampRGB(GOLD);
const BRASS_WARM = clampRGB(mix(GOLD, ORANGE, 0.28));
const ROSE_CYAN = clampRGB(CYAN);
const ROSE_GOLD = clampRGB([255, 214, 122]);
const NEEDLE_N = clampRGB([246, 54, 68]);
const NEEDLE_S = clampRGB(DIAMOND);
const LETTER_COL = clampRGB(mix(DIAMOND, GOLD, 0.35));
const NORTH_COL = clampRGB([255, 118, 92]);
const BEACON_COL = clampRGB([255, 224, 126]);

const circle = (r, z, k = 64) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  }),
  closed: true,
});

/** Linienbuchstaben N, E, S, W um (cx, cy, z) mit halber Höhe h und halber Breite w. */
function cardinalLetters(z = 0.04) {
  const h = 0.09, w = 0.068;
  const N = [[[ -w, 1.15 - h, z], [-w, 1.15 + h, z], [w, 1.15 - h, z], [w, 1.15 + h, z]]];
  const E = [
    [[1.17 + w, h, z], [1.17 - w, h, z], [1.17 - w, -h, z], [1.17 + w, -h, z]],
    [[1.17 - w, 0, z], [1.17 + w * 0.72, 0, z]],
  ];
  const S = [
    [[w, -1.16 + h, z], [-w, -1.16 + h, z], [-w, -1.16, z], [w, -1.16, z], [w, -1.16 - h, z], [-w, -1.16 - h, z]],
  ];
  const W = [
    [[-1.17 - w * 1.15, h, z], [-1.17 - w * 0.55, -h, z], [-1.17, h * 0.35, z], [-1.17 + w * 0.55, -h, z], [-1.17 + w * 1.15, h, z]],
  ];
  return { N, E, S, W };
}

/** Baut das 3D-Kompassmodell für genau k beleuchtete Drohnen, sauber nach Teilen gruppiert. */
function buildModel(k) {
  const parts = [];

  // 1. Messing-Gehäuse: Doppelring, 4 Stege, 16 Teilstriche, Buchstaben N/E/S/W
  const bezelLines = [circle(0.95, 0.055, 64), circle(0.98, -0.055, 64)];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    bezelLines.push([[Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.055], [Math.cos(a) * 0.98, Math.sin(a) * 0.98, -0.055]]);
  }
  parts.push(curves('bezel', bezelLines, { w: 1.05 }));

  const tickLines = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const r0 = i % 4 === 0 ? 0.81 : i % 2 === 0 ? 0.85 : 0.88;
    tickLines.push([[Math.cos(a) * r0, Math.sin(a) * r0, 0.04], [Math.cos(a) * 0.94, Math.sin(a) * 0.94, 0.04]]);
  }
  parts.push(curves('ticks', tickLines, { w: 0.95 }));

  const L = cardinalLetters(0.04);
  parts.push(curves('northMark', L.N, { w: 1.35 }));
  parts.push(curves('cardinals', [...L.E, ...L.S, ...L.W], { w: 1.15 }));

  // 2. Geschwungener 3D-Kardanbügel unter und hinter dem Kompass + Standfuß
  const yokeArc = Array.from({ length: 41 }, (_, i) => {
    const a = -(i / 40) * Math.PI; // 0 (Ost) über -π/2 (unten) nach -π (West)
    const r = 1.11;
    return [Math.cos(a) * r, Math.sin(a) * r - 0.12 * Math.sin(-a), -0.18 * Math.sin(-a) - 0.04];
  });
  const baseRing = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * TAU;
    return [Math.cos(a) * 0.36, -1.34, -0.22 + Math.sin(a) * 0.24];
  });
  const stem = [[0, -1.23, -0.22], [0, -1.34, -0.22]];
  const pins = [[[0.99, 0, 0], [1.11, 0, -0.04]], [[-0.99, 0, 0], [-1.11, 0, -0.04]]];
  parts.push(curves('cradle', [yokeArc, { pts: baseRing, closed: true }, stem, ...pins], { w: 0.95 }));

  // 3. Plastische 8-strahlige Windrose (4 Hauptstrahlen Cyan, 4 Nebenstrahlen Gold, Nabe)
  const roseMain = [];
  const roseSub = [];
  const hub = [0, 0, 0.1];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const tip = [Math.cos(a) * 0.74, Math.sin(a) * 0.74, 0.02];
    const left = [Math.cos(a + Math.PI / 4) * 0.17, Math.sin(a + Math.PI / 4) * 0.17, 0.04];
    const right = [Math.cos(a - Math.PI / 4) * 0.17, Math.sin(a - Math.PI / 4) * 0.17, 0.04];
    roseMain.push([left, tip, right], [hub, tip]);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const tip = [Math.cos(a) * 0.54, Math.sin(a) * 0.54, 0.0];
    const left = [Math.cos(a + Math.PI / 4) * 0.15, Math.sin(a + Math.PI / 4) * 0.15, 0.02];
    const right = [Math.cos(a - Math.PI / 4) * 0.15, Math.sin(a - Math.PI / 4) * 0.15, 0.02];
    roseSub.push([left, tip, right]);
  }
  parts.push(curves('roseMain', roseMain, { w: 1.05 }));
  parts.push(curves('roseSub', roseSub, { w: 0.9 }));
  parts.push(curves('roseHub', [circle(0.15, 0.07, 24)], { w: 0.95 }));

  // 4. Prominente 3D-Diamant-Kompassnadel frei vor der Windrose (z = +0.20..+0.24)
  const zN = 0.2;
  const needleN = [
    [[-0.1, 0, zN], [0, 0.66, zN], [0.1, 0, zN]],
    [[0, 0.08, zN + 0.04], [0, 0.66, zN]],
  ];
  const needleS = [
    [[-0.1, 0, zN], [0, -0.66, zN], [0.1, 0, zN]],
    [[0, -0.08, zN + 0.04], [0, -0.66, zN]],
  ];
  parts.push(curves('needleN', needleN, { w: 1.55 }));
  parts.push(curves('needleS', needleS, { w: 1.35 }));
  parts.push(curves('needleCap', [circle(0.06, zN + 0.045, 16)], { w: 1.1 }));

  // 5. Nord-Leuchtfeuer über dem N-Buchstaben
  const bY = 1.35, bZ = 0.05;
  const beaconLines = [
    [[0, bY - 0.095, bZ], [0, bY + 0.095, bZ]],
    [[-0.095, bY, bZ], [0.095, bY, bZ]],
    [[-0.058, bY - 0.058, bZ], [0.058, bY + 0.058, bZ]],
    [[-0.058, bY + 0.058, bZ], [0.058, bY - 0.058, bZ]],
  ];
  parts.push(curves('beacon', beaconLines, { w: 1.25 }));

  const { pts, tags } = assemble(parts, k);

  // Nach Funktionsgruppen sortieren: gehaeuse | windrose | nadel | leuchtfeuer
  const groupOf = (tg) => {
    if (tg === 'needleN' || tg === 'needleS' || tg === 'needleCap') return 2;
    if (tg === 'beacon') return 3;
    if (tg.startsWith('rose')) return 1;
    return 0;
  };
  const order = [...tags.keys()].sort((a, b) => groupOf(tags[a]) - groupOf(tags[b]) || a - b);
  const ptsO = order.map((j) => pts[j]);
  const tagsO = order.map((j) => tags[j]);
  const colsO = tagsO.map((tg, j) => {
    if (tg === 'bezel' || tg === 'ticks') return BRASS;
    if (tg === 'cradle') return BRASS_WARM;
    if (tg === 'northMark') return NORTH_COL;
    if (tg === 'cardinals') return LETTER_COL;
    if (tg === 'roseMain') return ptsO[j][1] > 0.22 && Math.abs(ptsO[j][0]) < 0.2 ? mix(ROSE_CYAN, GOLD, 0.35) : ROSE_CYAN;
    if (tg === 'roseSub' || tg === 'roseHub') return ROSE_GOLD;
    if (tg === 'needleN') return NEEDLE_N;
    if (tg === 'needleS') return NEEDLE_S;
    if (tg === 'needleCap') return BRASS;
    return BEACON_COL;
  });

  const c0 = tagsO.filter((tg) => groupOf(tg) === 0).length;
  const c1 = tagsO.filter((tg) => groupOf(tg) === 1).length;
  const c2 = tagsO.filter((tg) => groupOf(tg) === 2).length;
  const c3 = k - c0 - c1 - c2;

  return { pts: ptsO, tags: tagsO, cols: colsO, counts: [c0, c1, c2, c3], k };
}

function compassRose3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const [c0, c1, c2] = m.counts;
  const iRose = c0;
  const iNeedle = c0 + c1;
  const iBeacon = c0 + c1 + c2;

  // Nadel schwingt streng monoton von -1.18 rad auf exakt 0 (Nord), kein Überschwinger!
  const needleAngle = (t) => -1.18 * (1 - ease((t - 0.8) / 5.4));
  // Sanfter kontinuierlicher 3D-Schwenk (rein periodisch -> keine Finte)
  const yawAt = (t) => 0.28 * Math.sin((t * TAU) / 14);

  const poseLit = (j, t, o) => {
    const p = m.pts[j];
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    if (j >= iNeedle && j < iBeacon) roll(o, needleAngle(t), 0, 0);
    yaw(o, yawAt(t));
    pitch(o, 0.16);
    return o;
  };

  const lightLit = (j, t) => {
    const tg = m.tags[j];
    const locked = smooth((t - 5.9) / 1.0);
    if (tg === 'beacon') {
      const pulse = 0.55 * Math.exp(-(((t - 6.4) / 0.7) ** 2));
      return 0.48 + locked * (0.85 * breathe(t, 2.4) + pulse);
    }
    if (tg === 'northMark') return 0.92 + 0.48 * locked * breathe(t, 2.4);
    if (tg === 'needleN') return 1.0 + 0.38 * locked;
    if (tg === 'bezel') {
      const a = Math.atan2(m.pts[j][1], m.pts[j][0]);
      return 0.88 + 0.26 * Math.exp(-(((Math.sin((a - t * 0.85) * 0.5)) / 0.28) ** 2));
    }
    if (tg === 'roseMain') return 0.9 + 0.25 * locked * (m.pts[j][1] > 0.1 ? 1.2 : 0.4);
    return 0.94;
  };

  const litAt = (t) => m.pts.map((_, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...m.cols[j]];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 3.5, 7, 10.5, 13].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('gehaeuse', pts.slice(0, iRose), { rigid: true }),
    part('windrose', pts.slice(iRose, iNeedle), { rigid: true }),
    part('nadel', pts.slice(iNeedle, iBeacon), { rigid: true }),
    part('leuchtfeuer', pts.slice(iBeacon, k), { rigid: true }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 13,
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

function compassRoseStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const [c0, c1, c2] = m.counts;
  const iRose = c0;
  const iNeedle = c0 + c1;
  const iBeacon = c0 + c1 + c2;

  // Winkelrank je Punkt für den sanften Lichtlauf entlang des Rings
  const rank = m.pts.map((p) => ((Math.atan2(p[0], p[1]) + TAU) % TAU) / TAU);

  // Streng monotone Drehung aus der Dreiviertelansicht in die Frontale + monotones Einschwingen der Nadel auf Nord
  const yawAt = (t) => 0.56 - 0.62 * ease((t - 0.5) / 6.2);
  const pitchAt = (t) => 0.34 - 0.18 * ease((t - 0.5) / 6.2);
  const needleAngle = (t) => 2.05 * (1 - ease((t - 3.6) / 6.0));

  const poseLit = (j, t, o) => {
    const p = m.pts[j];
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    if (j >= iNeedle && j < iBeacon) roll(o, needleAngle(t), 0, 0);
    yaw(o, yawAt(t));
    pitch(o, pitchAt(t));
    return o;
  };

  const lightLit = (j, t) => {
    const tg = m.tags[j];
    const locked = smooth((t - 9.4) / 1.1);
    if (tg === 'beacon') {
      const flare = 0.72 * Math.exp(-(((t - 10.1) / 0.75) ** 2));
      return 0.24 + locked * (0.98 * breathe(t, 2.3) + flare);
    }
    if (j < iRose) {
      const base = 0.32 + 0.68 * smooth((t - rank[j] * 2.4) / 0.9);
      if (tg === 'northMark') return base + 0.52 * locked * breathe(t, 2.3);
      return base * (t < 4.5 ? trace(rank[j], t, 3.2, { lit: 1 }) : 1);
    }
    if (j < iNeedle) {
      const r = Math.hypot(m.pts[j][0], m.pts[j][1]);
      const bloom = smooth((t - 2.6 - r * 1.1) / 1.1);
      const northWave = locked * (m.pts[j][1] > 0.08 ? 0.38 * breathe(t, 2.5) : 0.1);
      return 0.28 + 0.72 * bloom + northWave;
    }
    // Nadel: glüht schon beim Einschwingen auf, Nordspitze strahlt beim Einrasten
    const on = smooth((t - 3.2) / 1.0);
    return (0.42 + 0.58 * on) * (tg === 'needleN' ? 1.05 + 0.42 * locked * sparkle(j, t, 0.9, 1.18) : 0.95);
  };

  const litAt = (t) => m.pts.map((_, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...m.cols[j]];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 3.5, 7, 10.5, 15.5].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('gehaeuse', pts.slice(0, iRose), { rigid: true }),
    part('windrose', pts.slice(iRose, iNeedle), { rigid: true }),
    part('nadel', pts.slice(iNeedle, iBeacon), { rigid: true }),
    part('leuchtfeuer', pts.slice(iBeacon, k), { rigid: true }),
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

export const builders = { compassRose3d, compassRoseStory };
