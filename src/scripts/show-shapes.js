// Motif shapes of the show configurator, drawn as line paths the way drone shows draw them, plus 3D bodies built
// from them (extruded outlines, surfaces of revolution). Every builder returns exactly n points [x, y, z]; y is up.
// Pure functions without DOM or randomness, unit-tested in scripts/show-geometry.test.mjs.
import { sampleOutline, circle, evenSubset } from "./show-geometry.js";

const TAU = Math.PI * 2;
const line = (...pts) => ({ pts, closed: false });
const poly = (...pts) => ({ pts, closed: true });
const arc = (cx, cy, r, a0, a1, k = 24) => line(...Array.from({ length: k + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / k; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }));
const flat = (pts, z = 0) => pts.map(([x, y]) => [x, y, z]);

/** Splits n over parts by weight, so the total is exact. */
export function share(n, weights) {
  const total = weights.reduce((a, b) => a + b, 0), out = weights.map((w) => Math.floor((n * w) / total));
  for (let i = 0; out.reduce((a, b) => a + b, 0) < n; i = (i + 1) % out.length) out[i]++;
  return out;
}
/** Front and back layer of the same outline: a simple, solid-looking 3D object. */
export function extrudePaths(paths, n, depth) {
  const [front, back] = share(n, [1, 1]);
  return [...flat(sampleOutline(paths, front), depth / 2), ...flat(sampleOutline(paths, back), -depth / 2)];
}
/** Surface of revolution around the y axis from a profile [[radius, y], …]: rings at evenly spaced heights. */
export function lathe(profile, n) {
  const weights = profile.map(([r]) => Math.max(0.15, r)), counts = share(n, weights), out = [];
  profile.forEach(([r, y], i) => { for (let k = 0; k < counts[i]; k++) { const a = (k / counts[i]) * TAU + i * 0.37; out.push([Math.cos(a) * r, y, Math.sin(a) * r]); } });
  return out;
}

// ---------- Hochzeit ----------
export const twoRings = (n) => flat(sampleOutline([circle(-0.42, 0, 0.62), circle(0.42, 0, 0.62)], n));

// ---------- Jubiläum ----------
/** A crest in the spirit of club and city crests (own design, no club's): a shield with a raised middle at the top,
 * a field with a river, a field with a flag and a lower field with a star (or, from HORIZON on, your number). */
const shieldPath = poly([-0.72, 0.72], [-0.36, 0.78], [0, 0.92], [0.36, 0.78], [0.72, 0.72], [0.72, 0.12], [0.6, -0.3], [0.36, -0.62], [0, -0.88], [-0.36, -0.62], [-0.6, -0.3], [-0.72, 0.12]);
const wave = (y) => line(...Array.from({ length: 13 }, (_, i) => { const x = -0.6 + i * 0.04; return [x, y + Math.sin(i * 1.05) * 0.035]; }));
const crestFields = [
  line([-0.72, 0.28], [0.72, 0.28]), line([0, 0.28], [0, 0.88]), // the band and the upper division
  wave(0.44), wave(0.6), // left field: a river in two waves
  line([0.2, 0.34], [0.2, 0.78]), poly([0.2, 0.78], [0.56, 0.68], [0.2, 0.58]), // right field: a flag on its pole
];
const crestStar = { pts: Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, r = i % 2 ? 0.11 : 0.26; return [Math.sin(a) * r, -0.22 + Math.cos(a) * r]; }), closed: true };
export const shield = (n) => flat(sampleOutline([shieldPath, ...crestFields, crestStar], n));
// A rolled rim frames a single convex face. The flag's hoist is the pole,
// so its return edge and the extra flagpole do not trace the same line.
export function shield3d(n) {
  const rim = shieldPath.pts.map(([x,y])=>[x*1.105,y*1.09,-0.13]);
  const face = [shieldPath,line([-0.664,0.28],[0.664,0.28]),line([0,0.32],[0,0.87]),
    wave(0.44),wave(0.6),line([0.2,0.34],[0.2,0.728],[0.56,0.644],[0.244,0.551])];
  const [outside,inside] = share(n,[1,1.95]);
  const front = sampleOutline(face,inside).map(([x,y])=>[x,y,0.16-0.186*x*x]);
  return [...sample3d([{pts:rim,closed:true}],outside),...front];
}
/** Where the number sits in the crest's lower field, and which drones form the flag (they wave in the wind). */
export const CREST_NUMBER = { cx: 0, cy: -0.25, halfWidth: 0.34 };
export const inCrestFlag = (x,y) => x>0.22 && x<0.58 && y>0.54 && y<0.78-0.24*(x-0.2);
/** Raised gold star with facets receding from the centre. */
export function crestStar3d(n) {
  const rim = crestStar.pts.map(([x,y])=>[x*1.18,-0.22+1.18*(y+0.22),0.2]);
  const facets = rim.filter((_,k)=>k%2===0).map(([x,y])=>line(
    [x*0.18,-0.22+(y+0.22)*0.18,0.35],[x*0.81,-0.22+(y+0.22)*0.81,0.236]));
  return sample3d([{pts:rim,closed:true},...facets],n);
}
export function crown(n, y = 1.18) {
  const p = poly([-0.45, y], [-0.45, y + 0.22], [-0.3, y + 0.1], [-0.15, y + 0.3], [0, y + 0.12], [0.15, y + 0.3], [0.3, y + 0.1], [0.45, y + 0.22], [0.45, y]);
  return sampleOutline([p],n).map(([x,h])=>[x,h,0.11-0.85*x*x]);
}
// ---------- Launch ----------
const rocketProfile = [[0, 0.95], [0.08, 0.82], [0.15, 0.65], [0.19, 0.45], [0.2, 0.2], [0.2, -0.05], [0.2, -0.3], [0.18, -0.5], [0.12, -0.58]];
const rocketOutline = [
  poly(...rocketProfile.map(([r, y]) => [r, y]), ...rocketProfile.slice().reverse().map(([r, y]) => [-r, y])),
  poly([0.2, -0.2], [0.42, -0.55], [0.18, -0.48]), poly([-0.2, -0.2], [-0.42, -0.55], [-0.18, -0.48]),
  circle(0, 0.32, 0.08, 24),
];
export const rocket = (n) => flat(sampleOutline(rocketOutline, n));
/** Wireframe rocket: six profile lines around the axis (the silhouette stays readable), two rings, four fins. */
export function rocket3d(n, lift = 0) {
  const M = 6, [body, ring, fins] = share(n, [6, 1.5, 2]);
  const per = share(body, Array(M).fill(1)), profile = line(...rocketProfile.map(([r, y]) => [r, y]));
  const meridians = per.flatMap((m, k) => { const a = (k / M) * TAU; return sampleOutline([profile], m).map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]); });
  const rings = lathe([[0.2, 0.2], [0.2, -0.3]], ring);
  const fin = sampleOutline([line([0.2, -0.2], [0.44, -0.58], [0.18, -0.5])], Math.ceil(fins / 4));
  const finPts = [0, 1, 2, 3].flatMap((k) => fin.map(([x, y]) => { const a = (k / 4) * TAU + TAU / 12; return [Math.cos(a) * x, y, Math.sin(a) * x]; })).slice(0, fins);
  return [...meridians, ...rings, ...finPts].map(([x, y, z]) => [x, y + lift, z]);
}
/** A small flame under the nozzle (top): a narrow teardrop of points, 3D if depth. */
export function flame(n, top, depth = 0) {
  return Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n, a = i * 2.39996, w = 0.11 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7 * Math.sqrt(((i * 7) % 10) / 10 + 0.1); return [Math.cos(a) * w, top - u * 0.42, depth ? Math.sin(a) * w : 0]; });
}
/** Exhaust cloud under a rising rocket: a widening cone of points. */
export function exhaust(n, top) {
  return Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n, a = i * 2.39996, r = 0.05 + u * 0.45; return [Math.cos(a) * r * Math.sqrt((i % 7) / 7), top - u * 1.1, Math.sin(a) * r * Math.sqrt((i % 5) / 5)]; });
}

