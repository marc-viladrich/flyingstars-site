import { t as message } from '../../i18n/ui.mjs';
// Winter & Silvester (eleventh version): firework made of light, the snowflake and the tree of lights.
// Firework after FlyingStars' own (round 2, Frühlingsnacht 2:10–2:25, S3fuZRsYIvc): stars of straight drone chains,
// one colour per star. Light overtakes the outward drift, gravity bends the cooling tips down.
// Tree after the spiral tree (FSR-018): a conical helix, light climbing it.
import { TAU, WARM, GOLD, PINK, VIOLET, CYAN, ORANGE, GREEN, DIAMOND, mix, paint, frac, smooth, hash, yaw, roll, pitch, sparkle, chase, trace, share, part, act } from "../show-motion.js";
import { bottle3d, cork } from "../show-shapes.js";

export const builders = {};

// ---------- firework ----------
/**
 * One firework star: straight chains of drones from a loose core, the drones spreading outward along each chain
 * (the Frühlingsnacht stars have ~8 rays of 4–7 drones). dirs: unit vectors for a star in every direction (3D);
 * otherwise `rays` rays in the picture plane. Every drone keeps { r, ray, dir, c, R } for light and gravity.
 */
function fireStar(k, { c = [0, 0, 0], R = 0.5, rays = 8, turn = 0, dirs = null, ...rest } = {}) {
  const D = dirs ?? Array.from({ length: rays }, (_, q) => { const a = turn + (q / rays) * TAU; return [Math.cos(a), Math.sin(a), 0]; });
  const per = share(k, D.map(() => 1)), out = [];
  // the first drone of a ray sits a third out: a loose core, no clump in the middle
  D.forEach((dir, q) => { for (let i = 0; i < per[q]; i++) out.push({ r: per[q] === 1 ? 1 : 0.3 + 0.7 * (i / (per[q] - 1)) ** 1.15, ray: q, dir, c, R, ...rest }); });
  return out;
}
const starPos = (d) => d.c.map((v, a) => v + d.dir[a] * d.r * d.R);
/** Directions spread over a sphere (golden angle): the rays of a star that bursts in every direction. */
const sphereDirs = (m) => Array.from({ length: m }, (_, i) => { const y = 1 - ((i + 0.5) / m) * 2, s = Math.sqrt(1 - y * y), a = i * 2.39996 + 0.4; return [Math.cos(a) * s, y, Math.sin(a) * s]; });

// A short wave of light overtakes the expanding rays. Drag slows the outward
// motion while the longer rays fall farther. The reset happens in the dark.
function bloom(d, age, o, { life = 3.2, rain = false, sphere = false } = {}) {
  const t = Math.max(0, age);
  const reach = 1 - Math.exp(-1.4 * t);
  const r = d.R * d.r * (0.56 + 0.51 * reach);
  const fall = rain ? smooth((t - 1.65) / 3.7) : 0;
  o[0] = d.c[0] + r * d.dir[0];
  o[1] = d.c[1] + r * d.dir[1] * (1 - 0.7 * fall)
    - r * (0.035 * t * t + 0.9 * fall * d.r);
  o[2] = d.c[2] + r * d.dir[2];
  if (sphere) yaw(o, 0.38 * t, d.c[0], d.c[2]);

  const wave = age - 0.22 * d.r;
  const on = smooth((wave + 0.12) / 0.17);
  const off = rain ? 0 : smooth((t - life + 1.35 - d.r * 0.4) / 0.95);
  const flash = Math.exp(-Math.max(0, wave) * 3);
  const glint = sparkle(d.ray * 13 + d.r, t, 0.83, 1.19);
  o[3] = on * (1 - off) * (glint + 0.6 * flash + (rain ? fall * chase(d.r, t, 0.4, 0.65, 0, 0.5) : 0));
  const gold = rain ? smooth((t - 2) / 1.25) : 0;
  for (let k = 0; k < 3; k++) {
    const cool = d.col[k] + (WARM[k] - d.col[k]) * flash * 0.5;
    const ember = GOLD[k] + (ORANGE[k] - GOLD[k]) * d.r * 0.65;
    o[4 + k] = cool + (ember - cool) * gold;
  }
}

