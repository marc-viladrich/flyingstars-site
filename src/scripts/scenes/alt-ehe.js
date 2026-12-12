import { t as message } from "../../i18n/ui.mjs";
import { TAU, DIAMOND, WARM, GOLD, PINK, VIOLET, mix, paint, place, yaw, roll, pitch, sway, breathe, glint, sparkle, chase, smooth, part, act, wander, lightRank } from "../show-motion.js";
import { evenSubset, sampleOutline, heartOutline } from "../show-geometry.js";
import { flute2d, flute3d, bubbles, sample3d } from "../show-shapes.js";
import { solitaire } from "../show-shapes.js";
import { share, arrowPaths, inside } from "../show-shapes.js";

/** FlyingStars' 3D heart (honeycomb half-shell for 290 drones), unit size, thinned evenly to n. Above 290 drones
 * (Drohnenregler, zwölfte Fassung) the extra drones form a smaller heart inside it, so the count is always exactly n. */
async function heart3d(n) {
  const [{ heartPicture }, data] = await Promise.all([import("../heart-formation.js"), import("../heart-data.js").then((module) => module.loadHeartData())]);
  const pic = heartPicture(data, 290);
  const pts = pic.hearts.filter((h) => h.slot === 0).flatMap((h) => h.pts), mx = Math.max(...pts.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]))));
  const shell = pts.map(([x, y, z]) => [x / mx, y / mx - 0.1, z / mx]);
  if (n <= shell.length) return evenSubset(shell, n);
  return [...shell, ...place(await heart3d(n - shell.length), 0.68, 0, -0.03)];
}
const heartColour = (p) => mix(PINK, VIOLET, (p[2] + 0.3) / 0.6);
const heartLine = (n) => heartOutline(n).map(([x, y]) => [x / 16, y / 16 + 0.05, 0]);
/** The two glasses touch rims now and then: each tips a little towards the other, around its foot. */
const clink = (o, t, side) => roll(o, side * 0.07 * Math.sin((Math.PI * t) / 3) ** 8, side * 0.47, -0.78);

function rings3dScene(n, caption) {
  // a solitaire as a body: torus band and a brilliant-cut stone; it turns about the vertical axis, so the band
  // foreshortens to a line and opens again, and tips a little towards the audience
  const [ringBand, stone] = solitaire(n, 0.8), k = ringBand.length;
  const pts = [...paint(ringBand, (p) => mix(GOLD, WARM, (p[1] + 0.8) / 3.2)), ...paint(stone, DIAMOND)];
  return { beats: [{ pts, caption, live: (b, j, t, o) => {
    if (j >= k) o[3] = sparkle(j, t, 0.95, 1.55); else o[3] = glint(Math.atan2(b[1], b[0]), t, 5, 0.45, -Math.PI, Math.PI);
    yaw(o, t * 0.32); pitch(o, 0.35 + 0.12 * Math.sin(t * 0.4));
  } }] };
}

function heart2dScene(n, caption) { const pts = paint(heartLine(n), PINK), rank = lightRank(pts); return { beats: [{ pts, caption, live: (b, j, t, o) => { o[3] = wander(rank[j], t, 4.4, 0.4, 0.08); roll(o, 0.03 * Math.sin((t * TAU) / 7), 0, -0.2); } }] };
}