// ---------- Kultur ----------
/** Closed crescent between two arcs over the same chord: eye and mouth shapes of the classic theatre masks. */
function crescent(cx, cy, w, bulge, thickness) {
  const k = 12, pts = [];
  for (let i = 0; i <= k; i++) { const u = i / k; pts.push([cx - w + 2 * w * u, cy + Math.sin(Math.PI * u) * bulge]); }
  for (let i = k; i >= 0; i--) { const u = i / k; pts.push([cx - w + 2 * w * u, cy + Math.sin(Math.PI * u) * (bulge - Math.sign(bulge) * thickness)]); }
  return poly(...pts);
}
/** Rotates 2D paths about (cx, cy). */
const turn2d = (paths, cx, cy, a) => paths.map((path) => ({ ...path, pts: path.pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]) }));
/** The classic theatre mask: wide, slightly arched brow, cheeks narrowing to a rounded chin. */
function maskFace(cx, cy) {
  const right = [[0.47, 0.42], [0.46, 0.2], [0.42, -0.05], [0.35, -0.28], [0.24, -0.47], [0.1, -0.6], [0, -0.63]];
  const brow = Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [-0.47 + 0.94 * u, 0.42 + Math.sin(Math.PI * u) * 0.08]; });
  const pts = [...brow, ...right.slice(1), ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y]).slice(0, -1)];
  return poly(...pts.map(([x, y]) => [cx + x, cy + y]));
}
/** Comedy laughs (arched eyes, wide grin); tragedy weeps (drooping eyes and brows, open frown). */
export function maskPaths(cx, cy, tilt, sad) {
  const face = maskFace(cx, cy);
  const feats = sad
    ? [crescent(cx - 0.17, cy + 0.12, 0.11, -0.06, 0.035), crescent(cx + 0.17, cy + 0.12, 0.11, -0.06, 0.035), line([cx - 0.29, cy + 0.25], [cx - 0.08, cy + 0.32]), line([cx + 0.29, cy + 0.25], [cx + 0.08, cy + 0.32]), crescent(cx, cy - 0.36, 0.2, 0.15, 0.09)]
    : [crescent(cx - 0.17, cy + 0.12, 0.11, 0.08, 0.04), crescent(cx + 0.17, cy + 0.12, 0.11, 0.08, 0.04), crescent(cx, cy - 0.14, 0.27, -0.22, 0.12)];
  return turn2d([face, ...feats], cx, cy, tilt);
}
const inside = (poly2, x, y) => { let c = false; for (let i = 0, j = poly2.length - 1; i < poly2.length; j = i++) { const [xi, yi] = poly2[i], [xj, yj] = poly2[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
export const MASKS = { tragedy: [-0.33, -0.12, -0.28], comedy: [0.3, 0.12, 0.22] };
/** The pair as in the classic icon: tragedy behind on the left, comedy overlapping it on the right; whatever of the
 * tragedy lies behind the comedy stays out of the picture. Returns [tragedy points, comedy points]. */
export function maskPair(n) {
  const [trag, com] = share(n, [1, 1.15]), front = maskPaths(...MASKS.comedy, false);
  const hidden = front[0].pts, back = sampleOutline(maskPaths(...MASKS.tragedy, true), trag * 2).filter(([x, y]) => !inside(hidden, x, y));
  return [flat(evenSubset(back.map(([x, y]) => [x, y, 0]), trag).map(([x, y]) => [x, y])), flat(sampleOutline(front, com))];
}
/** Curved theatre shell with recessed temples and a projecting nose. */
export function mask3d(n, sad = false, cx = 0, cy = 0, tilt = 0, depth = 0.24) {
  const [rim,...features] = maskPaths(0,0,0,sad);
  const nose = line([-0.024,0.101],[-0.065,-0.057],[0,-0.093],[0.061,-0.054]);
  const paths = [rim,...features,nose];
  if (!sad) paths.push(line([-0.29,0.265],[-0.18,0.32],[-0.09,0.304]),line([0.09,0.304],[0.18,0.32],[0.29,0.265]));
  if (n>=155) paths.push(poly(...rim.pts.map(([x,y])=>[x*0.87,y*0.87])));
  const c=Math.cos(tilt), s=Math.sin(tilt);
  return sampleOutline(paths,n).map(([x,y])=>{
    const z=depth*(0.62-4.1*x*x-1.42*y*y+0.41*Math.exp(-((x/0.084)**2+((y+0.041)/0.12)**2)));
    return [cx+x*c-y*s,cy+x*s+y*c,z];
  });
}
/** Leave room for both expressions even at the extremes of the stage turn. */
export function maskPair3d(n) {
  const [trag, com] = share(n, [1,1]);
  return [mask3d(trag,true,-0.635,-0.085,-0.195).map(([x,y,z])=>[x,y,z-0.084]),
    mask3d(com,false,0.635,0.085,0.166).map(([x,y,z])=>[x,y,z+0.084])];
}

/** Stage curtain: two drapes under a scalloped valance; open = 0 closed, 1 gathered and tied back at the sides. */
function curtainPaths(open) {
  const top = 0.72, bottom = -0.85;
  const valance = [line([-1.1, 0.88], [1.1, 0.88]), ...Array.from({ length: 6 }, (_, i) => arc(-0.92 + i * 0.367, 0.88, 0.183, Math.PI, TAU, 8))];
  const drapes = [-1, 1].flatMap((side) => {
    const inner = (t) => side * (0.02 + open * (0.8 - Math.sin(Math.PI * Math.min(1, t * 1.6)) * 0.22));
    const edge = line(...Array.from({ length: 16 }, (_, i) => { const t = i / 15; return [inner(t), top - t * (top - bottom)]; }));
    const outer = line([side * 1.05, top], [side * 1.05, bottom]);
    const hem = line(...Array.from({ length: 10 }, (_, i) => { const u = i / 9, x = inner(1) + (side * 1.05 - inner(1)) * u; return [x, bottom + Math.sin(u * Math.PI * 3) * 0.03]; }));
    const folds = [1 / 3, 2 / 3].map((f) => line(...Array.from({ length: 12 }, (_, i) => { const t = i / 11, x0 = inner(t), x = x0 + (side * 1.05 - x0) * f; return [x + Math.sin(t * 5 + f * 3) * 0.025, top - t * (top - bottom)]; })));
    return [edge, outer, hem, ...folds];
  });
  return [...valance, ...drapes];
}
const pathLength = ({ pts, closed = true }) => pts.slice(0, closed ? pts.length : -1).reduce((s, a, i) => { const b = pts[(i + 1) % pts.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
/** Stage curtain, open ∈ [0, 1]. Every path keeps its drones for every opening, so drone j moves smoothly while the
 * curtain opens: the drapes gather to the sides like cloth instead of drones jumping between lines. */
export function curtain(n, open = 0) {
  const counts = share(n, curtainPaths(0.5).map(pathLength));
  return curtainPaths(open).flatMap((p, i) => flat(sampleOutline([p], counts[i])));
}

// ---------- Silvester ----------
/** Clock rim, ticks and both hands; minutes before twelve as an angle offset. */
export function clockFace(n, minutesToTwelve = 0, depth = 0) {
  const a = (minutesToTwelve / 60) * TAU;
  if (depth) {
    const [rim,mh,hh] = share(n,CLOCK_SHARES);
    const hands = clockHands(mh,hh,depth).map(([x,y,z],i)=>{
      const angle = i<mh ? a : a/12;
      return [x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle),z];
    });
    return [...clockRim(rim,depth),...hands];
  }
  const ticks = Array.from({ length: 12 }, (_, i) => { const t = (i / 12) * TAU; return line([Math.sin(t) * 0.78, Math.cos(t) * 0.78], [Math.sin(t) * 0.9, Math.cos(t) * 0.9]); });
  const paths = [circle(0, 0, 1, 120), ...ticks, line([0, 0], [-Math.sin(a) * 0.72, Math.cos(a) * 0.72]), line([0, 0], [-Math.sin(a / 12) * 0.48, Math.cos(a / 12) * 0.48])];
  return flat(sampleOutline(paths,n));
}
/** Clock dial without hands: rim and twelve ticks. */
export const clockDial = (n) => { const ticks = Array.from({ length: 12 }, (_, i) => { const t = (i / 12) * TAU; return line([Math.sin(t) * 0.78, Math.cos(t) * 0.78], [Math.sin(t) * 0.9, Math.cos(t) * 0.9]); }); return flat(sampleOutline([circle(0, 0, 1, 120), ...ticks], n)); };
/** 2D firework: rays from the centre. */
export function burst2d(n) {
  const rays = 16;
  return Array.from({ length: n }, (_, i) => { const a = ((i % rays) / rays) * TAU, r = 0.15 + 0.85 * ((Math.floor(i / rays) + 1) / Math.ceil(n / rays)); return [Math.cos(a) * r, Math.sin(a) * r, 0]; });
}
/** Several 3D firework shells side by side, used for ODYSSEY. */
export function bursts3d(n, shells = [[-0.75, 0.15, 0.55], [0.7, 0.35, 0.65], [0, -0.35, 0.5]]) {
  const counts = share(n, shells.map((s) => s[2] ** 2)), GA = Math.PI * (3 - Math.sqrt(5)), out = [];
  shells.forEach(([cx, cy, R], s) => { const m = counts[s], rays = Math.max(8, Math.round(Math.sqrt(m) * 1.4)); for (let i = 0; i < m; i++) { const ray = i % rays, y = 1 - (ray / (rays - 1)) * 2, r = Math.sqrt(1 - y * y), t = GA * ray, along = 0.3 + 0.7 * ((Math.floor(i / rays) + 1) / (Math.ceil(m / rays) + 1)); out.push([cx + Math.cos(t) * r * along * R, cy + y * along * R, Math.sin(t) * r * along * R]); } });
  return out;
}
/** A shell of n points scattered evenly on a sphere: sparkles around an object. */
export function sparkleShell(n, R = 1.25) {
  const GA = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: n }, (_, i) => { const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(1 - y * y), t = GA * i; return [Math.cos(t) * r * R, y * R * 0.8, Math.sin(t) * r * R]; });
}
export { evenSubset };

// ---------- parts that move on their own ----------
/** One ring as a torus (three strands around the tube). */
export function torusRing(n, R = 1, tube = 0.12) {
  const strands = 3, around = Math.ceil(n / strands);
  return Array.from({ length: n }, (_, i) => { const u = (Math.floor(i / strands) / around) * TAU, v = ((i % strands) / strands) * TAU, r = R + tube * Math.cos(v); return [r * Math.cos(u), r * Math.sin(u), tube * Math.sin(v)]; });
}
/** Clock rim and ticks without hands, as a 3D body. */
export function clockRim(n, depth) {
  if (!depth) return clockDial(n);
  const [outer,inner,ticks]=share(n,[6.3,5.6,2.4]);
  const lengths=Array.from({length:12},(_,i)=>i%3===0 ? 1.65 : 1);
  const counts=share(ticks,lengths);
  const marks=counts.flatMap((m,i)=>{
    const a=TAU*i/12;
    return Array.from({length:m},(_,j)=>{
      const r=0.828-0.108*lengths[i]*(j+0.5)/m;
      return [Math.sin(a)*r,Math.cos(a)*r,depth/2];
    });
  });
  return [...flat(sampleOutline([circle(0,0,1,160)],outer),-depth/2),
    ...flat(sampleOutline([circle(0,0,0.897,160)],inner),depth*0.36),...marks];
}
// Two separate shafts. The long needle passes through the hollow hour hand
// at midnight. A short counterweight extends below the common pivot.
export const CLOCK_SHARES = [14,0.81,0.85];
export const clockHands = (mh,hh,depth=0.3) => [
  ...Array.from({length:mh},(_,j)=>[0,-0.119+0.735*j/Math.max(1,mh-1),depth/2+0.08]),
  ...sampleOutline([poly([0,0.041],[-0.077,0.235],[0,0.413],[0.077,0.235])],hh)
    .map(([x,y])=>[x,y,depth/2+0.026]),
];
/** A clock hand pointing at twelve, n drones from the centre outwards; turned by the live motion. */
export const hand = (n, length, z = 0) => Array.from({ length: n }, (_, i) => [0, (length * (i + 0.5)) / n, z]);

// ---------- Berlin: Fernsehturm and Brandenburger Tor ----------
const towerProfile = [[0.09, -0.95], [0.075, -0.4], [0.06, 0.2], [0.13, 0.25], [0.2, 0.33], [0.225, 0.42], [0.2, 0.51], [0.13, 0.59], [0.05, 0.63], [0.035, 0.68]];
export const TOWER_SPHERE = [0, 0.42, 0.225];
/** Berliner Fernsehturm, front view: shaft, sphere with its band, antenna. */
export function tower(n) {
  const shaft = [line([-0.09, -0.95], [-0.06, 0.24]), line([0.09, -0.95], [0.06, 0.24])];
  const paths = [...shaft, circle(0, 0.42, 0.225, 60), line([-0.225, 0.4], [0.225, 0.4]), line([-0.2, 0.47], [0.2, 0.47]), line([-0.05, 0.63], [-0.035, 0.7]), line([0.05, 0.63], [0.035, 0.7]), line([0, 0.7], [0, 1.25]), line([-0.15, -0.95], [0.15, -0.95])];
  return flat(sampleOutline(paths, n));
}
/** The tower as a 3D wireframe: six profile lines, rings around the sphere, the antenna. */
export function tower3d(n) {
  const M = 6, [body, rings, ant] = share(n, [5, 2.4, 1]);
  const per = share(body, Array(M).fill(1)), profile = line(...towerProfile.map(([r, y]) => [r, y]));
  const meridians = per.flatMap((m, k) => { const a = (k / M) * TAU; return sampleOutline([profile], m).map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]); });
  const lat = lathe([[0.16, 0.3], [0.215, 0.37], [0.225, 0.42], [0.215, 0.47], [0.16, 0.54]], rings);
  const antenna = Array.from({ length: ant }, (_, i) => [0, 0.7 + (0.55 * (i + 0.5)) / ant, 0]);
  return [...meridians, ...lat, ...antenna];
}
/** Radio waves around the sphere: three arcs open towards the ground. */
export const waves = (n) => flat(sampleOutline([0.42, 0.62, 0.82].map((r) => arc(0, 0.42, r, -0.5, Math.PI + 0.5, 30)), n));
/** Brandenburger Tor: six columns, entablature, attic and the quadriga on top. */
export function gatePaths() {
  const cols = [-0.9, -0.56, -0.2, 0.2, 0.56, 0.9].map((x) => line([x, -0.7], [x, 0.18]));
  const quadriga = [arc(-0.18, 0.62, 0.07, 0, Math.PI, 6), arc(-0.06, 0.64, 0.07, 0, Math.PI, 6), arc(0.06, 0.64, 0.07, 0, Math.PI, 6), arc(0.18, 0.62, 0.07, 0, Math.PI, 6), line([0, 0.6], [0, 0.86]), circle(0, 0.9, 0.05, 10)];
  return [line([-1.05, -0.7], [1.05, -0.7]), ...cols, poly([-1.05, 0.18], [1.05, 0.18], [1.05, 0.38], [-1.05, 0.38]), poly([-0.45, 0.38], [0.45, 0.38], [0.45, 0.56], [-0.45, 0.56]), ...quadriga];
}
export const gate3d = (n) => extrudePaths(gatePaths(), n, 0.35);

// ---------- Launch: rocket to the moon ----------
/** The moon: a disc rim and three craters. */
export const moon = (n, cx, cy, r) => flat(sampleOutline([circle(cx, cy, r, 80), circle(cx - r * 0.35, cy + r * 0.25, r * 0.18, 20), circle(cx + r * 0.3, cy - r * 0.15, r * 0.24, 24), circle(cx - r * 0.1, cy - r * 0.5, r * 0.12, 16)], n));

// ---------- Hochzeit: heart with Amor's arrow ----------
/** Amor's arrow from (x0, y0) (head) to (x1, y1) (fletching), as one line of drones with head and feathers. */
export function arrowPaths(x0, y0, x1, y1) {
  const a = Math.atan2(y1 - y0, x1 - x0), c = Math.cos(a), s2 = Math.sin(a), at = (u, v) => [x0 + c * u - s2 * v, y0 + s2 * u + c * v];
  const L = Math.hypot(x1 - x0, y1 - y0);
  return [line(at(0, 0), at(L, 0)), poly(at(0, 0), at(0.14, 0.07), at(0.14, -0.07)), ...[0, 0.08].flatMap((d) => [line(at(L - 0.12 - d, 0), at(L - d, 0.08)), line(at(L - 0.12 - d, 0), at(L - d, -0.08))])];
}
export { inside };

// ---------- Silvester: champagne ----------
const bottleProfile = [[0.17, -0.62], [0.18, -0.55], [0.18, 0.08], [0.15, 0.2], [0.08, 0.3], [0.055, 0.38], [0.055, 0.52], [0.065, 0.56]];
/** Champagne bottle as a 3D wireframe (six profile lines, two rings), standing upright, neck top at y ≈ 0.56. */
export function bottle3d(n) {
  const M = 6, [body, rings] = share(n, [5, 1.4]), per = share(body, Array(M).fill(1)), profile = line(...bottleProfile.map(([r, y]) => [r, y]));
  const meridians = per.flatMap((m, k) => { const a = (k / M) * TAU; return sampleOutline([profile], m).map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]); });
  return [...meridians, ...lathe([[0.18, -0.35], [0.18, 0.02], [0.06, 0.45]], rings)];
}
/** The cork: a small mushroom shape around its centre. */
export const cork = (n) => lathe([[0.04, -0.05], [0.05, 0.0], [0.07, 0.04], [0.05, 0.08]], n);

