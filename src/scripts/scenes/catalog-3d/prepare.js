import { lightRank } from '../../show-motion.js';
import { bodyBuilder } from './load.js';
import { packPoints } from '../point-buffer.js';

export async function bodyGeometry(key, n, tier) {
  const builder = await bodyBuilder(key)();
  const plan = builder.plan(n, tier), shape = plan.geometry();
  const { pts: built, live, fitTimes = [0, 2, 4, 6, 8, 10] } = plan.animate(shape);
  const pose = (p, j, t) => {
    const out = [p[0], p[1], p[2], 1];
    live(p, j, t, out);
    return out;
  };
  const pts = built.map((p, j) => [...pose(p, j, 0).slice(0, 3), p[3], p[4], p[5]]);
  const fit = fitTimes.flatMap((t) => built.map((p, j) => pose(p, j, t).slice(0, 3)));
  return {
    shape: { pts: packPoints(shape.pts, 3), tags: shape.tags },
    pts: packPoints(pts, 6),
    fit: packPoints(fit, 3),
    order: tier === '3D+' ? lightRank(pts) : null,
  };
}