function repeatingStars(drones, caption, period) {
  const life = period - 0.95;
  function pose(d, t, o) {
    const age = period * frac((t - d.delay + 0.1) / period) - 0.1;
    bloom(d, age, o, { life });
    // Bring every ray home before its next wave, including the unlit drones.
    if (age > life) {
      const u = smooth((age - life) / (period - 0.1 - life));
      for (let k = 0; k < 3; k++) o[k] += (d.c[k] + d.R * d.r * 0.56 * d.dir[k] - o[k]) * u;
    }
  }
  const pts = drones.map(d => {
    const o = [];
    pose(d, 0, o);
    return [...o.slice(0, 3), ...d.col];
  });
  const fitPts = drones.map(starPos);
  const tip = [];
  for (const d of drones) if (d.r === 1) {
    bloom(d, life - 0.25, tip, { life });
    fitPts.push(tip.slice(0, 3));
  }
  return { beats: [{ pts, caption, fitPts, hold: period, stillAt: 1.85,
    clock: 'authored', run: false, shimmer: false,
    live: (b, j, t, o) => pose(drones[j], Math.max(0, t), o),
  }] };
}

builders.fireworkSpark = (n, caption) => {
  const specs = [[[-0.62, 0.2, 0], 0.62, GOLD, 0, 0.2], [[0.6, 0.38, 0], 0.55, CYAN, 1.4, 0], [[0.02, -0.5, 0], 0.5, PINK, 2.8, 0.35]];
  const counts = share(n, specs.map((q) => q[1])), drones = specs.flatMap(([c, R, col, delay, turn], q) => fireStar(counts[q], { c, R, rays: 8, turn, col, delay }));
  return repeatingStars(drones, caption, 4.2);
};

builders.fireworkHorizon = (n, caption) => {
  const P = 5.2, specs = [
    [[-0.5, 0.22, 0], 0.66, GOLD, 9, 0], [[0.12, -0.5, 0.1], 0.46, PINK, 8, 0.6], [[0.66, 0.42, -0.1], 0.52, CYAN, 8, 1.3],
    [[1.05, -0.42, 0], 0.32, ORANGE, 7, 2.1], [[-1.0, -0.5, 0], 0.32, VIOLET, 7, 2.7], [[0.02, 0.95, -0.2], 0.3, GOLD, 7, 3.4],
  ];
  const counts = share(n, specs.map((q) => q[1])), drones = specs.flatMap(([c, R, col, rays, delay], q) => fireStar(counts[q], { c, R, rays, turn: q * 0.4, col, delay }));
  return repeatingStars(drones, caption, P);
};

