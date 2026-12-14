import { smooth, TAU } from "./show-motion.js";
import { lift, rankOf, runLight } from "./show-tempo.js";

const SAMPLE_STEP = 0.2;
const MIN_QUIET = 0.4;

/** Find intervals where the lit points barely change in position or colour. The renderer can keep these poses alive with
 * a soft light wave, without changing choreography, colours or the state of dark reserve drones. */
export function prepareQuietLight(beat) {
  const hold = beat.hold ?? 2.2;
  if (!Number.isFinite(hold) || hold < MIN_QUIET || !beat.pts.length) return;
  let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
  for (const [x, y] of beat.fitPts ?? beat.pts) {
    left = Math.min(left, x); right = Math.max(right, x);
    bottom = Math.min(bottom, y); top = Math.max(top, y);
  }
  const span = Math.max(right - left, top - bottom, 1e-6);
  const rank = beat.run && rankOf(beat);
  const pointCount = Math.min(beat.drones ?? beat.pts.length, beat.pts.length);
  const count = Math.min(64, pointCount);
  const sampleCount = Math.ceil(hold / SAMPLE_STEP);
  const previous = new Float64Array(count * 6);
  const out = [0, 0, 0, 1, NaN, 0, 0], windows = [];
  let quietFrom = null;
  let lastTime = 0;
  for (let i = 0; i <= sampleCount; i++) {
    const time = i * hold / sampleCount;
    let active = false, lit = false;
    for (let j = 0; j < count; j++) {
      const index = Math.floor(j * pointCount / count);
      const p = beat.pts[index], k = j * 6;
      out[0] = p[0]; out[1] = p[1]; out[2] = p[2] || 0; out[3] = 1; out[4] = NaN;
      beat.live?.(p, index, time, out);
      let a = lift(out[3]);
      if (rank && a >= 1) a += runLight(rank[index], time, beat.runLight);
      const x = out[0], y = 0.99 * out[1] - 0.14 * out[2];
      const r = (Number.isNaN(out[4]) ? p[3] : out[4]) * a;
      const g = (Number.isNaN(out[4]) ? p[4] : out[5]) * a;
      const b = (Number.isNaN(out[4]) ? p[5] : out[6]) * a;
      if (a > 0.12 && r + g + b > 24) lit = true;
      if (i && (Math.max(Math.abs(r - previous[k + 3]), Math.abs(g - previous[k + 4]), Math.abs(b - previous[k + 5])) > 3
        || (a > 0.1 && previous[k + 2] > 0.1 && Math.hypot(x - previous[k], y - previous[k + 1]) > span * 0.0015))) active = true;
      previous[k] = x; previous[k + 1] = y; previous[k + 2] = a;
      previous[k + 3] = r; previous[k + 4] = g; previous[k + 5] = b;
    }
    if (i && lit && !active) quietFrom ??= lastTime;
    else if (quietFrom !== null) {
      if (lastTime - quietFrom >= MIN_QUIET - 1e-8) windows.push([quietFrom, lastTime]);
      quietFrom = null;
    }
    lastTime = time;
  }
  if (quietFrom !== null && hold - quietFrom >= MIN_QUIET - 1e-8) windows.push([quietFrom, hold]);
  if (!windows.length) return;
  const phase = Float32Array.from(beat.pts, ([x, y]) => ((x - left) + 0.65 * (y - bottom)) / span);
  return { windows, phase };
}

/** Ease the secondary wave in and out at every boundary, including arrival and departure. */
export function quietLightStrength(quiet, time, hold) {
  if (!quiet || time < 0 || time > hold) return 0;
  for (const [from, to] of quiet.windows) {
    if (time < from || time > to) continue;
    const up = smooth((time - from) / 0.22);
    const down = smooth((to - time) / 0.22);
    return 0.2 * up * down;
  }
  return 0;
}

export function quietLightBoost(quiet, index, time, strength, alpha) {
  if (!strength || alpha <= 0.12) return 0;
  const wave = 0.5 + 0.5 * Math.cos(TAU * (time / 2.5 - quiet.phase[index]));
  return strength * Math.min(1, alpha) * wave;
}