// ---------- Hochzeit: hand, engagement ring, flutes ----------
/** One finger as an open outline (right side up, round tip, left side down), base centre (cx, cy), tilt a. */
function finger(cx, cy, w, len, a) {
  const d = [Math.sin(a), Math.cos(a)], nrm = [Math.cos(a), -Math.sin(a)], h = w / 2, top = [cx + d[0] * (len - h), cy + d[1] * (len - h)];
  const pts = [[cx + nrm[0] * h, cy + nrm[1] * h], [top[0] + nrm[0] * h, top[1] + nrm[1] * h]];
  for (let i = 1; i < 12; i++) { const u = (i / 12) * Math.PI, c = Math.cos(u), s = Math.sin(u); pts.push([top[0] + (nrm[0] * c + d[0] * s) * h, top[1] + (nrm[1] * c + d[1] * s) * h]); }
  pts.push([top[0] - nrm[0] * h, top[1] - nrm[1] * h], [cx - nrm[0] * h, cy - nrm[1] * h]);
  return pts;
}
/** Fingers of the hand: [base x, width, length, tilt]; index, middle, ring, little finger from the left. */
export const FINGERS = [[-0.33, 0.19, 0.62, -0.1], [-0.11, 0.2, 0.74, -0.03], [0.11, 0.19, 0.68, 0.04], [0.31, 0.16, 0.52, 0.13]];
const FINGER_BASE = 0.05;
/** A raised open hand, palm towards the audience, thumb on the left: one outline from the wrist around to the wrist. */
export function handPath() {
  const pts = [[0.3, -0.95], [0.38, -0.6], [0.41, -0.25], [0.4, -0.02]];
  for (let k = FINGERS.length - 1; k >= 0; k--) { const [x, w, len, a] = FINGERS[k]; pts.push(...finger(x, FINGER_BASE, w, len, a)); }
  pts.push([-0.43, 0.0], [-0.44, -0.16]);
  // the thumb, pointing up and out to the left: out along its inner side, back along its outer side
  pts.push(...finger(-0.53, -0.44, 0.21, 0.5, -0.8), [-0.44, -0.66], [-0.34, -0.82], [-0.3, -0.95]);
  return line(...pts);
}
/** Where the ring sits on the ring finger: centre, finger direction and half width. */
export function ringSeat(up = 0.2) { const [x, w, , a] = FINGERS[2]; return { c: [x + Math.sin(a) * up, FINGER_BASE + Math.cos(a) * up], d: [Math.sin(a), Math.cos(a)], h: w / 2 }; }
export const hand3d = (n) => extrudePaths([handPath()], n, 0.16);
export const hand2d = (n) => flat(sampleOutline([handPath()], n));
/** Engagement ring: a band (circle in the picture plane, radius R) and a stone on top; returns [band, stone]. */
export function engagementRing(n, R = 0.5) {
  const [band, stone] = share(n, [4, 1]), out = [];
  for (let i = 0; i < band; i++) { const a = (i / band) * TAU, layer = i % 2 ? 0.045 : -0.045; out.push([Math.sin(a) * R, Math.cos(a) * R, layer]); }
  // the stone: a small brilliant sitting on the band, front and back layer
  const k = R / 0.5, gem = poly([0, R + 0.02 * k], [0.12 * k, R + 0.13 * k], [0.07 * k, R + 0.2 * k], [-0.07 * k, R + 0.2 * k], [-0.12 * k, R + 0.13 * k]);
  const [front, back] = share(stone, [1, 1]);
  out.push(...flat(sampleOutline([gem], front), 0.05 * k), ...flat(sampleOutline([gem], back), -0.05 * k));
  return [out.slice(0, band), out.slice(band)];
}
const fluteProfile = [[0.22, -0.8], [0.04, -0.76], [0.025, -0.68], [0.025, -0.28], [0.1, -0.22], [0.15, 0.0], [0.165, 0.3], [0.16, 0.55]];
/** Champagne flute outline (2D), foot at y = −0.8, rim at y = 0.55. */
export const flutePath = () => line(...fluteProfile.slice().reverse().map(([r, y]) => [-r, y]), ...fluteProfile.map(([r, y]) => [r, y]));
export const flute2d = (n) => flat(sampleOutline([flutePath()], n));
/** Champagne flute as a wireframe (six profile lines and the rim). */
export function flute3d(n) {
  const M = 6, [body, rim] = share(n, [5, 1]), per = share(body, Array(M).fill(1)), profile = line(...fluteProfile.map(([r, y]) => [r, y]));
  const meridians = per.flatMap((m, k) => { const a = (k / M) * TAU; return sampleOutline([profile], m).map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]); });
  return [...meridians, ...lathe([[0.16, 0.55]], rim)];
}
/** Bubbles inside a flute: columns of points in the bowl (the light rises along them). */
export const bubbles = (n) => Array.from({ length: n }, (_, i) => { const c = i % 3, k = Math.floor(i / 3), per = Math.ceil((n - c) / 3); return [(c - 1) * 0.06, -0.18 + (0.68 * (k + 0.5)) / per, (c - 1) * 0.03]; });

