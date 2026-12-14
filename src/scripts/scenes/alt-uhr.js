import { t as message } from "../../i18n/ui.mjs";
import { TAU, WARM, GOLD, PINK, ORANGE, mix, paint, place, smooth, hash, yaw, roll, sway, breathe, sparkle, part, act } from "../show-motion.js";
import { sampleOutline, circle } from "../show-geometry.js";
import { share, bottle3d, cork } from "../show-shapes.js";
import { words } from "./words.js";

/** Quadratic Bézier point and unit tangent. */
const bez = (P0, P1, P2, s) => { const u = 1 - s; return [u * u * P0[0] + 2 * u * s * P1[0] + s * s * P2[0], u * u * P0[1] + 2 * u * s * P1[1] + s * s * P2[1]]; };
const bezDir = (P0, P1, P2, s) => { const dx = 2 * (1 - s) * (P1[0] - P0[0]) + 2 * s * (P2[0] - P1[0]), dy = 2 * (1 - s) * (P1[1] - P0[1]) + 2 * s * (P2[1] - P1[1]), l = Math.hypot(dx, dy); return [dx / l, dy / l]; };
/** Evenly covered sphere surface (golden-angle spiral), like a mirror ball or a planet. */
const fib = (n, R, cx = 0, cy = 0, cz = 0) => { const GA = Math.PI * (3 - Math.sqrt(5)); return Array.from({ length: n }, (_, i) => { const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(1 - y * y), a = GA * i; return [cx + Math.cos(a) * r * R, cy + y * R, cz + Math.sin(a) * r * R]; }); };

const MIDNIGHT_HOLD = 4.2;
const HOURS = 12;
const HAND_STEP = 0.06;
const MINUTE_POINTS = 12;
const HOUR_POINTS = 8;

function clockFace(n, { depth = 0, scale = 1, cx = 0, cy = 0 } = {}) {
  const ticks = n >= 136 ? [0.80, 0.89] : [0.85];
  const remaining = n - MINUTE_POINTS - HOUR_POINTS - 1 - HOURS * ticks.length;
  const back = depth ? Math.floor(remaining * 0.34) : 0;
  const frontZ = depth / 2;
  const radial = (r, a, z = frontZ) => [r * Math.sin(a), r * Math.cos(a), z];
  const ring = (count, radius, z) => Array.from({ length: count }, (_, i) =>
    radial(radius, (i / count) * TAU, z));
  const minuteStart = n - MINUTE_POINTS - HOUR_POINTS;
  const hourStart = n - HOUR_POINTS;
  const hand = (count) => Array.from({ length: count }, (_, i) => radial(HAND_STEP * (1 + i), 0));

  // Single front ticks, one pivot and evenly spaced hand slots. The larger rear bezel gives the 3D case depth.
  const pts = place([
    ...paint(ring(back, 1.22, -frontZ), GOLD),
    ...paint(ring(remaining - back, 1, frontZ), GOLD),
    ...paint(Array.from({ length: HOURS }, (_, i) => ticks.map((r) => radial(r, i * TAU / HOURS))).flat(), WARM),
    ...paint([radial(0, 0)], WARM),
    ...paint(hand(MINUTE_POINTS), GOLD),
    ...paint(hand(HOUR_POINTS), GOLD),
  ], scale, cx, cy);

  function pose(b, j, o, minuteAngle, hourAngle) {
    if (j < back) o[3] = 0.38;
    if (j < minuteStart || j >= n) return;
    if (j < hourStart) {
      roll(o, minuteAngle, cx, cy);
    } else {
      roll(o, hourAngle, cx, cy);
      // Fade the hour hand and move it behind the dial as its projected slots merge with the minute hand.
      const separation = 2 * (b[1] - cy) * Math.abs(Math.sin((minuteAngle - hourAngle) / 2));
      o[3] = smooth((separation / scale - 0.04) / 0.025);
      o[2] -= 0.1 * scale * (1 - o[3]);
    }
  }

  return { pts, pose };
}

function approachMidnight(clock, b, j, t, o) {
  const minutes = 5 * (1 - smooth(t / MIDNIGHT_HOLD));
  clock.pose(b, j, o, minutes * TAU / 60, minutes * TAU / 720);
}

function clockScene(n, caption) {
  const clock = clockFace(n);
  return { beats: [{ pts: clock.pts, caption, hold: MIDNIGHT_HOLD, run: false,
    live: (b, j, t, o) => approachMidnight(clock, b, j, t, o) }] };
}

function clock3dScene(n, caption) {
  const clock = clockFace(n, { depth: 0.3 });
  // Die Minute läuft einmal in 20 s um, die Stunde bewegt sich zwölfmal langsamer.
  return { beats: [{ pts: clock.pts, caption, run: false, live: (b, j, t, o) => {
    clock.pose(b, j, o, -t * TAU / 20, -t * TAU / 240);
    sway(o, t, 0.3);
  } }] };
}