async function heartsStoryScene(n, caption) {
  // Vierzehnte Fassung (Marc: ODYSSEY-Herzen sahen nicht hochwertiger aus als in den kleineren Paketen; Vorbild
  // Kolibri: SPARK 2D, HORIZON 3D, ODYSSEY 3D mit Geschichte): Die Geschichte spielt durchgehend mit FlyingStars'
  // 3D-Herz. Amors Pfeil fliegt hinein und bleibt stecken, wie bei FlyingStars (der Pfeil steht im Herz); vorher flog
  // er hindurch und hinaus, und seine Drohnen kamen als Funkenring zurück (eine Gegenbewegung).
  const [h, a] = share(n, [5, 1]);
  const arrow = (hx, hy) => part("arrow", paint(sampleOutline(arrowPaths(hx, hy, hx + 1.13, hy + 0.65), a).map(([x, y]) => [x, y, 0.32]), GOLD), { rigid: true });
  const full = await heart3d(h), half = await heart3d(Math.ceil(h / 2)), yOf = (p) => (p[1] + 1.1) / 2.2;
  const couple = [...place(half.slice(0, Math.floor(h / 2)), 0.62, -0.58, 0, 0), ...place(half.slice(0, Math.ceil(h / 2)), 0.62, 0.58, 0, 0)];
  const orbitRing = Array.from({ length: a }, (_, i) => { const q = (i / a) * TAU; return [Math.cos(q) * 1.45, -0.05 + Math.sin(q) * 0.3, Math.sin(q) * 0.9]; }), orbitU = orbitRing.map((_, i) => i / a);
  const heartLight = (b, t) => breathe(t, 2.8) * wander(yOf(b), t, 5, 0.25, 0.12);
  return { beats: [
    act([part("heart", paint(full, heartColour)), arrow(0.95, 0.6)], { caption: message('showScenes.a3dHeartCupidTakesAim'), hold: 1.6, frame: "aim", live: (b, j, t, o) => { if (j < h) { o[3] = heartLight(b, t); sway(o, t, 0.2); } } }),
    act([part("heart", paint(full, heartColour)), arrow(-0.4, -0.22)], { caption: message('showScenes.theArrowStrikesAndStaysInTheHeart'), hold: 1.6, frame: "aim", live: (b, j, t, o) => { if (j < h) { o[3] = heartLight(b, t); sway(o, t, 0.2); } else o[3] = 1 + 0.5 * Math.exp(-t / 0.6); } }),
    act([part("heart", paint(couple, heartColour)), part("arrow", paint(orbitRing, GOLD))], { caption: message('showScenes.andBecomesTwoHeartsOrbitingEachOther'), frame: "aim", live: (b, j, t, o) => { if (j < h) o[3] = heartLight(b, t); else o[3] = wander(orbitU[j - h], t, 4, 0.5, 0.06); yaw(o, t * 0.3); } }),
  ] };
}

function flutes2dScene(n, caption) {
  // vierzehnte Fassung: dazu ein feiner Schein, der über die Gläser wandert (wie beim Schmetterling)
  const per = Math.floor(n / 2), glass = (k, side) => place(flute2d(k), 1, side * 0.3, 0, 0, side * 0.22), pts = paint([...glass(per, -1), ...glass(n - per, 1)], WARM), rank = lightRank(pts);
  return { beats: [{ pts, caption, live: (b, j, t, o) => { clink(o, t, j < per ? -1 : 1); o[3] = wander(rank[j], t, 4.8, 0.4, 0.08); } }] };
}

// ------------------------------------------------ Sektgläser 3D & Story mit Fluid-Mechanik ----------
const FLUTE_LIT_MAX = 450;
// Tulpen-Sektglas im eigenen Rahmen (Fuß bei y = 0, Stiel 0.05..0.54, Kelch 0.54..1.36)
const FLUTE_PROF = [[0.21, 0], [0.04, 0.05], [0.025, 0.12], [0.025, 0.54], [0.11, 0.62], [0.18, 0.78], [0.215, 0.98], [0.208, 1.18], [0.175, 1.36]];
const FLUTE_FILL = 1.02;
const FLUTE_BODY = 0.8;
const FLUTE_CLINK_TIME = 1.6;
const FLUTE_TOUCH = [0, 0.54];
const GLASS_COL = mix(WARM, DIAMOND, 0.22);
const WINE_EDGE = mix(GOLD, WARM, 0.24);
const FIZZ_COL = mix(GOLD, WARM, 0.52);
const SPLASH_COL = mix(GOLD, WARM, 0.42);
const smooth5 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function fluteR(y) {
  if (y <= FLUTE_PROF[0][1]) return FLUTE_PROF[0][0];
  for (let i = 1; i < FLUTE_PROF.length; i++) {
    const [r0, y0] = FLUTE_PROF[i - 1], [r1, y1] = FLUTE_PROF[i];
    if (y <= y1) return r0 + (r1 - r0) * ((y - y0) / (y1 - y0 || 1));
  }
  return FLUTE_PROF[FLUTE_PROF.length - 1][0];
}

function fluteTransform(p, pivot, theta) {
  const ct = Math.cos(theta), st = Math.sin(theta);
  return [pivot[0] + p[0] * ct - p[1] * st, pivot[1] + p[0] * st + p[1] * ct, p[2] || 0];
}