// ---------- Jubiläum: trophy ----------
const trophyProfile = [[0.32, -0.92], [0.3, -0.82], [0.1, -0.76], [0.06, -0.5], [0.12, -0.42], [0.07, -0.32], [0.18, -0.2], [0.34, 0.05], [0.42, 0.35], [0.45, 0.62]];
const trophyHandles = [1, -1].map((s) => line([s * 0.43, 0.52], [s * 0.62, 0.55], [s * 0.7, 0.42], [s * 0.64, 0.24], [s * 0.48, 0.12], [s * 0.36, 0.06]));
export const trophyPath = () => line(...trophyProfile.slice().reverse().map(([r, y]) => [-r, y]), ...trophyProfile.map(([r, y]) => [r, y]));
export const trophy2d = (n) => flat(sampleOutline([trophyPath(), ...trophyHandles, line([-0.45, 0.62], [0.45, 0.62])], n));
/** Trophy as a wireframe (eight profile lines, rim ring) with both handles; upTo cuts it at a height (it grows). */
export function trophy3d(n, upTo = 1) {
  const M = 8, [body, rim, handles] = share(n, [6, 1.2, 1.4]), per = share(body, Array(M).fill(1)), prof = trophyProfile.filter(([, y]) => y <= upTo - 0.38 || upTo >= 1);
  const profile = line(...prof.map(([r, y]) => [r, y]));
  const meridians = per.flatMap((m, k) => { const a = (k / M) * TAU + 0.2; return sampleOutline([profile], m).map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]); });
  const top = prof[prof.length - 1];
  return [...meridians, ...lathe([[top[0], top[1]]], rim), ...flat(sampleOutline(upTo >= 1 ? trophyHandles : [line([-0.3, -0.85], [0.3, -0.85])], handles))];
}

