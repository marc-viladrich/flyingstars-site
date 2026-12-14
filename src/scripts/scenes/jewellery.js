// Quarter-view diamond. Its point rests directly on the band. Reserve the outside edges before describing the internal cuts.
import { sample3d } from '../show-shapes.js';
import { TAU, share, pitch, roll } from '../show-motion.js';

export function jewel(size, steps) {
  const tip = [0,0,0], L = [-1,0.89,0], R = [1,0.89,0];
  const A = [-0.62,1.31,-0.05], B = [0.62,1.31,-0.05];
  const front = [-0.36,0.89,0.22], back = [0.36,0.89,0.22];
  const paths=[[tip,L,A,B,R,tip],[L,front,back,R]];
  if(steps>=20) paths.push([A,front,tip,back,B]);
  if(steps>=32) paths.push([front,[0,1.31,0.11],back]);
  // One light per junction. Allocate the remaining lights to the longest
  // gaps, so a facet never doubles the brightness of a corner.
  const vertices=[...new Set(paths.flat())];
  if(steps<vertices.length) return sample3d([{pts:[tip,L,A,B,R],closed:true}],steps).map(p=>p.map(x=>x*size));
  const edges=paths.flatMap(row=>row.slice(1).map((b,i)=>{
    const a=row[i], d=Math.hypot(...a.map((v,k)=>v-b[k]));
    return {a,b,d,count:1};
  }));
  for(let i=vertices.length;i<steps;i++){
    const edge=edges.reduce((a,b)=>a.d/a.count>b.d/b.count?a:b);
    edge.count++;
  }
  for(const {a,b,count} of edges) for(let j=1;j<count;j++)
    vertices.push(a.map((x,k)=>x+(b[k]-x)*j/count));
  return vertices.map(p=>p.map(x=>x*size));
}

export function bridalBand(n, radius, withStone, depth=0) {
  const gemN = withStone ? Math.min(32,Math.round(n * (n<180 ? 0.122 : 0.096))) : 0;
  const rows = n >= 205 ? [-1,0,1] : [-1,1];
  const gemSize = radius*0.305;
  const band = share(n-gemN,rows.map(q=>1+q*0.13)).flatMap((count,i) => {
    const q=rows[i];
    return Array.from({length:count}, (_,j)=>{
      const a=TAU*(j+0.5)/count;
      const r=radius*(1+0.125*q + 0.022*Math.cos(2*a));
      return [r*Math.cos(a),r*Math.sin(a),radius*(q===0 ? 0.04 : -0.035)+depth];
    });
  });
  return [band,jewel(gemSize,gemN).map(([x,y,z])=>[x,y+1.138*radius,z+depth])];
}

export function linkedBands(n, withStone) {
  const [a,b]=share(n,withStone ? [0.56,0.44] : [1,1]);
  const [left,gem]=bridalBand(a,0.54,withStone);
  const [right]=bridalBand(b,0.54,false);
  for(const p of [...left,...gem]) { pitch(p,-0.35); roll(p,0.24); p[0]-=0.36; }
  for(const p of right) { pitch(p,0.63); roll(p,-0.24); p[0]+=0.36; }
  return {left,right,gem};
}
