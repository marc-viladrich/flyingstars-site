// Tidal rotation in the disc plane. The second term is bounded: the rim
// trails the core during acceleration without winding the arms up over time.
export function orbit(o, time, cx = 0, cy = 0, scale = 1, direction = 1) {
  const x = o[0] - cx,
    y = o[1] - cy;
  const r = Math.min(1, Math.hypot(x, y) / scale);
  const phase = 0.72 * time - 2.45 * r;
  const lag = Math.sin(phase) - Math.sin(-2.45 * r);
  const theta = direction * (0.152 * time + (0.132 - 0.037 * r) * lag);
  const c = Math.cos(theta),
    s = Math.sin(theta);
  const radius = 1 + 0.022 * (Math.cos(phase) - Math.cos(2.45 * r));
  o[0] = cx + radius * (c * x - s * y);
  o[1] = cy + radius * (s * x + c * y);
  // A broad crest of light moves from pearl through amber to copper.
  const heat = 0.5 + 0.5 * Math.cos(0.97 * time - 5.4 * r + (0.57 * x) / scale);
  const gold = (0.32 + 0.68 * r) * (0.18 + 0.82 * heat);
  o[4] = 255;
  o[5] = 241 - 138 * gold;
  o[6] = 215 - 169 * Math.sqrt(gold);
  o[3] = 0.86 + 0.15 * heat + 0.1 * (1 - r);
}
