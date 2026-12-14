// Mid-engine prototype. x runs from the diffuser to the nose, +z is the
// audience side. Draw the visible panels and leave the glazing open.
import { arc3 as bez, posedBeat } from '../contour.js';
import { curves, assemble, TAU } from './kit.js';
import { mix, yaw, pitch, roll } from '../../show-motion.js';
import { reserve } from '../catalog-beat.js';

export const front = 0.62, rear = -0.65, hub = -0.115, tyre = 0.169;
const mirror = line => line.map(([x,y,z]) => [x,y,-z]);
const pair = line => [line,mirror(line)];
const across = (x,y,z,dx,dy) => bez([x,y,z],[x+dx,y+dy,z*0.49],[x+dx,y+dy,-z*0.49],[x,y,-z]);
const arch = x => Array.from({length:31},(_,i) => {
  const a = 3.32 - i * 3.5 / 30;
  return [x+0.202*Math.cos(a), hub+0.206*Math.sin(a), 0.452-0.017*Math.sin(a)];
});

export function coupeBody(track=false, detailed=false) {
  const pillars = bez([-0.123,0.271,0.238],[0.033,0.254,0.261],[0.21,0.134,0.318],[0.359,0.075,0.317]);
  const shoulder = bez([-1.045,0.074,0.372],[-0.74,0.218,0.438],[-0.61,0.107,0.436],[-0.28,0.05,0.388]);
  const fender = bez([0.32,0.052,0.369],[0.56,0.138,0.434],[0.715,0.145,0.441],[0.895,0.025,0.394]);
  const sill = [[-1.08,-0.165,0.366],[-0.845,-0.187,0.44],...arch(rear),
    [-0.37,-0.213,0.442],[0.39,-0.217,0.44],...arch(front),[0.87,-0.211,0.438],[1.028,-0.211,0.406]];
  const lamp = [...bez([0.78,0.075,0.411],[0.84,0.045,0.35],[0.883,0.02,0.298],[1.012,-0.037,0.258]),
    ...bez([1.012,-0.037,0.258],[1.046,-0.056,0.358],[0.967,-0.026,0.432],[0.78,0.075,0.411]).slice(1)];
  const nose = [...bez([0.363,0.073,0.242],[0.675,0.046,0.212],[0.899,-0.019,0.246],[1.042,-0.065,0.169]),
    ...across(1.042,-0.065,0.169,0.035,-0.016).slice(1),
    ...mirror(bez([0.363,0.073,0.242],[0.675,0.046,0.212],[0.899,-0.019,0.246],[1.042,-0.065,0.169])).reverse().slice(1)];
  const intake = [[1.03,-0.193,0.386],[1.071,-0.105,0.34],[1.084,-0.123,0.239],[1.056,-0.184,0.198]];
  const parts = [
    curves('head',pair(lamp),{w:1.13}),
    curves('bonnet',[nose,across(0.359,0.075,0.317,0.078,0.025)]),
    curves('glass',[...pair(pillars),across(-0.123,0.271,0.238,0.088,0.018),
      ...pair(bez([-0.123,0.271,0.238],[-0.33,0.292,0.229],[-0.565,0.218,0.257],[-0.9,0.108,0.299])),
      bez([-0.54,0.101,0.368],[-0.32,0.059,0.405],[0.19,0.065,0.365],[0.359,0.075,0.317]),
      bez([-0.54,0.101,0.368],[-0.43,0.142,0.337],[-0.369,0.209,0.284],[-0.313,0.25,0.25])]),
    curves('body',[sill,...pair(fender),...pair(shoulder),
      [[-0.84,-0.186,0.439],[-1.054,-0.106,0.405],[-1.045,0.074,0.372]],
      bez([-0.418,-0.167,0.443],[-0.18,-0.18,0.41],[0.265,-0.066,0.436],[0.425,0.033,0.407]),
      [[-0.391,0.073,0.402],[-0.356,-0.106,0.449],[-0.173,0.03,0.406],[0.359,0.075,0.317]],
      ...pair(bez([0.895,0.025,0.394],[1.035,-0.036,0.426],[1.017,-0.132,0.416],[1.028,-0.211,0.406]))]),
    curves('lip',[across(1.028,-0.211,0.406,0.083,0.026),across(1.071,-0.105,0.34,0.037,-0.009),...pair(intake)]),
    curves('tail',[across(-1.045,0.074,0.372,-0.041,0.004)]),
  ];
  if(detailed) parts.push(
    curves('vent',[...pair([[0.55,0.067,0.17],[0.71,0.027,0.077],[0.61,0.052,0.155]]),
      ...pair([[0.272,0.111,0.34],[0.249,0.14,0.445],[0.174,0.14,0.492],[0.213,0.116,0.428],[0.272,0.111,0.34]]),
      [[-0.21,0.049,0.386],[-0.176,-0.122,0.427],[0.278,-0.169,0.446],[0.322,0.051,0.391]],
      across(-0.4,0.239,0.245,0.032,0.034),
      ...[0,1].map(i=>across(-0.59-i*0.139,0.19-i*0.048,0.164,-0.03,0.009))]),
    curves('splitter',[across(1.054,-0.246,0.426,0.087,0.019),
      [[1.054,-0.246,0.426],[0.866,-0.24,0.451]], [[-0.402,-0.249,0.455],[0.4,-0.249,0.454]]]),
  );
  if(track) parts.push(curves('wing',[across(-1.07,0.226,0.47,0.03,-0.016),
    ...pair([[-1.13,0.25,0.47],[-1.03,0.224,0.47],[-0.993,0.186,0.47],[-1.119,0.193,0.47],[-1.13,0.25,0.47]]),
    ...pair([[-0.9,0.104,0.2],[-1.051,0.217,0.2]])]));
  return parts;
}

