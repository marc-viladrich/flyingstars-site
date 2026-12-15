import { posedBeat } from '../contour.js';
import { WAVE_COUNT } from '../formation-budgets.js';

const { sin, cos, exp, PI } = Math;
const bell = x => exp(-x*x);
const threads = 12;
const pearl = [255, 249, 218], honey = [255, 161, 67];

// Each thread follows a different section of one folded sheet. Sample along
// its arc so the steepest parts of a crest retain their dotted contour.
function strand(u, v) {
  const x = 2*u-1;
  const envelope = 0.37 + 0.63*sin(PI*u);
  const a = 5.15*x + 0.3 + 0.46*sin(2.8*x - 0.6);
  const fan = 0.345 + 0.095*cos(2*a - 0.64);
  return [
    1.37*x + 0.024*v*cos(PI*x),
    envelope * (0.43*cos(a - 0.155*v) + fan*v - 0.087*sin(a + 1.9*v)) + 0.21*x,
    0.34*v*cos(a - 0.45) + 0.21*sin(a - 0.7),
  ];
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
      arc.push(arc[i-1] + Math.hypot(...p.map((x,j) => x-previous[j])));
      previous = p;
    }
    let i = 1;
    for (let j = 0; j < samples; j++) {
      const d = arc.at(-1)*(j + 0.24*(k%2))/(samples-0.75);
      while (arc[i] < d) i++;
      const u = (i-1 + (d-arc[i-1])/(arc[i]-arc[i-1]))/320;
      const p = strand(u,v);
      const tint = 0.5 + 0.5*cos(5.5*u - 1.65*v - 0.5);
      const edge = Math.abs(v)**5;
      pts.push([...p, 60 + 119*tint + 46*edge, 82 + 145*(1-tint) + 26*edge, 255]);
      phases.push({ u, v, edge, phase: 5.2*u - 1.2*v, delay: u + 0.1*v + 0.044*sin(5*u - 2*v) });
    }
  }

  // The travelling light leads the slower rise of the fabric. One full
  // breathing cycle returns every thread to its starting pose.
  const life = 12;
  return { beats: [posedBeat({
    pts, drones: pts.length, caption, shimmer: false,
    live(p, j, t, o) {
      const { u, v, edge, phase, delay } = phases[j];
      const time = t*2*PI/life;
      const d = t/life * 1.44 - 0.22 - delay;
      const crest = bell(d/0.058), glow = bell((d-0.065)/0.122);
      const drift = time - phase;
      o[0] += 0.024*sin(drift + v);
      o[1] += 0.055*cos(drift) + 0.033*glow;
      o[2] += 0.052*sin(drift);
      o[3] = 0.51 + 0.22*edge + 0.14*sin(PI*u) + 0.12*cos(drift+v) + 0.32*crest;
      for (let k = 0; k < 3; k++) {
        const c = p[3+k] + (honey[k]-p[3+k])*glow*0.91;
        o[4+k] = c + (pearl[k]-c)*crest;
      }
    },
  }, life)] };
}
export const builders = { lightWave };
