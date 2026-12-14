// Sample each level independently by arc length. Nested contours follow a
// convex surface. The two sides of each cusp always use the same path.
import { arc3 } from './contour.js';
import { share } from '../show-motion.js';
import { sample3d } from '../show-shapes.js';

const side = [...arc3([0,0.48,0],[0.33,1.13,0],[1,0.88,0],[1,0.32,0]),
  ...arc3([1,0.32,0],[1,-0.13,0],[0.41,-0.49,0],[0,-0.91,0]).slice(1)];
const profile = { pts:[...side,...side.slice(1,-1).reverse().map(([x,y,z])=>[-x,y,z])],closed:true };
export function heartLines(n, rows = Math.max(2,Math.min(6,Math.round(n/76)))) {
  const scales=Array.from({length:rows},(_,i)=>1-0.79*i/rows);
  return share(n,scales).flatMap((count,i)=>{
    const s=scales[i], z=0.42*Math.sqrt(1-s*s);
    return sample3d([profile],count).map(([x,y])=>[x*s, y*s+0.035, z]);
  });
}

// A pen stroke follows chained cubic curves. Each join occurs once, including
// the very small curves that turn a feather or the beak back on itself.
function pen(start, ...knots) {
  const pts = [start];
  for (let i = 0; i < knots.length; i += 3)
    pts.push(...arc3(pts.at(-1), knots[i], knots[i+1], knots[i+2]).slice(1));
  return { pts };
}

// Draw one swan from the inside of its beak, around its breast and out to
// the tail. The folded wing is a heart in its own right. The curved necks
// leave an additional, unlit heart between the birds when they bow.
export function swan(n) {
  const body = pen([0.143,0.64,0],
    [0.26,0.71,0.02],[0.42,0.69,0.045],[0.39,0.53,0.06],
    [0.36,0.33,0.09],[0.07,0.21,0.04],[0.07,-0.1,0],
    [0.07,-0.55,-0.02],[0.98,-0.54,-0.22],[1.51,-0.31,-0.15],
    [1.73,-0.21,-0.08],[1.82,-0.11,0],[1.93,0.08,0],
    [1.74,0,0],[1.58,-0.08,0],[1.48,-0.09,0]);
  const crown = pen([0.14,0.78,0],
    [0.23,1.03,-0.07],[0.64,0.9,-0.06],[0.61,0.57,0],
    [0.59,0.32,0.02],[0.29,0.12,0.09],[0.39,-0.055,0.17],
    [0.43,-0.12,0.22],[0.52,-0.12,0.23],[0.58,-0.1,0.23]);
  const wing = pen([1.06,0.21,0.32],
    [0.87,0.57,0.23],[0.46,0.35,0.21],[0.61,-0.01,0.23],
    [0.70,-0.2,0.34],[0.98,-0.28,0.36],[1.1,-0.37,0.24],
    [1.27,-0.2,0.26],[1.61,0,0.14],[1.64,0.38,0.03],
    [1.42,0.28,0.12],[1.22,0.53,0.23],[1.06,0.21,0.32]);
  const plumes = [
    pen([0.74,0.09,0.31],[0.93,-0.07,0.44],[1.29,-0.02,0.34],[1.48,0.23,0.17]),
    pen([0.82,-0.08,0.34],[0.98,-0.16,0.45],[1.2,-0.14,0.39],[1.31,-0.06,0.25]),
  ];
  const bill = { pts: [[0.14,0.78,0],[0.003,0.57,0],[0.143,0.64,0],[0.14,0.78,0]] };
  const [outline, feathers, beak] = share(n - 1, [5.1, n >= 140 ? 4.7 : 4.15, 0.53]);
  return [
    ...sample3d([body,crown], outline),
    ...sample3d([wing,...plumes.slice(0,n >= 140 ? 2 : 1)], feathers),
    ...sample3d([bill], beak), [0.231,0.776,0.084],
  ];
}

// Each primary sweeps back from a different point on the edge of the heart.
// The shorter feathers sit further forward so the wing folds around the heart.
export function pinions(n) {
  const rows = n < 104 ? 3 : 4;
  const lines = [];
  for (let i = 0; i < rows; i++) {
    const u = i / (rows - 1), y = 0.29 - 0.72*u, x = 1.08 - 0.39*u*u;
    const z = 0.09 - 0.4*u;
    const tip = [2.26 - 0.78*u, 1.08 - 1.34*u, -0.57 + 0.43*u];
    lines.push(pen([x,y,z],
      [x+0.18,y+0.24,z],[tip[0]-0.45,tip[1]-0.48,tip[2]],tip,
      [tip[0]-0.015,tip[1]-0.36,tip[2]+0.05],[x+0.43,y-0.09,z],[x+0.06,y-0.16,z+0.05]));
  }
  return sample3d(lines,n);
}