/** 3D-Sektglas (Meridiane, Fuß, Rand, in voller Auflösung Kelchring) an pivot mit Winkel theta. */
function fluteGlassPts(k, pivot, theta, rich) {
  const M = rich ? 6 : 4;
  const lines = [];
  for (let m = 0; m < M; m++) {
    const a = (m / M) * TAU;
    lines.push({ pts: FLUTE_PROF.map(([r, y]) => fluteTransform([Math.cos(a) * r, y, Math.sin(a) * r], pivot, theta)), closed: false });
  }
  const ringYs = rich ? [0, 0.98, 1.36] : [0, 1.36];
  for (const y of ringYs) {
    const r = fluteR(y);
    lines.push({ pts: Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * TAU; return fluteTransform([Math.cos(a) * r, y, Math.sin(a) * r], pivot, theta); }), closed: true });
  }
  return paint(sample3d(lines, k), GLASS_COL);
}

/** Glatte analytische Kelchwand im Flüssigkeitsbereich (C∞ ohne Knicke, streng innerhalb von FLUTE_PROF). */
const fluteBowlR = (y) => Math.max(0.08, 0.214 - 0.56 * (y - 1.03) ** 2);

/** Ein Punkt der Sektflüssigkeit im Weltkoordinatensystem, streng innerhalb der Kelchwand. */
function fluteLiquidPoint(meta, pivot, theta, phi, rippleY = 0) {
  const alpha = clamp((phi - theta) * (meta.isBody ? 0.45 : 1), -0.72, 0.72);
  const ca = Math.cos(meta.a), sa = Math.sin(meta.a);
  const r0 = fluteBowlR(meta.fillY) * 0.89 * meta.rho;
  const y = meta.fillY + ca * r0 * Math.sin(alpha) + rippleY;
  const r = fluteBowlR(y) * 0.89 * meta.rho;
  return fluteTransform([ca * r, y, sa * r], pivot, theta);
}

/** Goldene Sektflüssigkeit im Kelch: waagrechter 3D-Meniskus (+ innerer Wellenring bei vielen Drohnen) & Kelchvolumen. */
function fluteLiquidPart(k, pivot, theta0, rich) {
  const hasInner = rich && k >= 30;
  const weights = hasInner ? [1.7, 0.9, 1.0] : [1.8, 1.0];
  const counts = share(k, weights);
  const rings = hasInner
    ? [[counts[0], 1.0, FLUTE_FILL, false, WINE_EDGE], [counts[1], 0.56, FLUTE_FILL, false, GOLD], [counts[2], 0.92, FLUTE_BODY, true, GOLD]]
    : [[counts[0], 1.0, FLUTE_FILL, false, WINE_EDGE], [counts[1], 0.92, FLUTE_BODY, true, GOLD]];
  const pts = [], meta = [];
  for (const [m, rho, fillY, isBody, col] of rings) {
    for (let i = 0; i < m; i++) {
      const item = { a: (i / Math.max(1, m)) * TAU, rho, fillY, isBody };
      const w = fluteLiquidPoint(item, pivot, theta0, 0, 0);
      pts.push([w[0], w[1], w[2], ...col]);
      meta.push(item);
    }
  }
  return { pts, meta };
}

/** Aufsteigende Perlenketten im Kelch. */
function fluteBubblePts(k, pivot, theta0, rich) {
  const cols = rich ? [[-0.065, 0.035], [0.005, -0.045], [0.068, 0.025]] : [[-0.045, 0.02], [0.045, -0.02]];
  const lines = cols.map(([x, z]) => ({
    pts: [fluteTransform([x * 0.85, 0.66, z * 0.85], pivot, theta0), fluteTransform([x * 1.15, 0.99, z * 1.15], pivot, theta0)],
    closed: false,
  }));
  return paint(sample3d(lines, k), FIZZ_COL);
}

