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
  const heat = 0.5 + 0.5 * Math.cos(0.97 * time - 5.4 * r + (0.57 * x) / scale);
  o[3] = 0.86 + 0.15 * heat + 0.1 * (1 - r);
  return (0.32 + 0.68 * r) * (0.18 + 0.82 * heat);
}

// Only the flat catalogue drawing uses the pearl–amber–copper palette.
export function warmOrbit(o, time, cx, cy, scale) {
  const gold = orbit(o, time, cx, cy, scale);
  o[4] = 255;
  o[5] = 241 - 138 * gold;
  o[6] = 215 - 169 * Math.sqrt(gold);
}

// Keep the show's colour choreography independent of its blackouts and
// changes of position. Average around half-second anchors, weighting bright
// frames more heavily. During a dark interval keep the last lit hue.
export function galaxyColours({ K, FC, col, colFps }) {
  const step = Math.max(1, Math.round(colFps / 2));
  const last = Math.ceil((FC - 1) / step);
  const stride = 3 * K;
  const rgb = new Uint8ClampedArray((last + 1) * stride);
  for (let k = 0; k <= last; k++) {
    for (let j = 0; j < K; j++) {
      let red = 0, green = 0, blue = 0;
      for (let f = Math.max(0, k * step - step + 1); f < Math.min(FC, k * step + step); f++) {
        const c = col[f * K + j], weight = step - Math.abs(f - k * step);
        red += weight * (c >> 16 & 255);
        green += weight * (c >> 8 & 255);
        blue += weight * (c & 255);
      }
      const i = k * stride + 3 * j;
      const peak = Math.max(red, green, blue);
      if (peak) {
        rgb[i] = 255 * red / peak;
        rgb[i + 1] = 255 * green / peak;
        rgb[i + 2] = 255 * blue / peak;
      } else if (k) rgb.copyWithin(i, i - stride, i - stride + 3);
    }
  }
  return (time, j, o) => {
    const f = Math.min(last, Math.max(0, time * colFps / step));
    const k = Math.floor(f), u = f - k;
    const a = k * stride + 3 * j, b = k === last ? a : a + stride;
    for (let c = 0; c < 3; c++) o[4 + c] = rgb[a + c] + u * (rgb[b + c] - rgb[a + c]);
  };
}
