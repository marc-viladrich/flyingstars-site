// Fixed material coordinates. These curves are sampled by the scene's arc-length sampler
// once, before posing. A dot never changes strand when two curves cross in projection.
export function arc3(a, b, c, d, steps = 20) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, r = 1 - t;
    return a.map((v, k) => r ** 3 * v + 3 * r * t * (r * b[k] + t * c[k]) + t ** 3 * d[k]);
  });
}

// Short power stroke and a longer recovery. Tip lag is measured along the wing,
// independent of tessellation. Keep the angular velocity continuous at turnaround.
export function stroke(phase, span, delay = 0.65) {
  const p = phase - delay * span * span;
  return Math.sin(p - 0.18 * Math.sin(p));
}

// Arrival positions and the motion envelope come from the same material
// points as the animation. In particular, padding with dark reserve drones
// must not freeze the fit at the first pose. Keep only the outer points.
export function posedBeat(beat, hold) {
  const local = beat.pts;
  const live = (_, j, t, o) => {
    const p = local[j];
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    beat.live(p, j, t, o);
  };
  const pts = [], fitPts = [], o = [0, 0, 0, 1];
  for (let frame = 0; frame <= 18; frame++) {
    const limits = new Array(6).fill(-Infinity), edge = new Array(6);
    for (let j = 0; j < local.length; j++) {
      o[3] = 1;
      live(null, j, hold * frame / 18, o);
      if (!frame) pts.push([...o.slice(0, 3), ...local[j].slice(3)]);
      if (o[3] <= 0.2) continue;
      for (let i = 0; i < 6; i++) {
        const value = o[i >> 1] * (i % 2 ? 1 : -1);
        if (value > limits[i]) { limits[i] = value; edge[i] = o.slice(0, 3); }
      }
    }
    fitPts.push(...edge.filter(Boolean));
  }
  return { ...beat, pts, hold, live, fitPts };
}