// ---------- Launch: light bulb ----------
const bulbProfile = [[0.12, -0.82], [0.13, -0.6], [0.15, -0.45], [0.3, -0.18], [0.42, 0.12], [0.45, 0.36], [0.38, 0.6], [0.22, 0.76], [0.0, 0.81]];
export const bulbPath = () => line(...bulbProfile.slice().reverse().map(([r, y]) => [-r, y]), ...bulbProfile.map(([r, y]) => [r, y]));
const thread = line(...Array.from({ length: 9 }, (_, i) => [i % 2 ? 0.13 : -0.13, -0.8 + i * 0.04]));
/** The filament: two posts and a zigzag coil, in the middle of the bulb. */
export const filamentPath = () => line([-0.08, -0.42], [-0.08, 0.02], ...Array.from({ length: 7 }, (_, i) => [-0.08 + (i * 0.16) / 6, i % 2 ? 0.1 : 0.02]), [0.08, -0.42]);
export const bulb2d = (n) => { const [g, f] = share(n, [4, 1.2]); return [...flat(sampleOutline([bulbPath(), thread], g)), ...flat(sampleOutline([filamentPath()], f))]; };
/** Bulb as a wireframe (six profile lines) plus the filament; returns [glass, filament]. */
export function bulb3d(n) {
  const [g, f] = share(n, [4, 1]), M = 6, per = share(g, Array(M).fill(1)), profile = line(...bulbProfile.map(([r, y]) => [r, y]));
  const glass = per.flatMap((m, k) => { const a = (k / M) * TAU; return sampleOutline([profile], m).map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]); });
  return [glass, flat(sampleOutline([filamentPath()], f))];
}