/** Spritzbögen über dem Berührpunkt der Gläser (steigen beim Anstoßen weich nach oben/außen auf). */
function fluteSplashPart(k, rich) {
  const specs = rich
    ? [[-0.24, 0.26, 0.08], [-0.1, 0.34, -0.06], [0.1, 0.34, 0.06], [0.24, 0.26, -0.08]]
    : [[-0.19, 0.26, 0.05], [0.19, 0.26, -0.05]];
  const lines = specs.map(([dx, dy, dz]) => ({
    pts: Array.from({ length: 6 }, (_, i) => {
      const u = i / 5;
      return [FLUTE_TOUCH[0] + dx * (0.28 + 0.72 * u), FLUTE_TOUCH[1] + 0.08 + dy * u - 0.03 * u * u, dz * u];
    }),
    closed: false,
  }));
  const raw = sample3d(lines, k);
  const dirs = raw.map((p) => {
    const dx = p[0] - FLUTE_TOUCH[0], dy = Math.max(0.08, p[1] - FLUTE_TOUCH[1]), dz = p[2] || 0;
    const d = Math.hypot(dx, dy, dz) || 1;
    return [dx / d, dy / d, dz / d];
  });
  return { pts: paint(raw, SPLASH_COL), dirs };
}

/** Gedämpfte harmonische Schwappwelle nach dem Anstoßen (glatter Ansatz, ohne Finte). */
function fluteSlosh(side, t, onset) {
  const dt = Math.max(0, t - onset);
  if (dt <= 0) return 0;
  const env = smooth5(dt / 0.85) * (0.44 + 0.56 * Math.exp(-0.2 * dt));
  return side * 0.29 * env * Math.sin(2.15 * dt);
}

/** Reserve-Drohnen oberhalb von FLUTE_LIT_MAX: dunkel hinter der Szene geparkt. */
const fluteReserve = (count, form) => Array.from({ length: count }, (_, i) => {
  const p = form[(i * 7) % form.length];
  return [p[0], p[1], (p[2] || 0) - 0.55 - 0.04 * (i % 3), 50, 50, 50];
});

