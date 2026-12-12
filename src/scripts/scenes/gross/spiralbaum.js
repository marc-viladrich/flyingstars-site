// Großes Motiv: Spiralbaum+ (3D und 3D+, ab 400 Drohnen, optimal bis 450 beleuchtete Drohnen).
// Zwei gegenläufige, offene Kegelspiralen aus klaren Lichtbändern (Smaragdgrün und Champagnergold) mit
// Weihnachtskugeln am Kegelmantel, einem leuchtenden Bodenkranz und einem 3D-Kronenstern an der Spitze.
// Keine Füllung, großzügige Abstände; über CAP hinaus warten Reservedrohnen dunkel hinter der Form.
//
//   spiralTreePlus3d: stetige Drehung um die Baumachse, Lichtlauf steigt ruhig die Spiralen hinauf,
//     Kugeln funkeln, der 3D-Stern atmet an der Spitze.
//   spiralTreePlusStory: konzentrische Lichtringe auf der Bodenebene heben sich streng monoton zur
//     Spiralbaum-Skulptur empor; erst oben entzündet die Lichtwelle den 3D-Kronenstern.
import { TAU, GOLD, WARM, GREEN, CYAN, RED, PINK, DIAMOND, mix, smooth, yaw, pitch, part, act, hash, sparkle, chase, breathe, share } from '../../show-motion.js';
import { curves, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 450;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

// Farben ohne reines Warmweiß (bleiben bei Paket-Tint unverfälscht)
const EMERALD = [56, 224, 132];
const PINE = [42, 186, 128];
const CHAMPAGNE = [255, 214, 118];
const STAR_GOLD = [255, 222, 112];
const SNOW_RING = mix(DIAMOND, CHAMPAGNE, 0.28);
const ORN_COLS = [RED, GOLD, PINK, DIAMOND];

// Baumgeometrie: Höhe von Y_BOT bis Y_TOP, konkaver Tannen-Kegel
const Y_BOT = -0.94;
const Y_TOP = 0.72;
const Y_STAR = 0.94;
const VIEW_PITCH = 0.14;

const coneR = (u) => 0.055 + 0.68 * Math.pow(1 - u, 1.12);

/** Erzeugt eine offene 3D-Polylinie eines 5-zackigen Sterns (geschlossenes Polygon). */
function starPoly3d(cy, rOut, rIn, planeYaw, phase = 0) {
  const pts = [];
  const c = Math.cos(planeYaw);
  const s = Math.sin(planeYaw);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + Math.PI / 2 + phase;
    const r = i % 2 === 0 ? rOut : rIn;
    const x = Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    pts.push([x * c, y, -x * s]);
  }
  return { pts, closed: true };
}

