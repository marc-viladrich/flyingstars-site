import { glint, roll, TAU } from '../show-motion.js';
import { sampleOutline } from '../show-geometry.js';

// Offene Striche mit gemeinsamen Endpunkten. Die Kurven werden erst nach dem
// Zeichnen nach Bogenlänge abgetastet, auch an den Verzweigungen nur ein Licht.
const white = [255, 255, 255];
const stroke = (pts, color = white, part = '') => ({ pts, color, part });
const arc = (a, c, b) => Array.from({ length: 25 }, (_, i) => {
  const u = i / 24;
  return a.map((v, k) => (1-u)**2*v + 2*u*(1-u)*c[k] + u*u*b[k]);
});

function outline(lines, limit) {
  const lengths = lines.map(({pts}) => pts.slice(1).reduce((sum, p, i) =>
    sum + Math.hypot(p[0]-pts[i][0], p[1]-pts[i][1]), 0));
  const size = lengths.reduce((a, b) => a+b, 0) / limit;
  let lo = size * .5, hi = size * 2, best = [];
  for (let pass = 0; pass < 12; pass++) {
    const gap = (lo + hi) / 2, placed = [];
    lines.forEach(({ pts, color, part }, i) => {
      const steps = Math.max(1, Math.round(lengths[i] / gap));
      const middle = sampleOutline([{pts, closed:false}], 2*steps);
      const inner = Array.from({length:steps-1}, (_,k) =>
        middle[2*k+1].map((v,axis) => (v+middle[2*k+2][axis])/2));
      for (const [x, y] of [pts[0], ...inner, pts.at(-1)]) {
        if (placed.some(({p}) => (p[0]-x)**2 + (p[1]-y)**2 < (.72*gap)**2)) continue;
        placed.push({p:[x, y, 0, ...color], part});
      }
    });
    if (placed.length > limit) lo = gap;
    else {
      hi = gap;
      if (placed.length > best.length) best = placed;
    }
  }
  return best;
}

function lounger() {
  const top = [-.21,.84], left = [-.82,.54], right = [.25,.25];
  const a = [-.46,.44], b = [-.09,.34];
  return [
    stroke(arc(left, [-.66,.94], top)), stroke(arc(top, [.24,.76], right)),
    stroke(arc(left, [-.62,.55], a)), stroke(arc(a, [-.25,.46], b)), stroke(arc(b, [.11,.36], right)),
    stroke(arc(top, [-.43,.74], a)), stroke(arc(top, [-.04,.63], b)),
    stroke([[-.27,.39],[-.44,-.28]]),
    stroke([[-.99,.18],[-.88,.23],[-.53,-.19],[.32,-.19],[.94,-.38],[.91,-.48],[.30,-.30],[-.59,-.30],[-.99,.18]]),
    stroke([[-.61,-.28],[-.76,-.60],[-.62,-.60],[-.46,-.30]]),
    stroke([[.45,-.34],[.57,-.60],[.72,-.60],[.61,-.39]]),
  ];
}

function island() {
  const crown = [.12,.42], sand = [255,204,98], bark = [228,142,66];
  const wave = (y, dx) => stroke(Array.from({length:61}, (_,i) =>
    [dx+(i-30)*.025, y+.037*Math.sin(TAU*i/20)]), [75,172,255], 'sea');
  const gull = (x,y,w) => stroke([...arc([x-w,y],[x-w*.4,y+.03],[x,y-.05]),
    ...arc([x,y-.05],[x+w*.4,y+.03],[x+w,y])]);
  return [
    stroke(arc([-.69,-.61], [-.10,-.14], [.62,-.61]), sand),
    stroke(arc([-.69,-.61], [0,-.72], [.62,-.61]), sand),
    stroke(arc([-.24,-.38],[-.21,.12],crown), bark),
    stroke(arc([-.10,-.38],[-.12,.04],crown), bark),
    ...[
      [[-.34,.68],[-.77,.35]], [[-.14,.91],[-.50,.77]],
      [[.44,.95],[.73,.69]], [[.62,.67],[.91,.27]],
      [[.49,.37],[.57,-.04]], [[.05,.26],[.23,-.02]],
    ].map(([control, end], i) => stroke(arc(crown, control, end), i%2 ? [109,235,96] : [46,212,117], 'leaves')),
    wave(-.80, 0), gull(-.52,.11,.17), gull(-.77,-.13,.14),
  ];
}

function helicopter() {
  const hub = [.88,.255];
  return [
    stroke([...arc([-.99,-.10],[-.78,.22],[-.53,.22]), ...arc([-.53,.22],[-.21,.24],[-.10,.10]),
      [.67,.10],[.84,.086],[.84,-.01],[-.08,-.13],
      ...arc([-.08,-.13],[-.21,-.26],[-.49,-.26]), ...arc([-.49,-.26],[-1.03,-.26],[-.99,-.10])]),
    stroke([...arc([-.85,-.06],[-.68,.14],[-.55,.14]),[-.55,-.06],[-.85,-.06]]),
    stroke([[-.46,-.06],[-.46,.14], ...arc([-.46,.14],[-.25,.16],[-.21,-.06]),[-.46,-.06]]),
    stroke([[-.47,.22],[-.47,.37]]), stroke([[-1.10,.37],[.16,.37]]),
    stroke([[-.74,-.24],[-.79,-.40]]), stroke([[-.29,-.24],[-.24,-.40]]),
    stroke([...arc([-.96,-.34],[-.94,-.40],[-.86,-.40]),[-.12,-.40]]),
    ...[0,1,2].map(i => {
      const a = TAU*i/3+.49;
      return stroke([hub,[hub[0]+.125*Math.cos(a),hub[1]+.125*Math.sin(a)]], white, 'rotor');
    }),
  ];
}

export function catalogOutline(key, n) {
  const palm = key === 'palme', heli = key === 'hubschrauber';
  const lines = palm ? island() : heli ? helicopter() : lounger();
  const dots = outline(lines, Math.min(n, palm ? 120 : 150));
  return { pts: dots.map(d => d.p), live(b, j, t, o) {
    const part = dots[j].part;
    if (part === 'leaves') roll(o, .055*Math.sin(1.7*t), .12, .42);
    if (part === 'sea') o[1] += .016*Math.sin(2.5*t);
    if (part === 'rotor') roll(o, 3.4*t, .88, .255);
    if (heli) {
      o[0] += .055*Math.sin(t);
      o[1] += .036*Math.sin(2*t);
    }
    o[3] = glint(b[0]+.25*b[1],t,3.8,.30);
  } };
}