function flutes3dScene(n, caption) {
  const lit = Math.min(n, FLUTE_LIT_MAX), rich = lit >= 260;
  const [gl, ll, bl, gr, lr, br, sp] = share(lit, [3.0, 1.25, 0.55, 3.0, 1.25, 0.55, 0.7]);
  const pivL = [-0.48, -0.78], pivR = [0.48, -0.78];
  const baseL = -0.11, baseR = 0.11;

  const glassL = fluteGlassPts(gl, pivL, baseL, rich);
  const liqL = fluteLiquidPart(ll, pivL, baseL, rich);
  const bubL = fluteBubblePts(bl, pivL, baseL, rich);
  const glassR = fluteGlassPts(gr, pivR, baseR, rich);
  const liqR = fluteLiquidPart(lr, pivR, baseR, rich);
  const bubR = fluteBubblePts(br, pivR, baseR, rich);
  const splash = fluteSplashPart(sp, rich);

  const parts = [
    part("glassL", glassL, { rigid: true }),
    part("liquidL", liqL.pts, { rigid: true }),
    part("bubblesL", bubL, { rigid: true }),
    part("glassR", glassR, { rigid: true }),
    part("liquidR", liqR.pts, { rigid: true }),
    part("bubblesR", bubR, { rigid: true }),
    part("splash", splash.pts),
  ];
  if (n > lit) parts.push(part("reserve", fluteReserve(n - lit, [...glassL, ...glassR]), { offstage: true }));

  const off = [0, gl, gl + ll, gl + ll + bl, gl + ll + bl + gr, gl + ll + bl + gr + lr, gl + ll + bl + gr + lr + br, lit];
  return { beats: [act(parts, {
    caption,
    live: (b, j, t, o) => {
      if (j >= lit) { o[3] = 0; return; }
      const clinkU = smooth5(Math.max(0, t) / FLUTE_CLINK_TIME);
      const delta = 0.12 * clinkU; // 0.11 → 0.23 rad: exakte Randberührung bei [0, 0.54]
      const dtClink = Math.max(0, t - (FLUTE_CLINK_TIME - 0.4));

      if (j < off[1]) {
        roll(o, -delta, pivL[0], pivL[1]);
        const flash = Math.exp(-(((t - FLUTE_CLINK_TIME) / 0.36) ** 2));
        o[3] = 1 + 0.85 * flash * Math.exp(-(((o[0] - FLUTE_TOUCH[0]) ** 2 + (o[1] - FLUTE_TOUCH[1]) ** 2) / 0.055));
      } else if (j < off[2]) {
        const meta = liqL.meta[j - off[1]];
        const phi = fluteSlosh(-1, t, FLUTE_CLINK_TIME - 0.4);
        const rEnv = dtClink > 0 ? smooth5(dtClink / 0.8) * (0.42 + 0.58 * Math.exp(-0.22 * dtClink)) : 0;
        const rippleY = meta.isBody ? 0 : 0.018 * rEnv * Math.cos(2 * meta.a - 2.6 * dtClink);
        const w = fluteLiquidPoint(meta, pivL, baseL - delta, phi, rippleY);
        o[0] = w[0]; o[1] = w[1]; o[2] = w[2];
        o[3] = glint(w[0], t, 3.0, 0.42, -0.65, 0.65) + 0.24 * rEnv * (0.5 + 0.5 * Math.cos(2 * meta.a - 2.6 * dtClink));
      } else if (j < off[3]) {
        roll(o, -delta, pivL[0], pivL[1]);
        o[3] = chase(b[1], t, 0.32, 0.18, 0.6, 1.45);
      } else if (j < off[4]) {
        roll(o, delta, pivR[0], pivR[1]);
        const flash = Math.exp(-(((t - FLUTE_CLINK_TIME) / 0.36) ** 2));
        o[3] = 1 + 0.85 * flash * Math.exp(-(((o[0] - FLUTE_TOUCH[0]) ** 2 + (o[1] - FLUTE_TOUCH[1]) ** 2) / 0.055));
      } else if (j < off[5]) {
        const meta = liqR.meta[j - off[4]];
        const phi = fluteSlosh(1, t, FLUTE_CLINK_TIME - 0.4);
        const rEnv = dtClink > 0 ? smooth5(dtClink / 0.8) * (0.42 + 0.58 * Math.exp(-0.22 * dtClink)) : 0;
        const rippleY = meta.isBody ? 0 : 0.018 * rEnv * Math.cos(2 * meta.a - 2.6 * dtClink + 1.1);
        const w = fluteLiquidPoint(meta, pivR, baseR + delta, phi, rippleY);
        o[0] = w[0]; o[1] = w[1]; o[2] = w[2];
        o[3] = glint(w[0], t, 3.0, 0.42, -0.65, 0.65) + 0.24 * rEnv * (0.5 + 0.5 * Math.cos(2 * meta.a - 2.6 * dtClink + 1.1));
      } else if (j < off[6]) {
        roll(o, delta, pivR[0], pivR[1]);
        o[3] = chase(b[1], t, 0.32, 0.18, 0.6, 1.45);
      } else {
        const burst = smooth5(Math.max(0, t - (FLUTE_CLINK_TIME - 0.15)) / 1.45);
        const dir = splash.dirs[j - off[6]];
        o[0] = b[0] + dir[0] * 0.18 * burst;
        o[1] = b[1] + (0.05 + dir[1] * 0.18) * burst;
        o[2] = b[2] + dir[2] * 0.1 * burst;
        if (burst <= 0.001) {
          o[3] = 0;
        } else {
          const flash = Math.exp(-Math.max(0, t - FLUTE_CLINK_TIME) / 0.85);
          o[3] = smooth(burst * 3.5) * (0.95 + 0.65 * flash) * (0.88 + 0.18 * Math.sin(t * 4.5 + b[0] * 6));
        }
      }
      sway(o, t, 0.28, 12);
    },
  })] };
}

