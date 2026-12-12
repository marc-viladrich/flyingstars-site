// Großes Motiv: Sternenkuppel (3D und 3D+, ab 500 Drohnen, optimal bis 520 beleuchtete Drohnen).
// Eine monumentale 3D-Armillarsphäre: drei frei ineinander geschachtelte, vergoldete Kardanringe in
// getrennten Radien (keine Kollision) umschließen einen facettierten 3D-Bethlehem-/Polystern mit
// radialen Lichtstrahlen. Über CAP hinaus warten Reservedrohnen dunkel hinter der Form.
//
//   starDome3d: die drei Kardanringe drehen sich ruhig und stetig um ihre geneigten Achsen, der zentrale
//     Polystern kreist langsam, Lichtwellen strömen über die acht Strahlen nach außen.
//   starDomeStory: alle drei Ringe beginnen koplanar als goldene Halos und klappen streng monoton in ihre
//     himmlische 3D-Sphäre auf, während der innere Stern entzündet und Strahlenpulse aussendet.
import { TAU, GOLD, ORANGE, CYAN, DIAMOND, mix, smooth, yaw, roll, pitch, part, act, chase, breathe, sparkle, share } from '../../show-motion.js';
import { curves, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 520;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

const RING1_COL = clampRGB(GOLD);
const RING2_COL = clampRGB(mix(GOLD, ORANGE, 0.3));
const RING3_COL = clampRGB(mix(GOLD, DIAMOND, 0.36));
const STAR_CORE = clampRGB([255, 224, 128]);
const STAR_EDGE = clampRGB(DIAMOND);
const RAY_COL = clampRGB(mix(DIAMOND, CYAN, 0.38));

const R1 = 1.04;
const R2 = 0.9;
const R3 = 0.76;
const VIEW_PITCH = 0.16;

/** Baut genau k beleuchtete Drohnen: 3 Kardanringe, 3D-Polystern und 8 radiale Lichtstrahlen. */
function buildModel(k) {
  const [n1, n2, n3, nStar, nRays] = share(k, [1.22, 1.06, 0.9, 1.38, 0.64]);

  // Jeder Ring startet im lokalen Rahmen als Kreis in der XY-Ebene (z = 0) mit kleinen Graduationsmarken
  const makeRing = (count, R, tickCount, col, colTick) => {
    const tickPts = Math.min(tickCount, Math.floor(count * 0.15));
    const main = count - tickPts;
    const out = [];
    for (let i = 0; i < main; i++) {
      const a = (i / main) * TAU;
      out.push({ p: [Math.cos(a) * R, Math.sin(a) * R, 0], a, col });
    }
    for (let i = 0; i < tickPts; i++) {
      const a = (i / tickPts) * TAU;
      const rt = R + 0.055;
      out.push({ p: [Math.cos(a) * rt, Math.sin(a) * rt, 0], a, col: colTick });
    }
    return out;
  };

  const ring1 = makeRing(n1, R1, 8, RING1_COL, clampRGB(mix(GOLD, DIAMOND, 0.45)));
  const ring2 = makeRing(n2, R2, 6, RING2_COL, clampRGB(GOLD));
  const ring3 = makeRing(n3, R3, 4, RING3_COL, clampRGB(DIAMOND));

  // 3D-Bethlehem-/Polystern: 6 Hauptspitzen (vertikal leicht verlängert) verbunden mit 8 Oktanten-Tälern
  const tips = [
    [0, 0.52, 0],   // oben (Bethlehem-Spitze)
    [0, -0.56, 0],  // unten (leicht länger für klassische Sternproportion)
    [0.44, 0, 0], [-0.44, 0, 0],
    [0, 0, 0.44], [0, 0, -0.44],
  ];
  const v = 0.135;
  const valleys = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) valleys.push([sx * v, sy * v, sz * v]);
  const starSegs = [];
  // Jede Spitze verbindet sich mit ihren 4 anliegenden Oktanten-Tälern (24 scharfe Facettenkanten)
  for (const t of tips) {
    for (const q of valleys) {
      const match = (t[0] !== 0 && Math.sign(t[0]) === Math.sign(q[0]))
        || (t[1] !== 0 && Math.sign(t[1]) === Math.sign(q[1]))
        || (t[2] !== 0 && Math.sign(t[2]) === Math.sign(q[2]));
      if (match) starSegs.push([t, q]);
    }
  }
  const starAsm = assemble([curves('star', starSegs, { w: 1 })], nStar);
  const star = starAsm.pts.map((p) => {
    const r = Math.hypot(p[0], p[1], p[2]);
    return { p, r, col: clampRGB(mix(STAR_CORE, STAR_EDGE, smooth((r - 0.18) / 0.34))) };
  });

  // 8 radiale Lichtstrahlen entlang der 8 Oktant-Diagonalen zwischen Stern (r=0.34) und innerem Ring (r=0.68)
  const rayDirs = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const s = 1 / Math.sqrt(3);
    rayDirs.push([sx * s, sy * s, sz * s]);
  }
  const perRay = share(nRays, rayDirs.map(() => 1));
  const rays = [];
  rayDirs.forEach((d, q) => {
    const m = perRay[q];
    for (let i = 0; i < m; i++) {
      const u = m === 1 ? 0.5 : i / (m - 1);
      const r = lerp(0.32, 0.66, u);
      rays.push({ p: [d[0] * r, d[1] * r, d[2] * r], u, ray: q, col: clampRGB(mix(STAR_CORE, RAY_COL, u)) });
    }
  });

  return { ring1, ring2, ring3, star, rays, k };
}

