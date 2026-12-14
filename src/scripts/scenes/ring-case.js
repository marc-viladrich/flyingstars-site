// One hinged case for Hugenpoet and the proposal scene. The view looks
// slightly down from the left. Only the exposed edges of the base are lit.
import { sample3d, share } from '../show-shapes.js';
import { pitch, yaw, smooth } from '../show-motion.js';
import { jewel } from './jewellery.js';

const velvet = [201, 34, 79], wine = [154, 38, 81], silk = [255, 171, 146];
const piping = [255, 193, 103];
export const OPEN = 1.86;
export const slot = [0,.083,.01];
export const elevated = [0,.56,.035];

export function view(p, angle = 0) {
  const q = p.slice(0,3);
  if (angle) pitch(q, -angle, .014, -.36);
  yaw(q, .27);
  pitch(q, .36);
  return q;
}

// A rounded, slightly tapered square. Start behind the left edge, so a
// partial path follows the visible side, front and right shoulder.
function rim(w, d, h, r, partial = false) {
  const pts = [];
  for (const [cx,cz,a] of [[-w+r,-d+r,3],[-w+r,d-r,2],[w-r,d-r,1],[w-r,-d+r,0]]) {
    for (let i=0;i<=10;i++) {
      const t = (a - i/10)*Math.PI/2;
      if (partial && (t > Math.PI+.27 || t < .27)) continue;
      pts.push([cx+r*Math.cos(t),h,cz+r*Math.sin(t)]);
    }
  }
  return {pts,closed:!partial};
}

export function ringCase(count) {
  const points = [];
  const [sole,posts,belt,rimN,clasp,cushion,lid,lining,top] =
    share(count,[27,12,25,40,6,16,42,32,28]);
  function line(n, rgb, paths, type = 'base') {
    for (const p of sample3d(paths,n)) points.push({p,rgb,type});
  }
  line(sole,velvet,[rim(.409,.321,-.295,.113,true)]);
  line(belt,wine,[rim(.447,.352,-.209,.125,true)]);
  line(posts,velvet,[-1,0,1].map(side => {
    const x = side < 0 ? -.448 : side === 0 ? -.404 : .444;
    const z = side < 0 ? -.257 : side === 0 ? .317 : .255;
    return {pts:[[x,-.018,z],[x,-.173,z],[x*.92,-.283,z*.92]]};
  }));
  line(rimN,piping,[rim(.45,.36,0,.117)],'rim');
  line(clasp,piping,[{pts:[[-.064,-.048,.362],[0,-.114,.367],[.064,-.048,.362]],closed:true}]);
  // Two raised velvet rolls leave a slot under the ring.
  line(cushion,silk,[-1,1].map(sign => ({pts:[[sign*.134,.009,.088],[sign*.21,.045,.095],[sign*.315,.017,.106],[sign*.337,-.003,.17],[sign*.265,-.006,.225],[sign*.09,-.006,.225]]})),'pad');
  line(lid,velvet,[rim(.45,.36,.025,.117)],'lip');
  line(lining,silk,[rim(.364,.274,.062,.1)],'liner');
  line(top,wine,[rim(.396,.30,.19,.132)],'shell');
  const at = (j,angle) => {
    const {p,type} = points[j];
    return view(p, type === 'lip' || type === 'liner' || type === 'shell' ? angle : 0);
  };
  const pose = angle => points.map(({rgb},j) => [...at(j,angle),...rgb]);
  function move(j,angle,out) {
    const {type,p} = points[j];
    const q = at(j,angle);
    out[0]=q[0]; out[1]=q[1]; out[2]=q[2];
    const reveal = smooth((angle-.41)/.65);
    // No X-ray through a closed case. Dim the hinge where the two rims meet.
    if (type === 'pad' || type === 'liner') out[3] = .83*reveal;
    else if (type === 'shell') out[3] = 1-.93*reveal;
    else if (type === 'lip') out[3] = (.23+.77*smooth(angle/.35))*smooth((p[2]+.36)/.07);
    else if (type === 'rim' && p[2] < -.25) out[3] = .26*reveal;
    else out[3] = .91;
  }
  return {pose,move};
}

// Two concentric edges, separated in the viewing plane even face-on.
export function solitaire(n) {
  const stone = Math.max(7,Math.round(n*.2)), band = n-stone;
  const rows = band<39 ? [band] : share(band,[1.12,.88]);
  const pts = rows.flatMap((k,row)=>Array.from({length:k},(_,i)=>{
    const a=2*Math.PI*(i+.5)/k;
    const r=row ? .119 : .151;
    return [r*Math.sin(a),r*Math.cos(a),row ? -.024 : .012];
  }));
  for (const [x,y,z] of jewel(.052,stone)) pts.push([x,y+.151,z]);
  return {pts,band};
}
