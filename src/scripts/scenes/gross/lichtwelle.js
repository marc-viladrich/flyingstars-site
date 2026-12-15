import { posedBeat } from '../contour.js';
import { WAVE_COUNT } from '../formation-budgets.js';

const { sin, cos, exp, PI } = Math;
const bell = x => exp(-x*x);
const threads = 12;
const violet = [178, 127, 255], pearl = [255, 249, 229], honey = [255, 172, 91];
const life = 12;

// A single inclined ribbon. The cross sections turn around the spine,
// with opposite edges trading places once in the centre of the image.
function strand(u, v) {
  const x = 2*u - 1;
  const envelope = 0.38 + 0.62*sin(PI*u);
  const a = 4.4*x - 0.17;
  const twist = 2.1*x + 1.25;
  const radius = 0.49*v*envelope;
  const y = 0.42*envelope*sin(a) + 0.19*x;
  const z = 0.27*cos(a);
  return [1.4*x - 0.09*v*cos(a), y + radius*cos(twist), z + radius*sin(twist), y, z];
}

function lightWave(n, caption) {
  const count = Math.min(n, WAVE_COUNT);
  const pts = [], phases = [];
  for (let k = 0; k < threads; k++) {
    const samples = Math.floor((k+1)*count/threads) - Math.floor(k*count/threads);
    const v = 2*k/(threads-1)-1;
    const arc = [0];
    let previous = strand(0, v);
    for (let i = 1; i <= 320; i++) {
      const p = strand(i/320, v);
      arc.push(arc[i-1] + Math.hypot(p[0]-previous[0], p[1]-previous[1], p[2]-previous[2]));
      previous = p;
    }
    let i = 1;
    for (let j = 0; j < samples; j++) {
      const d = arc.at(-1)*(j + 0.24*(k%2))/(samples-0.75);
      while (arc[i] < d) i++;
      const u = (i-1 + (d-arc[i-1])/(arc[i]-arc[i-1]))/320;
      const [x, y, z, cy, cz] = strand(u, v);
      const tint = 0.5 + 0.5*cos(3*u + 2.55*v);
      const edge = Math.abs(v)**4;
      pts.push([x, y, z, 63 + 99*tint + 38*edge, 88 + 133*(1-tint) + 21*edge, 255]);
      phases.push({ cy, cz, edge, delay: u + 0.064*v + 0.04*sin(5*u - 2*v) });
    }
  }

  // One broad swell passes through all twelve strands. Depth leads the
  // lift, so the crest rolls over and settles into a shallow trailing trough.
  let last, c, s;
  return { beats: [posedBeat({
    pts, drones: pts.length, caption, shimmer: false,
    live(p, j, t, o) {
      if (last !== t) {
        last = t;
        const angle = 0.52*(t/life - 0.5);
        c = cos(angle);
        s = sin(angle);
      }
      const { cy, cz, edge, delay } = phases[j];
      const y = p[1]-cy, z = p[2]-cz;
      const d = t/life * 1.54 - 0.27 - delay;
      const swell = bell(d/0.145), wake = bell((d-0.19)/0.123);
      o[1] = cy + y*c - z*s + 0.175*swell - 0.047*wake;
      o[2] = cz + y*s + z*c + 0.094*bell((d+0.07)/0.156);
      // The white-gold seam follows the crest, violet trails behind.
      const crest = bell(d/0.056), glow = bell((d-0.046)/0.104);
      o[3] = 0.45 + 0.105*edge + 0.24*(o[2]-cz) + 0.32*crest;
      for (let k = 0; k < 3; k++) {
        const base = p[3+k] + (violet[k]-p[3+k])*wake*0.63;
        const c = base + (honey[k]-base)*glow*0.91;
        o[4+k] = c + (pearl[k]-c)*crest;
      }
    },
  }, life)] };
}
export const builders = { lightWave };