/** Baut genau k beleuchtete Drohnen: Spirale A, Spirale B, Bodenring, Kugeln, 3D-Kronenstern. */
function buildModel(k) {
  const nStar = Math.max(36, Math.round(k * 0.13));
  const nOrn = Math.max(14, Math.min(20, Math.round(k * 0.042)));
  const nBase = Math.max(24, Math.round(k * 0.095));
  const [nA, nB] = share(k - nStar - nOrn - nBase, [1.08, 0.92]);

  const spiralA = [];
  const spiralB = [];
  const baseRing = [];
  const ornaments = [];
  const star = [];

  // Spirale A: 4.5 Windungen nach links (Smaragd -> Gold an der Spitze), gleichmäßig nach Bogenlänge
  const sampleHelix = (count, turns, dir, phase, rOff) => {
    const M = 400;
    const cum = new Float64Array(M + 1);
    const pt = (u) => {
      const r = coneR(u) + rOff;
      const a = dir * u * turns * TAU + phase;
      return [Math.cos(a) * r, lerp(Y_BOT, Y_TOP, u), Math.sin(a) * r];
    };
    let prev = pt(0);
    for (let i = 1; i <= M; i++) {
      const cur = pt(i / M);
      cum[i] = cum[i - 1] + Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
      prev = cur;
    }
    const L = cum[M];
    const out = [];
    for (let i = 0; i < count; i++) {
      const target = ((i + 0.5) / count) * L;
      let idx = 1;
      while (idx < M && cum[idx] < target) idx++;
      const seg = cum[idx] - cum[idx - 1];
      const u = (idx - 1 + (seg > 1e-9 ? (target - cum[idx - 1]) / seg : 0)) / M;
      const r = coneR(u) + rOff;
      const a = dir * u * turns * TAU + phase;
      const y = lerp(Y_BOT, Y_TOP, u);
      out.push({ p: [Math.cos(a) * r, y, Math.sin(a) * r], u, r, a });
    }
    return out;
  };

  for (const s of sampleHelix(nA, 4.5, 1, 0, 0)) {
    const col = clampRGB(s.u < 0.7 ? mix(PINE, EMERALD, s.u / 0.7) : mix(EMERALD, CHAMPAGNE, (s.u - 0.7) / 0.3));
    spiralA.push({ ...s, col });
  }
  for (const s of sampleHelix(nB, 3.6, -1, Math.PI * 0.65, 0.055)) {
    const col = clampRGB(mix(GOLD, CHAMPAGNE, 0.35 + 0.5 * s.u));
    spiralB.push({ ...s, col });
  }

  // Bodenkranz unter dem Baum
  const R_BASE = 0.82;
  for (let i = 0; i < nBase; i++) {
    const a = (i / nBase) * TAU;
    baseRing.push({ p: [Math.cos(a) * R_BASE, Y_BOT - 0.05, Math.sin(a) * R_BASE], a, col: clampRGB(mix(SNOW_RING, GOLD, 0.25 * (i % 2))) });
  }

  // Weihnachtskugeln: frei außen am Kegelmantel mit sicherem Abstand zu beiden Spiralen
  for (let i = 0; i < nOrn; i++) {
    const u = 0.08 + 0.78 * ((i + 0.5) / nOrn);
    const a = i * 2.39996 + 0.75; // goldener Winkel verhindert Häufung
    const r = coneR(u) + 0.135;
    const y = lerp(Y_BOT, Y_TOP, u);
    ornaments.push({ p: [Math.cos(a) * r, y, Math.sin(a) * r], u, r, a, col: clampRGB(ORN_COLS[i % ORN_COLS.length]) });
  }

  // 3D-Kronenstern: zwei gekreuzte 5-zackige Sterne (0° und 90°, phasenversetzt -> 10 freie Spitzen ohne Kollision)
  const starAsm = assemble([
    curves('starA', [starPoly3d(Y_STAR, 0.23, 0.095, 0, 0)], { w: 1 }),
    curves('starB', [starPoly3d(Y_STAR, 0.21, 0.09, Math.PI / 2, Math.PI / 5)], { w: 1 }),
  ], nStar - 1);
  starAsm.pts.forEach((p, i) => {
    star.push({ p, col: clampRGB(starAsm.tags[i] === 'starA' ? STAR_GOLD : mix(STAR_GOLD, DIAMOND, 0.25)) });
  });
  star.push({ p: [0, Y_STAR, 0], col: clampRGB([255, 240, 175]) });

  return { spiralA, spiralB, baseRing, ornaments, star, k };
}

function spiralTreePlus3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const nA = m.spiralA.length;
  const nB = m.spiralB.length;
  const nBase = m.baseRing.length;
  const nOrn = m.ornaments.length;
  const iB = nA;
  const iBase = iB + nB;
  const iOrn = iBase + nBase;
  const iStar = iOrn + nOrn;

  const allItems = [...m.spiralA, ...m.spiralB, ...m.baseRing, ...m.ornaments, ...m.star];
  const OMEGA = 0.26; // sanfte kontinuierliche Drehung (<= 0.35 rad/s, keine Finte)

  const poseLit = (j, t, o) => {
    const p = allItems[j].p;
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    yaw(o, OMEGA * t);
    pitch(o, VIEW_PITCH);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < iB) return chase(m.spiralA[j].u, t, 0.34, 0.58, 0.82, 1.52);
    if (j < iBase) return chase(m.spiralB[j - iB].u, t - 0.9, 0.34, 0.58, 0.85, 1.5);
    if (j < iOrn) return 0.86 + 0.18 * Math.sin(t * 1.4 + m.baseRing[j - iBase].a * 3);
    if (j < iStar) return sparkle(j, t, 0.9, 1.48);
    return breathe(t, 2.8) * 1.12;
  };

  const litAt = (t) => allItems.map((it, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...it.col];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 4, 8, 12].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('spiraleA', pts.slice(0, iB), { rigid: true }),
    part('spiraleB', pts.slice(iB, iBase), { rigid: true }),
    part('boden', pts.slice(iBase, iOrn), { rigid: true }),
    part('kugeln', pts.slice(iOrn, iStar), { rigid: true }),
    part('stern', pts.slice(iStar, k), { rigid: true }),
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

function spiralTreePlusStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const nA = m.spiralA.length;
  const nB = m.spiralB.length;
  const nBase = m.baseRing.length;
  const nOrn = m.ornaments.length;
  const iB = nA;
  const iBase = iB + nB;
  const iOrn = iBase + nBase;
  const iStar = iOrn + nOrn;

  const allItems = [...m.spiralA, ...m.spiralB, ...m.baseRing, ...m.ornaments, ...m.star];
  const OMEGA = 0.22;
  const FLAT_Y = Y_BOT - 0.02;

  // Monotones Aufsteigen: innere/obere Ringe ziehen zuerst nach oben, sodass sich die Spiralen ohne Kreuzung entfalten
  const poseLit = (j, t, o) => {
    const it = allItems[j];
    const p = it.p;
    o[0] = p[0];
    o[2] = p[2];
    if (j < iBase) {
      const u = it.u;
      const yStart = FLAT_Y + (j < iB ? 0.16 : 0.22) * u; // getrennte Höhenlagen je Spirale in der Ruhelage
      const lift = ease((t - 0.6 - (1 - u) * 0.9) / 4.8);
      o[1] = lerp(yStart, p[1], lift);
    } else if (j < iOrn) {
      o[1] = p[1];
    } else if (j < iStar) {
      const u = it.u;
      const yStart = FLAT_Y + 0.12 + 0.18 * u;
      const lift = ease((t - 1.0 - (1 - u) * 0.8) / 4.6);
      o[1] = lerp(yStart, p[1], lift);
    } else {
      const lift = ease((t - 0.5) / 5.0);
      o[1] = lerp(FLAT_Y + 0.34 + (p[1] - Y_STAR) * 0.72, p[1], lift);
    }
    yaw(o, OMEGA * t);
    pitch(o, VIEW_PITCH);
    return o;
  };

  const lightLit = (j, t) => {
    const risen = smooth((t - 5.2) / 1.4);
    if (j < iB) {
      const u = m.spiralA[j].u;
      return 0.72 + 0.28 * smooth((t - 0.4) / 1.2) + risen * (chase(u, t - 5.0, 0.36, 0.58, 0, 0.62));
    }
    if (j < iBase) {
      const u = m.spiralB[j - iB].u;
      return 0.72 + 0.28 * smooth((t - 0.8) / 1.2) + risen * (chase(u, t - 5.8, 0.36, 0.58, 0, 0.6));
    }
    if (j < iOrn) return 0.92 + 0.16 * Math.sin(t * 1.5 + m.baseRing[j - iBase].a * 2);
    if (j < iStar) return 0.45 + 0.55 * smooth((t - 4.4) / 1.8) * sparkle(j, t, 0.85, 1.45);
    // Kronenstern entzündet sich strahlend am Gipfel der Geschichte
    const ignite = smooth((t - 5.6) / 1.3);
    const burst = 0.55 * Math.exp(-(((t - 6.6) / 0.75) ** 2));
    return 0.32 + ignite * (0.95 * breathe(t, 2.5) + burst);
  };

  const litAt = (t) => allItems.map((it, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...it.col];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 3.2, 6.4, 10, 14].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('spiraleA', pts.slice(0, iB), { rigid: false }),
    part('spiraleB', pts.slice(iB, iBase), { rigid: false }),
    part('boden', pts.slice(iBase, iOrn), { rigid: true }),
    part('kugeln', pts.slice(iOrn, iStar), { rigid: false }),
    part('stern', pts.slice(iStar, k), { rigid: false }),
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

export const builders = { spiralTreePlus3d, spiralTreePlusStory };