// ---------- Kultur: notes ----------
const head = (cx, cy) => ({ pts: Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * TAU, x = Math.cos(a) * 0.15, y = Math.sin(a) * 0.1; return [cx + x * 0.94 - y * 0.34, cy + x * 0.34 + y * 0.94]; }) });
/** Two beamed eighth notes (♫). */
export const notePaths = () => [head(-0.32, -0.5), head(0.38, -0.3), line([-0.18, -0.46], [-0.18, 0.5]), line([0.52, -0.26], [0.52, 0.7]), line([-0.18, 0.5], [0.52, 0.7]), line([-0.18, 0.38], [0.52, 0.58])];
/** One eighth note (♪) with its flag. */
export const notePath1 = () => [head(-0.05, -0.45), line([0.09, -0.41], [0.09, 0.6]), line([0.09, 0.6], [0.2, 0.45], [0.32, 0.3], [0.3, 0.12])];
export const notes2d = (n) => flat(sampleOutline(notePaths(), n));
export const notes3d = (n) => extrudePaths(notePaths(), n, 0.2);

// ---------- Silvester: four-leaf clover ----------
const leaf = (rot) => { const pts = Array.from({ length: 60 }, (_, i) => { const t = (i / 60) * TAU, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); return [x / 40, (y + 17) / 40]; }); return { pts: pts.map(([x, y]) => [x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)]) }; };
/** Leaves of the clover (heart-shaped, tips in the middle) and the stem, as separate paths. */
export const cloverLeaves = (k = 4) => Array.from({ length: k }, (_, i) => leaf((i * TAU) / k));
/** The stem, leaving the middle in direction a (radians) with a slight bend. */
export const cloverStem = (a = -Math.PI / 4) => line(...Array.from({ length: 5 }, (_, i) => { const r = 0.05 + i * 0.22, b = a - 0.15 * (i / 4); return [Math.cos(b) * r, Math.sin(b) * r]; }));
export const clover2d = (n) => flat(sampleOutline([...cloverLeaves(), cloverStem()], n));
// Cupped leaflets. A recessed midrib fans into side veins as the blade widens.
// Leave a narrow gutter between leaflets all the way to the common node.
export function clover3d(n, k = 4) {
  const stem = cloverStem(k===4 ? -Math.PI/4 : -Math.PI/2);
  const lines = [line(...stem.pts.map(([x,y],j)=>[x,y,-0.075*j]))];
  for(let i=0;i<k;i++) {
    const a=TAU*i/k, c=Math.cos(a), s=Math.sin(a);
    const point=(x,r)=>[x*c-r*s,x*s+r*c,
      r*(0.22+0.13*Math.sin(2*a+0.43))+0.12*Math.sin(r*3.9)+0.98*x*x-0.09*x];
    const outline=leaf(0).pts.map(([x,y])=>point(x*0.81,0.067+y*1.14));
    lines.push({pts:outline,closed:true});
    const vein = Array.from({length:11},(_,j)=>point(0,0.163+0.046*j));
    lines.push(line(...vein));
    if(n>=180) for(const side of [-1,1]) {
      lines.push(line(point(0.056*side,0.423),point(0.138*side,0.534),point(0.209*side,0.674)));
    }
  }
  return sample3d(lines,n);
}
/** A short melody: five staff lines and five notes (head and stem); returns { staff, notes: [pts per note] }. */
export function melody(n) {
  const [st, nt] = share(n, [2, 3]), per = share(nt, Array(5).fill(1)), ys = [-0.5, -0.2, 0.1, -0.1, 0.2];
  const staff = flat(sampleOutline([0, 1, 2, 3, 4].map((k) => line([-1.3, -0.5 + k * 0.2], [1.3, -0.5 + k * 0.2])), st));
  const notes = ys.map((y, k) => { const x = -1.0 + k * 0.5; return flat(sampleOutline([head(x, y), line([x + 0.14, y + 0.05], [x + 0.14, y + 0.62])], per[k])); });
  return { staff, notes };
}
export const MELODY_X = [-1.0, -0.5, 0, 0.5, 1.0];
/** Only the glass of the bulb (six profile lines). */
export function bulbGlass(n) { const M = 6, per = share(n, Array(M).fill(1)), profile = line(...bulbProfile.map(([r, y]) => [r, y])); return per.flatMap((m, k) => { const a = (k / M) * TAU; return sampleOutline([profile], m).map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]); }); }
export const filament = (n) => flat(sampleOutline([filamentPath()], n));