builders.fireworkStory = (n, caption, { build, whole = false } = {}) => {
  const TR = 36, BG = 112, WV = n - TR - BG;
  const BIG = { c: [0, 0.3, 0], R: 0.78 };
  const column = Array.from({ length: TR }, (_, i) => ({ u: (i + 0.5) / TR, p: [0.012 * Math.sin(i * 1.7), -1.2 + (1.42 * (i + 0.5)) / TR, 0] }));
  const tStar = fireStar(TR, { c: [-0.42, -0.86, -0.6], R: 0.26, rays: 9, col: GOLD, delay: 2.0 });
  const big = fireStar(BG, { ...BIG, dirs: sphereDirs(14), col: GOLD });
  // front row near the audience and larger, back row further away and smaller: depth from size and distance
  const WAVES = [
    [[-0.92, -0.18, 0.5], 0.46, PINK, 0.3], [[0.92, 0.02, 0.5], 0.46, CYAN, 0.9], [[0.36, -0.8, 0.5], 0.38, ORANGE, 1.5],
    [[-0.58, 0.98, -0.6], 0.28, VIOLET, 1.2], [[0.58, 1.02, -0.6], 0.28, GOLD, 1.8], [[-1.38, 0.55, -0.6], 0.24, CYAN, 2.4], [[1.38, 0.6, -0.6], 0.24, PINK, 3.0],
  ];
  const wc = share(WV, WAVES.map((q) => q[1]));
  const waves = WAVES.flatMap(([c, R, col, delay], q) => fireStar(wc[q], { c, R, rays: 8, turn: q * 0.5, col, delay }));
  const stars = [...tStar, ...big, ...waves];
  const cuts = [0, 1.15, 2.8, 6.7, 9.15, 11.6];
  const captions = [
    message('winter.aTrailOfLightRises'),
    message('winter.andBloomsAsAStarInEveryDirection'),
    message('winter.starsBloomInWavesLargeInFrontSmallBehind'),
    message('winter.finaleAllStarsAtOnce'),
    message('winter.andGoldenRainFalls'),
  ];
  // Single timeline for every chapter. The configurator also plays the final
  // two chapters on their own, without the previous wave in the background.
  function sky(j, t, o) {
    const d = stars[j];
    if (j < TR && t < cuts[1] + 1.3) {
      const { p, u } = column[j];
      const tail = 0.13 + 0.87 * t / cuts[1] - u;
      const travel = smooth((t - cuts[1] - 0.5) / 0.8);
      for (let k = 0; k < 3; k++) {
        o[k] = p[k] + (d.c[k] + d.R * d.r * 0.56 * d.dir[k] - p[k]) * travel;
        o[4 + k] = ORANGE[k] + (GOLD[k] - ORANGE[k]) * u;
      }
      o[3] = smooth((tail + 0.045) / 0.055) * (1.65 * Math.exp(-Math.max(0, tail) * 5)
        + 0.24 * sparkle(j, t)) * (1 - smooth((t - cuts[1]) / 0.5));
      return;
    }
    const sphere = j >= TR && j < TR + BG;
    const age = sphere ? t - cuts[1] + 0.08 : t - cuts[2] - d.delay;
    bloom(d, age, o, { life: sphere ? 3.2 : 2.55, sphere });
  }
  function finale(j, t, o) {
    const d = stars[j], sphere = j >= TR && j < TR + BG;
    const delay = sphere ? -0.07 : 0.04 + 0.23 * hash(d.c[0] * 9);
    bloom(d, t - delay, o, { rain: true, sphere });
  }
  const prev = [];
  function pose(j, t, final, o) {
    if (!final) return sky(j, t, o);
    const age = t - cuts[3];
    finale(j, age, o);
    if (whole && age < 0.9) {
      sky(j, t, prev);
      const u = smooth(age / 0.9);
      for (let k = 0; k < 7; k++) o[k] = prev[k] + (o[k] - prev[k]) * u;
    }
  }
  const fitPts = [...column.map(q => q.p), ...stars.map(starPos)];
  // Only the finale needs space for the descending trails.
  if (whole || build === 'fireworkFinale') {
    const tip = [];
    for (let j = 0; j < n; j++) if (stars[j].r === 1) {
      finale(j, cuts[5] - cuts[3], tip);
      fitPts.push(tip.slice(0, 3));
    }
  }
  return { beats: captions.map((label, i) => {
    const begin = cuts[i], end = cuts[i + 1], final = i >= 3;
    const pts = stars.map((d, j) => {
      const o = [];
      pose(j, begin, final, o);
      return [...o.slice(0, 3), ...o.slice(4)];
    });
    return act([part('trail', pts.slice(0, TR)), part('big', pts.slice(TR, TR + BG)), part('waves', pts.slice(TR + BG))], {
      caption: label, fitPts, hold: end - begin, stillAt: (end - begin) * 0.61,
      clock: 'authored', seamless: i > 0 && (i !== 3 || whole), shimmer: false, run: false,
      live: (b, j, t, o) => {
        pose(j, Math.min(end, begin + Math.max(0, t)), final, o);
        // Keep sparks on incoming flights. A dark target would otherwise
        // extinguish the outgoing formation well before the first ignition.
        if (t < 0 && (i === 0 || i === 3)) {
          o[3] = Math.max(o[3], smooth(-t / 0.55) * sparkle(j, t, 0.22, 0.68));
        }
      },
    });
  }) };
};

// ---------- snowflake and tree of lights ----------
/** A snowflake as a line drawing: six arms meeting in the middle, two pairs of branches leaning outward on each arm. */
function flake(n, R = 1) {
  const segs = [], hub = 0.06;
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 2 + (k * TAU) / 6, at = (r, ang = a) => [Math.cos(ang) * r * R, Math.sin(ang) * r * R];
    segs.push({ from: at(hub), to: at(1), tip: true, arm: k });
    for (const [r, len] of [[0.48, 0.3], [0.74, 0.19]]) for (const side of [-1, 1]) {
      const base = at(r), e = a + side * (TAU / 6);
      segs.push({ from: base, to: [base[0] + Math.cos(e) * len * R, base[1] + Math.sin(e) * len * R], tip: true, arm: k });
    }
  }
  // drones per line by its length; the far end of every line gets a drone, so tips are sharp
  const counts = share(n, segs.map((s) => Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]))), pts = [], meta = [];
  segs.forEach((s, q) => { for (let i = 0; i < counts[q]; i++) { const u = (i + 1) / counts[q]; pts.push([s.from[0] + (s.to[0] - s.from[0]) * u, s.from[1] + (s.to[1] - s.from[1]) * u, 0]); meta.push({ tip: s.tip && i === counts[q] - 1, arm: s.arm }); } });
  return { pts, meta };
}

