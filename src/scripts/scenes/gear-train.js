import { TAU } from '../show-motion.js';

// Gemeinsamer Antrieb für die flachen und räumlichen Zahnräder.
export const GEAR_SPEED = -0.32; // rad/s des großen Rads im Uhrzeigersinn
const MODULE = 0.053, TIP = 0.07;
const gearAt = (from, dir, teeth) => { const r = MODULE * teeth, d = from.pitch + r + 0.012; return { c: [from.c[0] + Math.cos(dir) * d, from.c[1] + Math.sin(dir) * d], pitch: r, teeth }; };
const G0 = { c: [0.36, 0.2], pitch: MODULE * 10, teeth: 10 }, G1 = gearAt(G0, Math.atan2(-0.7, -0.65), 7), G2 = gearAt(G1, Math.atan2(0.44, -0.64), 5);
export const GEARS = [G0, G1, G2].reduce((list, g, i) => [...list, { ...g, w: i ? (-list[i - 1].w * list[i - 1].teeth) / g.teeth : 1 }], []);
/** Zahnkontur: Fuß, Flanke, Kopf, Flanke, Fuß (Zahnmitte bei u = 0,35 einer Teilung, wie in 3D). */
export function gearOutline({ c, pitch, teeth }, phase, depth = 0, k = 6) {
  const tip = pitch + TIP, root = pitch - TIP, pts = [];
  for (let i = 0; i < teeth; i++) {
    const a = phase + (i / teeth) * TAU, d = TAU / teeth;
    for (const [u, r] of [[0, root], [0.12, root], [0.22, tip], [0.48, tip], [0.58, root]]) pts.push([c[0] + Math.cos(a + u * d) * r, c[1] + Math.sin(a + u * d) * r, depth]);
    for (let m = 1; m < k / 2; m++) { const u = 0.58 + (0.42 * m) / (k / 2); pts.push([c[0] + Math.cos(a + u * d) * root, c[1] + Math.sin(a + u * d) * root, depth]); }
  }
  return { pts, closed: true };
}
/** Phasen: am Berührpunkt steht bei Rad i eine Zahnmitte genau dort, wo Rad i+1 eine Lückenmitte hat (s_i + s_k = ½). */
export function gearPhases(gears = GEARS, phase0 = 0.15) {
  const ph = [phase0];
  for (let k = 1; k < gears.length; k++) {
    const a = gears[k - 1], b = gears[k], th = Math.atan2(b.c[1] - a.c[1], b.c[0] - a.c[0]), da = TAU / a.teeth, db = TAU / b.teeth;
    const si = ((((th - ph[k - 1]) / da - 0.35) % 1) + 1) % 1, sk = 0.5 - si;
    ph.push(th + Math.PI - (sk + 0.35) * db);
  }
  return ph;
}