// ---------- tenth version: bodies that read as bodies ----------
// Real shows draw a 3D object as a few bold rings and silhouettes, not as a dense point cloud (a sphere covered evenly
// in points reads as noise). The builders below give every body a readable skeleton.
/** n points spread by length along 3D polylines [[x, y, z], …] (open unless closed: true). */
export function sample3d(lines, n) {
  const segs = [];
  for (const { pts, closed = false } of lines) {
    const m = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; segs.push([a, b, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])]); }
  }
  const total = segs.reduce((s, g) => s + g[2], 0), step = total / n, out = [];
  let seg = 0, along = 0;
  for (let k = 0; k < n; k++) {
    const d = (k + 0.5) * step;
    while (seg < segs.length - 1 && d - along > segs[seg][2]) { along += segs[seg][2]; seg++; }
    const [a, b, len] = segs[seg], u = len ? Math.min(1, (d - along) / len) : 0;
    out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]);
  }
  return out;
}
/** A horizontal ring (circle in the xz plane) of radius r at height y, as a closed 3D polyline. */
const hoop = (r, y, k = 24, phase = 0) => ({ pts: Array.from({ length: k }, (_, i) => { const a = (i / k) * TAU + phase; return [Math.cos(a) * r, y, Math.sin(a) * r]; }), closed: true });
/** A vertical ring (circle in the xy plane) around (cx, cy) with the given depth. */
const halo = (r, cx = 0, cy = 0, z = 0, k = 36) => ({ pts: Array.from({ length: k }, (_, i) => { const a = (i / k) * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]; }), closed: true });

/**
 * Brilliant-cut diamond, point down: octagonal table, 16-sided girdle, crown facets table→girdle, pavilion facets
 * girdle→culet. Girdle radius 0.55·s, total height ≈ 0.72·s, girdle at y = 0.
 */
export function brilliant(n, s = 1) {
  const G = 16, T = 8, g = 0.55 * s, t = 0.3 * s, crown = 0.22 * s, pav = 0.5 * s;
  const girdle = Array.from({ length: G }, (_, i) => { const a = (i / G) * TAU + TAU / 32; return [Math.cos(a) * g, 0, Math.sin(a) * g]; });
  const table = Array.from({ length: T }, (_, i) => { const a = (i / T) * TAU + TAU / 32; return [Math.cos(a) * t, crown, Math.sin(a) * t]; });
  const lines = [{ pts: girdle, closed: true }, { pts: table, closed: true }];
  for (let i = 0; i < T; i++) { lines.push({ pts: [table[i], girdle[i * 2]] }); lines.push({ pts: [girdle[i * 2 + 1], [0, -pav, 0]] }); }
  return sample3d(lines, n);
}
/** The band of a ring: a torus in the xy plane, three strands around the tube. */
export const band = (n, R, tube = R * 0.09) => torusRing(n, R, tube);
/**
 * Solitaire engagement ring in the picture plane: a torus band of radius R and a brilliant on top, its girdle resting
 * on the band. Returns [band, stone]; the stone takes about a quarter of n (at least 24 drones).
 */