async function clockStoryScene(n, caption) {
  const [face, sp] = share(n, [1, 1]), C = [0, 0.3], K = 0.6;
  const dial = clockFace(face, { depth: 0.3, scale: K, cx: C[0], cy: C[1] });
  const clock = part("clock", dial.pts);
  const midnight = (b, j, o) => dial.pose(b, j, o, 0, 0);
  const sparks = (pts, colour = GOLD) => part("sparks", paint(pts, colour));
  const glowRing = sampleOutline([circle(C[0], C[1], 1.38 * K, 160)], sp).map(([x, y]) => [x, y, 0]);
  const swarm = fib(sp, 1.5 * K, C[0], C[1]).map(([x, y, z], i) => [x + (hash(i) - 0.5) * 0.12, y, z]);
  const year = await words(String(new Date().getFullYear() + 1), sp, 0.62, 0, -0.62, 0.1);
  // two tilted rings crossing around the clock, like an atom; the sparks run along them
  const atom = (i, t) => { const q = i % 2, a = (Math.floor(i / 2) / Math.ceil(sp / 2)) * TAU + t * 0.5 * (q ? -1 : 1), tilt = q ? 0.5 : -0.5, x = Math.cos(a) * 1.0, y = Math.sin(a) * 0.32; return [C[0] + x * Math.cos(tilt) - y * Math.sin(tilt), C[1] + x * Math.sin(tilt) + y * Math.cos(tilt), Math.sin(a) * 0.9]; };
  return { beats: [
    act([clock, sparks(glowRing)], { caption: message('showScenes.fiveToMidnight'), hold: MIDNIGHT_HOLD, run: false, live: (b, j, t, o) => { approachMidnight(dial, b, j, t, o); if (j >= face) o[3] = breathe(t); } }),
    act([clock, sparks(swarm, (p) => mix(GOLD, ORANGE, hash(p[0] * 31)))], { caption: message('showScenes.midnightSparksSwirlOut'), hold: 2.6, live: (b, j, t, o) => {
      if (j >= face) { yaw(o, t * 0.35, C[0], 0); o[3] = sparkle(j, t); } else midnight(b, j, o);
    } }),
    act([clock, sparks(year)], { caption: message('showScenes.theyWriteTheNewYear'), hold: 2.6, live: (b, j, t, o) => { if (j >= face) o[3] = sparkle(j, t, 0.95, 1.3); else midnight(b, j, o); } }),
    act([clock, sparks(Array.from({ length: sp }, (_, i) => atom(i, 0)), (p) => mix(GOLD, PINK, (p[2] + 0.9) / 1.8))], { caption: message('showScenes.swirlAroundTheClockAgain'), hold: 3, live: (b, j, t, o) => {
      if (j >= face) { const [x, y, z] = atom(j - face, t); o[0] = x; o[1] = y; o[2] = z; o[3] = sparkle(j, t); } else midnight(b, j, o);
    } }),
    champagneBeat(face, sp),
  ] };
}

function champagneBeat(face, sp) {
  // the champagne bottle, tilted towards the upper right; the cork pops and flies like the rocket, foam behind it
  const tilt = -0.55, B = [-0.4, -0.32], BK = 1.15, cn = 16;
  const bottle = place(paint(bottle3d(face), (p) => (p[1] > 0.3 ? GOLD : mix(WARM, [140, 230, 170], 0.5))), BK, B[0], B[1], 0, tilt);
  const corkLocal = cork(cn).map(([x, y, z]) => [x * 1.8, y * 1.8, z * 1.8]);
  const P0 = place([[0, 0.62, 0]], BK, B[0], B[1], 0, tilt)[0], dir = [-Math.sin(tilt), Math.cos(tilt)];
  const Q1 = [P0[0] + dir[0] * 0.8, P0[1] + dir[1] * 0.8], Q2 = [1.0, 0.78];
  const flight = (t) => smooth(Math.max(0, t - 0.9) / 2.6); // a short wait, then the pop
  const corkAt = (p, s) => { const [x, y] = place([p], BK, 0, 0, 0, tilt + s * TAU)[0], [cx, cy] = bez(P0, Q1, Q2, s); return [cx + x, cy + y, (p[2] || 0) * BK]; };
  const foamN = sp - cn, lagOf = (k) => 0.04 + 0.5 * (k / foamN), sideOf = (k) => (hash(k) - 0.5) * 0.12;
  const softC = (x) => (x + Math.sqrt(x * x + 0.0036)) / 2, fadeC = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const [e0x, e0y] = bezDir(P0, Q1, Q2, 0);
  const foamAt = (k, s) => { const l = lagOf(k), q = Math.max(0, softC(s - l) - softC(-l)), [x, y] = bez(P0, Q1, Q2, q), [dx, dy] = bezDir(P0, Q1, Q2, q), back = l * 0.45 * (1 - fadeC(s / l)); return [x - dy * sideOf(k) - e0x * back, y + dx * sideOf(k) - e0y * back, (hash(k + 4) - 0.5) * 0.1]; };
  const champagne = [part("clock", bottle), part("cork", paint(corkLocal.map((p) => corkAt(p, 0)), WARM), { rigid: true }), part("sparks", paint(Array.from({ length: foamN }, (_, k) => foamAt(k, 0)), (q) => mix(GOLD, WARM, hash(q[0] * 53))))];
  return act(champagne, { caption: message('showScenes.andTheCorkPops'), live: (b, j, t, o) => {
    const s = flight(t);
    if (j >= face && j < face + cn) { const [x, y, z] = corkAt(corkLocal[j - face], s); o[0] = x; o[1] = y + (s >= 1 ? Math.sin((t - 3.5) * 0.9) * 0.02 : 0); o[2] = z; }
    else if (j >= face + cn) { const [x, y, z] = foamAt(j - face - cn, s); o[0] = x; o[1] = y; o[2] = z; o[3] = sparkle(j, t, 0.85, 1.3); }
  } });
}

function champagneStoryScene(n) {
  const [rim, mh, hh, sp] = share(n, [4, 1, 0.7, 4]);
  const pop = champagneBeat(rim + mh + hh, sp);
  return { beats: [{ ...pop, caption: message('showScenes.aChampagneBottleTheCorkPops'), hold: 4.5 }] };
}

export const builders = { clock: clockScene, clock3d: clock3dScene, clockStory: clockStoryScene, champagneStory: champagneStoryScene };