/** A conical helix (the spiral tree): radius shrinking towards the top, drones evenly spread along its length. */
function helix(k, { y0 = -1, H = 1.8, R0 = 0.8, R1 = 0.05, turns = 5.5 } = {}) {
  const M = 3000, line = Array.from({ length: M + 1 }, (_, i) => { const u = i / M, r = R0 + (R1 - R0) * u, a = turns * TAU * u; return [Math.sin(a) * r, y0 + H * u, Math.cos(a) * r]; });
  const len = [0]; for (let i = 1; i <= M; i++) len.push(len[i - 1] + Math.hypot(...[0, 1, 2].map((q) => line[i][q] - line[i - 1][q])));
  const out = []; let at = 0;
  for (let i = 0; i < k; i++) { const want = ((i + 0.5) / k) * len[M]; while (len[at + 1] < want) at++; out.push(line[at]); }
  return out;
}
/** The star on the top: a five-pointed outline, in ODYSSEY with an inner second outline (double contour). */
function topStar(k, cy, s, inner = 0) {
  const outline = (sc) => { const pts = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, r = i % 2 ? 0.45 : 1; return [Math.sin(a) * r * sc, cy + Math.cos(a) * r * sc]; }); return pts; };
  const rings = inner ? [outline(s), outline(s * 0.55)] : [outline(s)], counts = share(k, inner ? [1, 0.55] : [1]), out = [];
  rings.forEach((ring, q) => { for (let i = 0; i < counts[q]; i++) { const u = (i / counts[q]) * 10, a = ring[Math.floor(u)], b = ring[(Math.floor(u) + 1) % 10], f = u - Math.floor(u); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0]); } });
  return out;
}
const TREE = { y0: -1, H: 1.8 }, STAR_Y = TREE.y0 + TREE.H + 0.2;
/** Garland colours: green line, every third drone a gold bulb. */
const garland = (p, j) => (j % 3 === 1 ? GOLD : GREEN);
/** The tree turns about its own axis; the angular speed comes up gently from rest (no jolt when the act begins). */
const spin = (t, w = 0.35, ramp = 1.5) => { const tt = Math.max(0, t); return w * (tt < ramp ? (tt * tt) / (2 * ramp) : tt - ramp / 2); };

builders.snow2d = (n, caption) => {
  const { pts, meta } = flake(n);
  return { beats: [{ pts: paint(pts, (p, j) => (meta[j].tip ? CYAN : DIAMOND)), caption, live: (b, j, t, o) => {
    roll(o, t * 0.14);
    // light sparkles at the tips, travelling from arm to arm
    const m = meta[j];
    o[3] = m.tip ? 0.95 + 0.7 * Math.exp(-(((frac(t / 3 - m.arm / 6) - 0.5) / 0.09) ** 2)) * (0.7 + 0.3 * hash(j)) : 0.92 + 0.08 * Math.sin(t * 1.4 + j);
  } }] };
};

builders.tree3d = (n, caption) => {
  const S = Math.round(n * 0.16), L = n - S, coil = helix(L, TREE);
  return { beats: [{ pts: [...paint(coil, garland), ...paint(topStar(S, STAR_Y, 0.2), GOLD)], caption, live: (b, j, t, o) => {
    if (j < L) { yaw(o, spin(t, 0.4)); o[3] = chase(j / L, t, 0.1, 0.25, 0.72, 1.5) * (j % 3 === 1 ? 1.1 : 1); }
    else o[3] = 1 + 0.45 * Math.exp(-(((frac(t / 2.6) - 0.5) / 0.1) ** 2)) + 0.15 * sparkle(j, t, -1, 1);
  } }] };
};