export function axleParts(x,tag, detailed=false) {
  const at=(a,r,z=0.46)=>[x+r*Math.cos(a),hub+r*Math.sin(a),z];
  const rim=r=>({closed:true,pts:Array.from({length:52},(_,i)=>at(TAU*i/52,r))});
  const spokes=Array.from({length:5},(_,i)=>{
    const a=TAU*i/5;
    return [at(a,0.027),at(a+0.28,0.083),at(a+0.15,0.12)];
  });
  return [curves(tag,[rim(tyre),...(detailed?[rim(0.13)]:[]),...spokes],{w:1.04})];
}

const ice = [184,235,255], blue = [54,154,255], gold = [255,202,77];
export function panelColour(tag,p) {
  if(tag==='head') return [226,252,255];
  if(tag==='tail') return [255,55,84];
  if(tag==='bonnet'||tag==='wing') return gold;
  if(tag==='splitter'||tag==='vent') return [67,151,234];
  if(tag==='glass') return mix(ice,gold,Math.max(0,1-Math.abs(p[2])*3.6));
  if(tag==='lip') return mix(blue,gold,Math.max(0,1-Math.abs(p[2])*2.4));
  return mix(blue,ice,Math.max(0,Math.min(1,(p[1]+0.18)*3.9)));
}
export function wheelColour(p,x) {
  return Math.hypot(p[0]-x,p[1]-hub)>0.146 ? [62,166,255] : [159,145,255];
}
export function coupePose(p,tag,t,o) {
  o[0]=p[0]; o[1]=p[1]; o[2]=p[2];
  const wheel=tag==='front'||tag==='rear';
  if(wheel) roll(o,-1.34*t+0.38*Math.sin(t*0.98),tag==='front'?front:rear,hub);
  const a=TAU*t/8;
  yaw(o,-0.725-0.214*Math.cos(a));
  pitch(o,0.359+0.108*Math.cos(a-0.6));
  const sweep=Math.max(0,Math.cos(2*a-2.2*p[0]+p[2]*0.55))**8;
  o[3]=tag==='head' ? 1.18+0.26*sweep : (wheel ? 0.68 : 0.78)+0.4*sweep;
}

// Above the catalogue budget the extra lights describe separate panel lines,
// inner rims and vents. The tachometer keeps its usual dark reserve.
export function grandTourer(n,caption) {
  const k=Math.min(n,820), detailed=k>=660;
  const shape=assemble([...coupeBody(true,detailed),...axleParts(front,'front',detailed),...axleParts(rear,'rear',detailed)],k);
  const pts=shape.pts.map((p,j)=>{
    const tag=shape.tags[j];
    const col=tag==='front'||tag==='rear'?wheelColour(p,tag==='front'?front:rear):panelColour(tag,p);
    return [...p,...col];
  });
  return posedBeat({pts:[...pts,...reserve(n-k,pts)],caption,drones:k,shimmer:false,
    live:(p,j,t,o)=>{
      if(j>=k) { o[3]=0; return; }
      coupePose(p,shape.tags[j],t,o);
    }},8);
}