function starDome3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const i2 = m.ring1.length;
  const i3 = i2 + m.ring2.length;
  const iS = i3 + m.ring3.length;
  const iR = iS + m.star.length;
  const all = [...m.ring1, ...m.ring2, ...m.ring3, ...m.star, ...m.rays];

  const poseLit = (j, t, o) => {
    const p = all[j].p;
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    if (j < i2) {
      // Äußerer Meridianring: stetige Drehung um seine Achse, geneigt in der Sphäre
      roll(o, 0.16 * t);
      pitch(o, 0.34);
      yaw(o, 0.24 + 0.18 * t);
    } else if (j < i3) {
      // Ekliptik-Ring: gegenläufige Kardanbewegung in eigenem Radius
      roll(o, -0.22 * t);
      pitch(o, 1.06);
      roll(o, 0.52);
      yaw(o, -0.16 * t);
    } else if (j < iS) {
      // Innerer Äquatorring
      roll(o, 0.24 * t);
      pitch(o, -0.94);
      roll(o, -0.46);
      yaw(o, 0.2 * t);
    } else {
      // Zentraler 3D-Polystern und Strahlen kreisen langsam zusammen
      yaw(o, 0.22 * t);
    }
    pitch(o, VIEW_PITCH);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < i2) return 0.92 + 0.26 * Math.sin(t * 1.3 + m.ring1[j].a * 2);
    if (j < i3) return 0.9 + 0.24 * Math.sin(-t * 1.5 + m.ring2[j - i2].a * 2);
    if (j < iS) return 0.9 + 0.24 * Math.sin(t * 1.7 + m.ring3[j - i3].a * 2);
    if (j < iR) return breathe(t, 2.8) * 1.15;
    const r = m.rays[j - iR];
    return chase(r.u, t, 0.48, 0.65, 0.62, 1.58);
  };

  const litAt = (t) => all.map((it, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...it.col];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 3.5, 7, 10.5, 14].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('ring1', pts.slice(0, i2), { rigid: true }),
    part('ring2', pts.slice(i2, i3), { rigid: true }),
    part('ring3', pts.slice(i3, iS), { rigid: true }),
    part('stern', pts.slice(iS, iR), { rigid: true }),
    part('strahlen', pts.slice(iR, k), { rigid: true }),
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

function starDomeStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const i2 = m.ring1.length;
  const i3 = i2 + m.ring2.length;
  const iS = i3 + m.ring3.length;
  const iR = iS + m.star.length;
  const all = [...m.ring1, ...m.ring2, ...m.ring3, ...m.star, ...m.rays];

  // Alle drei Ringe starten flach in der Bildebene und entfalten sich streng monoton in ihre 3D-Lagen
  const poseLit = (j, t, o) => {
    const p = all[j].p;
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    const u1 = ease((t - 0.8) / 4.4);
    const u2 = ease((t - 1.6) / 4.6);
    const u3 = ease((t - 2.4) / 4.6);
    const sweep = 0.42 * ease((t - 6.2) / 9.0); // ruhiger, streng monotoner Schwenk der gesamten Kuppel
    if (j < i2) {
      pitch(o, 0.38 * u1);
      yaw(o, 0.3 * u1 + sweep);
    } else if (j < i3) {
      pitch(o, 1.08 * u2);
      roll(o, 0.54 * u2);
      yaw(o, sweep);
    } else if (j < iS) {
      pitch(o, -0.96 * u3);
      roll(o, -0.46 * u3);
      yaw(o, sweep);
    } else {
      yaw(o, 0.24 * t);
    }
    pitch(o, VIEW_PITCH);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < i2) return 0.72 + 0.34 * smooth((t - 0.6) / 2.0) + 0.18 * Math.sin(t * 1.4 + m.ring1[j].a * 2);
    if (j < i3) return 0.65 + 0.38 * smooth((t - 1.5) / 2.0) + 0.18 * Math.sin(-t * 1.5 + m.ring2[j - i2].a * 2);
    if (j < iS) return 0.6 + 0.42 * smooth((t - 2.3) / 2.0) + 0.18 * Math.sin(t * 1.6 + m.ring3[j - i3].a * 2);
    if (j < iR) {
      const bloom = smooth((t - 4.8) / 1.8);
      const flare = 0.45 * Math.exp(-(((t - 6.8) / 0.85) ** 2));
      return 0.55 + bloom * (0.72 * breathe(t, 2.6) + flare);
    }
    const r = m.rays[j - iR];
    const on = smooth((t - 5.6 - r.u * 0.8) / 1.2);
    return 0.24 + on * (chase(r.u, t - 5.5, 0.5, 0.68, 0.45, 1.38) * sparkle(j, t, 0.9, 1.15));
  };

  const litAt = (t) => all.map((it, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...it.col];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 3.5, 7, 11, 15.5].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('ring1', pts.slice(0, i2), { rigid: true }),
    part('ring2', pts.slice(i2, i3), { rigid: true }),
    part('ring3', pts.slice(i3, iS), { rigid: true }),
    part('stern', pts.slice(iS, iR), { rigid: true }),
    part('strahlen', pts.slice(iR, k), { rigid: true }),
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

export const builders = { starDome3d, starDomeStory };