builders.treeStory = (n, caption) => {
  // Eine Schneeflocke dreht sich → in der lebendigen Wolke wird daraus der Baum, Licht zeichnet die Spirale von unten
  // nach oben → auf der Spitze geht ein Stern auf → der Baum dreht sich, die Lichterkette wechselt die Farbe. Parts:
  // lights (the helix), star. Dreizehnte Fassung: der Schneefall und die stehende Flockenwolke sind entfallen, beides
  // las sich als ruhende Funkelwolke (Marc, 30.10.2026); die Flocke ist ein Motiv, der Übergang die lebendige Wolke.
  const S = 50, L = n - S, coil = helix(L, TREE), crown = topStar(S, STAR_Y, 0.24, 1);
  const flakeBeat = builders.snow2d(n).beats[0], flakeLive = flakeBeat.live;
  const bulbs = [GOLD, PINK, CYAN];
  return { beats: [
    act([part("lights", flakeBeat.pts.slice(0, L)), part("star", flakeBeat.pts.slice(L))], { caption: message('winter.aSnowflake'), hold: 3, frame: "snow", live: flakeLive }),
    act([part("lights", paint(coil, garland)), part("star", paint(crown, GOLD))], { caption: message('winter.itBecomesATreeLightDrawsItFromTheBottom'), hold: 3.4, cloud: true, live: (b, j, t, o) => {
      o[3] = j < L ? trace(j / L, t, 3.0) : 0.15;
    } }),
    act([part("lights", paint(coil, garland)), part("star", paint(crown, GOLD))], { caption: message('winter.aStarAppearsAtTheTop'), hold: 2.6, live: (b, j, t, o) => {
      if (j < L) o[3] = 0.95 + 0.1 * Math.sin(t * 2 + j * 0.3);
      else { const k = j - L, u = k < 31 ? k / 31 : (k - 31) / 19; o[3] = trace(u, t, 0.9, { dim: 0.15, lit: 1.25 }) + 0.15 * sparkle(j, t, -1, 1) * smooth(t - 1); }
    } }),
    act([part("lights", paint(coil, (p, j) => (j % 2 ? GREEN : bulbs[(j >> 1) % 3]))), part("star", paint(crown, GOLD))], { caption: message('winter.theTreeTurnsTheLightsChangeColour'), live: (b, j, t, o) => {
      if (j < L) {
        yaw(o, spin(t, 0.35));
        // the bulbs light in turn, colour after colour, while the green line glows calmly
        o[3] = j % 2 ? 0.7 : 0.3 + 1.2 * Math.max(0, Math.cos(TAU * (t / 2.7 - ((j >> 1) % 3) / 3))) ** 2;
      } else o[3] = 1.05 + 0.4 * Math.exp(-(((frac(t / 2.6) - 0.5) / 0.1) ** 2)) + 0.12 * sparkle(j, t, -1, 1);
    } }),
  ] };
};


// ---------- Sektflasche (sechzehnte Fassung, Freischalt-Leiter: HORIZON ab 250) ----------
/**
 * Die Sektflasche als Körper, bevor der Korken knallt (der Knall bleibt der ODYSSEY-Fassung „champagneStory“): sechs
 * Profillinien und zwei Ringe wie in der Geschichte, der Korken sitzt noch, im Glas steigen Perlen als Licht auf. Die
 * Flasche dreht sich langsam um die eigene Achse und ist leicht zum Publikum gekippt. Die Perlen bewegen sich nicht, es
 * wandert nur ihr Licht nach oben (wie bei den Sektgläsern).
 */
builders.champagne3d = (n, caption) => {
  const [nb, nc, np] = share(n, [5.4, 0.45, 1.5]), K = 1.25, top = 0.56 * K;
  const bottle = paint(bottle3d(nb).map(([x, y, z]) => [x * K, y * K, z * K]), (p) => (p[1] > 0.3 * K ? GOLD : mix(WARM, [140, 230, 170], 0.5)));
  const stopper = paint(cork(nc).map(([x, y, z]) => [x * 1.8 * K, top + (y + 0.06) * 1.8 * K, z * 1.8 * K]), WARM);
  // Perlen in vier senkrechten Säulen im Bauch der Flasche, je Säule versetzt, damit das Licht nicht im Gleichtakt steigt
  const pearls = paint(Array.from({ length: np }, (_, i) => { const c = i % 4, k = Math.floor(i / 4), per = Math.ceil((np - c) / 4), a = c * 1.7 + 0.4, r = 0.07 * K; return [Math.cos(a) * r, (-0.5 + (0.62 * (k + 0.5)) / per) * K, Math.sin(a) * r]; }), mix(GOLD, WARM, 0.4));
  const pts = [...bottle, ...stopper, ...pearls], from = nb + nc;
  return { beats: [{ pts, caption, live: (b, j, t, o) => {
    if (j >= from) { const c = (j - from) % 4; o[3] = chase(b[1] / K + c * 0.21, t, 0.28, 0.34, 0.6, 1.4); }
    else if (j >= nb) o[3] = 1.1;
    yaw(o, t * 0.3); pitch(o, 0.18);
  } }] };
};