export function solitaire(n, R = 0.8) {
  const stone = Math.max(24, Math.round(n * 0.26)), s = R * 0.5;
  const gem = brilliant(stone, s).map(([x, y, z]) => [x, y + R + 0.5 * s * 0.92, z]); // culet sits just inside the band
  return [band(n - stone, R), gem];
}
/** A globe the way shows draw a sphere: its outline circle facing the audience, the equator as a tilted hoop, and two
 * meridians (the second half of the points), which the scene turns inside the outline. Radius R around (cx, cy, 0). */
export function globe(n, R = 0.55, cx = 0, cy = 0) {
  const [stat, mer] = share(n, [1, 1]);
  const still = sample3d([halo(R, 0, 0, 0, 48), hoop(R * 0.98, 0, 36)], stat);
  const meridians = sample3d([0, Math.PI / 2].map((a) => ({ pts: Array.from({ length: 36 }, (_, i) => { const b = (i / 36) * TAU; return [Math.cos(a) * Math.cos(b) * R, Math.sin(b) * R, Math.sin(a) * Math.cos(b) * R]; }), closed: true })), mer);
  return [...still, ...meridians].map(([x, y, z]) => [x + cx, y + cy, z]);
}
/**
 * A rocket as a body: the silhouette in two planes (seen from any side it keeps its outline), three hoops, a window
 * ring and four fins. Nose at y = 1, nozzle at y ≈ −0.62, radius 0.2. Returns exactly n points.
 */
export function rocketSolid(n, planes = 2) {
  const prof = [[0, 1], [0.07, 0.9], [0.13, 0.76], [0.175, 0.58], [0.2, 0.36], [0.2, 0.0], [0.2, -0.32], [0.18, -0.5], [0.12, -0.62]];
  const side = (ax, az) => ({ pts: [...prof.map(([r, y]) => [r * ax, y, r * az]), ...prof.slice().reverse().map(([r, y]) => [-r * ax, y, -r * az])] });
  const fin = (a) => { const c = Math.cos(a), s = Math.sin(a); return { pts: [[0.2 * c, -0.26, 0.2 * s], [0.46 * c, -0.66, 0.46 * s], [0.2 * c, -0.56, 0.2 * s]] }; };
  // one plane: the silhouette facing the audience with two fins at its sides (a picture that turns in the picture
  // plane); two planes: a body that can turn about its axis
  const fins = planes === 1 ? [fin(0), fin(Math.PI)] : [fin(TAU / 8), fin(3 * TAU / 8), fin(5 * TAU / 8), fin(7 * TAU / 8)];
  const lines = [side(1, 0), ...(planes === 1 ? [] : [side(0, 1)]), hoop(0.2, 0.3, 20), hoop(0.2, -0.05, 20), hoop(0.2, -0.4, 20), { pts: Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return [Math.cos(a) * 0.075, 0.5 + Math.sin(a) * 0.075, 0.19]; }), closed: true }, ...fins];
  return sample3d(lines, n);
}
/** The launch pad: a ground line and a gantry tower beside the rocket with rungs towards it. Rocket axis at x = 0. */
export function launchPad(n, ground = -0.72, top = 0.55, gx = 0.42) {
  const lines = [{ pts: [[-1.25, ground, 0], [1.1, ground, 0]] }, { pts: [[gx, ground, 0], [gx, top, 0]] }, { pts: [[gx + 0.12, ground, 0], [gx + 0.12, top, 0]] }];
  for (let k = 0; k < 5; k++) { const y = ground + 0.22 + k * 0.24; lines.push({ pts: [[0.21, y, 0], [gx, y, 0]] }); lines.push({ pts: [[gx, y, 0], [gx + 0.12, y - 0.1, 0]] }); }
  return sample3d(lines, n);
}
/** The moon as a horizon: a wide arc at the bottom of the picture with three craters on it. */
export function moonHorizon(n, cy = -2.55, R = 2.1) {
  const arc = { pts: Array.from({ length: 48 }, (_, i) => { const a = Math.PI * (0.3 + 0.4 * (i / 47)); return [Math.cos(a) * R, cy + Math.sin(a) * R, 0]; }) };
  const crater = (a, w, h) => { const cx = Math.cos(a) * R, cyy = cy + Math.sin(a) * R; return { pts: Array.from({ length: 14 }, (_, i) => { const b = (i / 14) * TAU; return [cx + Math.cos(b) * w, cyy - 0.02 + Math.sin(b) * h, 0]; }), closed: true }; };
  return sample3d([arc, crater(Math.PI * 0.4, 0.17, 0.06), crater(Math.PI * 0.62, 0.2, 0.07)], n);
}
/** A flag on a pole with a star in it; pole foot at (x, y). Returns [pole, cloth] so the cloth can wave. */
export function flagStar(n, x = 0, y = 0, h = 0.9, w = 0.5) {
  const pole = Math.round(n * 0.3), top = y + h, cloth = { pts: [[x, top, 0], [x + w, top - 0.03, 0], [x + w, top - 0.33, 0], [x, top - 0.36, 0]], closed: true };
  const starPts = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, r = i % 2 ? 0.045 : 0.1; return [x + w / 2 + Math.sin(a) * r, top - 0.18 + Math.cos(a) * r, 0]; });
  return [sample3d([{ pts: [[x, y, 0], [x, top, 0]] }], pole), sample3d([cloth, { pts: starPts, closed: true }], n - pole)];
}
/** Scattered stars across a box, deterministic, with a little depth. */
export function starField(n, x0 = -1.4, x1 = 1.4, y0 = -0.9, y1 = 1.0, seed = 3) {
  const out = []; let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) out.push([x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), (rnd() - 0.5) * 0.5]);
  return out;
}
/** Two interlocked tori in 3D (one in the picture plane, one turned through it), centres ±dx. Returns [a, b]. */
export function torusLink(n, R = 0.55, dx = 0.42, tube = 0.06) {
  const [na, nb] = share(n, [1, 1]);
  return [torusRing(na, R, tube).map(([x, y, z]) => [x - dx, y, z]), torusRing(nb, R, tube).map(([x, y, z]) => [x + dx, z, y])];
}