function flutesStoryScene(n, caption) {
  const lit = Math.min(n, FLUTE_LIT_MAX), rich = lit >= 260;
  const [gl, ll, gr, lr, mag] = share(lit, [2.7, 1.15, 2.7, 1.15, 2.3]);
  const pivApartL = [-0.72, -0.78], pivApartR = [0.72, -0.78];
  const pivClinkL = [-0.48, -0.78], pivClinkR = [0.48, -0.78];
  const angApart = 0.05, angClink = 0.23;

  // Akt 1: zwei aufrechte 3D-Sektgläser mit ruhigem goldenem Sekt und aufsteigenden Perlen
  const g1L = fluteGlassPts(gl, pivApartL, -angApart, rich), l1L = fluteLiquidPart(ll, pivApartL, -angApart, rich);
  const g1R = fluteGlassPts(gr, pivApartR, angApart, rich), l1R = fluteLiquidPart(lr, pivApartR, angApart, rich);
  const [mL, mR] = share(mag, [1, 1]);
  const fizz1 = [...fluteBubblePts(mL, pivApartL, -angApart, rich), ...fluteBubblePts(mR, pivApartR, angApart, rich)];

  // Akt 2: Anstoßen – Gläser neigen sich zusammen, Sekt schwappt mit Wellen, goldene Spritzer steigen auf
  const g2L = fluteGlassPts(gl, pivClinkL, -angClink, rich), l2L = fluteLiquidPart(ll, pivClinkL, -angClink, rich);
  const g2R = fluteGlassPts(gr, pivClinkR, angClink, rich), l2R = fluteLiquidPart(lr, pivClinkR, angClink, rich);
  const splash2 = fluteSplashPart(mag, rich);

  // Akt 3: aus den Spritzern & Perlen entsteht ein leuchtendes rosa-goldenes Herz über den angestoßenen Gläsern
  const [hOut, hIn] = share(mag, [2.4, 1]);
  const heartPts = [
    ...paint(place(heartLine(hOut), 0.48, 0, 1.06), PINK),
    ...paint(place(heartLine(hIn), 0.3, 0, 1.07), mix(GOLD, PINK, 0.4)),
  ];
  const heartRank = lightRank(heartPts);

  const res = n > lit ? fluteReserve(n - lit, [...g2L, ...g2R]) : null;
  const withRes = (list) => (res ? [...list, part("reserve", res, { offstage: true })] : list);
  const off = [0, gl, gl + ll, gl + ll + gr, gl + ll + gr + lr, lit];

  return { beats: [
    act(withRes([
      part("glassL", g1L, { rigid: true }),
      part("liquidL", l1L.pts, { rigid: true }),
      part("glassR", g1R, { rigid: true }),
      part("liquidR", l1R.pts, { rigid: true }),
      part("bubbles", fizz1),
    ]), {
      caption: message('showScenes.twoGlasses'),
      hold: 1.5,
      live: (b, j, t, o) => {
        if (j >= lit) { o[3] = 0; return; }
        if (j >= off[1] && j < off[2]) {
          const meta = l1L.meta[j - off[1]];
          const rippleY = meta.isBody ? 0 : 0.012 * Math.cos(2 * meta.a - 2.4 * t);
          const w = fluteLiquidPoint(meta, pivApartL, -angApart, 0.05 * Math.sin(t * 2.2), rippleY);
          o[0] = w[0]; o[1] = w[1]; o[2] = w[2];
          o[3] = glint(w[0], t, 3.2, 0.35, -0.95, 0.95);
        } else if (j >= off[3] && j < off[4]) {
          const meta = l1R.meta[j - off[3]];
          const rippleY = meta.isBody ? 0 : 0.012 * Math.cos(2 * meta.a - 2.4 * t + 1);
          const w = fluteLiquidPoint(meta, pivApartR, angApart, -0.05 * Math.sin(t * 2.2), rippleY);
          o[0] = w[0]; o[1] = w[1]; o[2] = w[2];
          o[3] = glint(w[0], t, 3.2, 0.35, -0.95, 0.95);
        } else if (j >= off[4]) {
          o[3] = chase(b[1], t, 0.35, 0.2, 0.65, 1.45);
        }
        sway(o, t, 0.16, 12);
      },
    }),
    act(withRes([
      part("glassL", g2L, { rigid: true }),
      part("liquidL", l2L.pts, { rigid: true }),
      part("glassR", g2R, { rigid: true }),
      part("liquidR", l2R.pts, { rigid: true }),
      part("bubbles", splash2.pts),
    ]), {
      caption: message('showScenes.theyClink'),
      hold: 2.2,
      live: (b, j, t, o) => {
        if (j >= lit) { o[3] = 0; return; }
        if (j < off[1] || (j >= off[2] && j < off[3])) {
          const flash = Math.exp(-(((t - 0.35) / 0.42) ** 2));
          o[3] = 1 + 0.95 * flash * Math.exp(-(((o[0] - FLUTE_TOUCH[0]) ** 2 + (o[1] - FLUTE_TOUCH[1]) ** 2) / 0.06));
        } else if (j >= off[1] && j < off[2]) {
          const meta = l2L.meta[j - off[1]];
          const phi = fluteSlosh(-1, t, 0);
          const rEnv = smooth5(t / 0.8) * (0.44 + 0.56 * Math.exp(-0.22 * t));
          const rippleY = meta.isBody ? 0 : 0.018 * rEnv * Math.cos(2 * meta.a - 2.6 * t);
          const w = fluteLiquidPoint(meta, pivClinkL, -angClink, phi, rippleY);
          o[0] = w[0]; o[1] = w[1]; o[2] = w[2];
          o[3] = glint(w[0], t, 2.8, 0.45, -0.65, 0.65) + 0.25 * rEnv * (0.5 + 0.5 * Math.cos(2 * meta.a - 2.6 * t));
        } else if (j >= off[3] && j < off[4]) {
          const meta = l2R.meta[j - off[3]];
          const phi = fluteSlosh(1, t, 0);
          const rEnv = smooth5(t / 0.8) * (0.44 + 0.56 * Math.exp(-0.22 * t));
          const rippleY = meta.isBody ? 0 : 0.018 * rEnv * Math.cos(2 * meta.a - 2.6 * t + 1.1);
          const w = fluteLiquidPoint(meta, pivClinkR, angClink, phi, rippleY);
          o[0] = w[0]; o[1] = w[1]; o[2] = w[2];
          o[3] = glint(w[0], t, 2.8, 0.45, -0.65, 0.65) + 0.25 * rEnv * (0.5 + 0.5 * Math.cos(2 * meta.a - 2.6 * t + 1.1));
        } else {
          // Goldene Champagner-Spritzer steigen monoton aus den Rändern auf
          const burst = smooth5(Math.max(0, t) / 1.5);
          const dir = splash2.dirs[j - off[4]];
          o[0] = b[0] + dir[0] * 0.2 * burst;
          o[1] = b[1] + (0.06 + dir[1] * 0.2) * burst;
          o[2] = b[2] + dir[2] * 0.1 * burst;
          const flash = Math.exp(-Math.max(0, t - 0.25) / 0.85);
          o[3] = (0.95 + 0.65 * flash) * (0.88 + 0.18 * Math.sin(t * 4.5 + b[0] * 6));
        }
        sway(o, t, 0.2, 12);
      },
    }),
    act(withRes([
      part("glassL", g2L, { rigid: true }),
      part("liquidL", l2L.pts, { rigid: true }),
      part("glassR", g2R, { rigid: true }),
      part("liquidR", l2R.pts, { rigid: true }),
      part("bubbles", heartPts),
    ]), {
      caption: message('showScenes.andTheBubblesRiseAsAHeart'),
      live: (b, j, t, o) => {
        if (j >= lit) { o[3] = 0; return; }
        if (j >= off[1] && j < off[2]) {
          const meta = l2L.meta[j - off[1]];
          const phi = -0.14 * Math.sin(t * 2.5);
          const rippleY = meta.isBody ? 0 : 0.014 * Math.cos(2 * meta.a - 3.0 * t);
          const w = fluteLiquidPoint(meta, pivClinkL, -angClink, phi, rippleY);
          o[0] = w[0]; o[1] = w[1]; o[2] = w[2];
          o[3] = glint(w[0], t, 3.2, 0.4, -0.65, 0.65);
        } else if (j >= off[3] && j < off[4]) {
          const meta = l2R.meta[j - off[3]];
          const phi = 0.14 * Math.sin(t * 2.5);
          const rippleY = meta.isBody ? 0 : 0.014 * Math.cos(2 * meta.a - 3.0 * t + 1.1);
          const w = fluteLiquidPoint(meta, pivClinkR, angClink, phi, rippleY);
          o[0] = w[0]; o[1] = w[1]; o[2] = w[2];
          o[3] = glint(w[0], t, 3.2, 0.4, -0.65, 0.65);
        } else if (j >= off[4]) {
          o[3] = breathe(t, 2.8) * wander(heartRank[j - off[4]], t, 4.8, 0.3, 0.1);
        }
        sway(o, t, 0.24, 11);
      },
    }),
  ] };
}

export const builders = { rings3d: rings3dScene, heart2d: heart2dScene, heartsStory: heartsStoryScene, flutes2d: flutes2dScene, flutes3d: flutes3dScene, flutesStory: flutesStoryScene };
