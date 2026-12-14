import { OPEN, ringCase, solitaire, slot, elevated, view } from './scenes/ring-case.js';
import { smooth } from './show-motion.js';

// Both clips use the same local origin, camera and drone order. In the reel
// the lift begins in a02 itself because the edit goes straight to the hand.
export function caseEffect(clip, short) {
  if (clip.id !== 'a02' && clip.id !== 'a03') return null;
  const n = Math.round(clip.K * 0.18);
  const ring = solitaire(n);
  const box = ringCase(clip.K - n);
  const colours = box.pose(0);
  const second = clip.id === 'a03';
  const p = [0, 0, 0, 1];
  return (time, out) => {
    const u = time / clip.duration;
    const angle = OPEN * (second ? 1 : smooth(u / (short ? 0.68 : 1)));
    const lift = second ? smooth(u) : short ? 0.79 * smooth((u - 0.56) / 0.44) : 0;
    const centre = view(slot.map((v, i) => v + (elevated[i] - v) * lift));
    const turn = 0.51 * lift;
    for (let j = 0; j < clip.K; j++) {
      const o = 6 * j;
      if (j < n) {
        const [x, y, z] = ring.pts[j];
        const stone = j >= ring.band;
        p[0] = centre[0] + x * Math.cos(turn) + z * Math.sin(turn);
        p[1] = centre[1] + y;
        p[3] = smooth((angle - 0.58) / 0.68) * smooth((p[1] + 0.045) / 0.064);
        out[o + 2] = stone ? 215 : 255;
        out[o + 3] = stone ? 245 : 198 + 31 * Math.cos((u + (second ? 1 : 0)) * 12 - 12 * x);
        out[o + 4] = stone ? 255 : 92;
      } else {
        const k = j - n;
        box.move(k, angle, p);
        const rgb = colours[k];
        out[o + 2] = rgb[3];
        out[o + 3] = rgb[4];
        out[o + 4] = rgb[5];
      }
      out[o] = 1.39 * p[0] + 0.043;
      out[o + 1] = 1.39 * (p[1] - 0.225);
      out[o + 5] = p[3];
    }
  };
}

// Generate the small control image at build time from the same lifted pose.
// One stroke per colour keeps the SVG small, even with 220 separate lights.
export function caseThumbnail(clip) {
  const out = new Float32Array(clip.K * 6);
  caseEffect(clip, true)(clip.duration * 0.92, out);
  const groups = new Map();
  for (let i = 0; i < out.length; i += 6) {
    if (out[i + 5] < 0.35) continue;
    const colour =
      out[i + 2] < 220 ? (out[i + 4] > 190 ? '#e5f7ff' : '#f64c78') : out[i + 4] > 130 ? '#ffbca4' : '#ffd584';
    const x = Math.round(120 + out[i] * 107),
      y = Math.round(120 - out[i + 1] * 107);
    groups.set(colour, (groups.get(colour) ?? '') + 'M' + x + ' ' + y + 'h0');
  }
  const paths = Array.from(groups, ([color, d]) => '<path stroke="' + color + '" d="' + d + '"/>').join('');
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" stroke-linecap="round"><rect width="240" height="240" fill="#0c0b0b"/><g stroke-width="9" opacity=".17">' +
    paths +
    '</g><g stroke-width="4.3">' +
    paths +
    '</g></svg>';
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
