// FlyingStars Katalog, Nr. 46. Der goldene Bogen und das doppelte rote
// Herz teilen sich eine Bühne. Die weiße Spitze verschwindet im Herz.
import { TAU, act, mix, paint, part, pitch, roll, share, smooth, yaw } from '../show-motion.js';
import { sample3d } from '../show-shapes.js';
import { arc3, posedBeat } from './contour.js';
import { heartLines } from './heart-lines.js';

const ruby = [255,37,77], blush = [255,155,192], starlight = [225,247,255];
const origin = -1.95, start = -2.56, length = 1.44;
const tip = [-0.31,0.135,0];
const iridescence = ([,v,z]) => mix([255,151,35],[255,237,157],0.4+z*2+Math.abs(v)*0.3);
const reverse = line => line.map(([x,y,z]) => [x,-y,z]);
const both = line => [{ pts:line },{ pts:reverse(line) }];

// Two polished rims, with a twist near the ends. Their depth puts the
// string behind the white line as the figure turns.
function gold(n) {
  const rim = edge => [
    ...arc3([origin+0.038*edge,0,-0.076],[origin+0.041*edge,0.16,-0.14],
      [-1.992+0.052*edge,0.194,-0.14],[-2.06+0.045*edge,0.29,-0.08]),
    ...arc3([-2.06+0.045*edge,0.29,-0.08],[-2.17+0.06*edge,0.44,0.06],
      [-2.26+0.032*edge,0.48,0.08],[-2.22,0.692,0.012]).slice(1),
  ];
  return sample3d([...both(rim(1)),...both(rim(-1))],n);
}

function arrow(n) {
  const [stem, point, feathers] = share(n,[0.87,1.07,1.19]);
  const head = [[0,0,0],tip,[-0.238,0,0.073],[-0.31,-0.135,0],[0,0,0]];
  const plume = [[-1.11,0,0],[-1.235,0.098,0.035],[-1.54,0.098,0],[-length,0,-0.032]];
  const shaft = sample3d([{pts:[[-0.258,0,0],[-1.11,0,0]]}],stem);
  const facet = sample3d([{pts:head}, {pts:[[0,0,0.018],[-0.238,0,0.073]]}],point);
  const vanes = sample3d(both(plume),feathers);
  return [...paint(shaft,starlight),...paint(facet,p=>mix(starlight,[114,204,255],p[2]*8)),
    ...paint(vanes,p=>mix(ruby,blush,Math.abs(p[1])*6))];
}

export function amor(n,caption) {
  const [h,b,s,a] = share(n,[0.555,0.185,0.08,0.18]);
  const heart = heartLines(h,n<370?2:3);
  const string = sample3d(both([[start,0.119,0.076],[-2.22,0.692,0.012]]),s);
  const parts = [
    part('heart',paint(heart,p=>mix(ruby,blush,2.38*p[2]))),
    part('bow',paint(gold(b),iridescence)),
    part('string',paint(string,[255,224,182])),
    part('arrow',arrow(a),{rigid:true}),
  ];
  const strike=4.15;
  return posedBeat(act(parts,{caption,shimmer:false,live:(p,j,t,o)=>{
    const draw=smooth(t/1.65), release=smooth((t-1.86)/2.32);
    const age=t-strike;
    const nock=start-0.155*draw;
    if(j<h) {
      // Keep every rim on the same axis. One quiet heartbeat marks the hit.
      const pulse=smooth(age/0.46)*(1-smooth((age-0.46)/1.05));
      const radius=0.8*(1+0.022*pulse);
      o[0]*=radius; o[1]*=radius; o[2]*=0.78;
      yaw(o,-0.09);
      o[3]=0.91+0.27*pulse;
    } else {
      if(j<h+b+s) {
        const u=Math.abs(p[1])/0.692;
        const bend=draw-smooth((t-1.86)/1.25);
        if(j<h+b) o[0]-=0.086*u*u*bend;
        else {
          const join=nock+0.395*smooth((t-1.86)/1.17);
          o[0]=join*(1-u)+(-2.22-0.086*bend)*u;
        }
        o[3]=(j<h+b ? 0.96+0.34*Math.max(0,Math.cos(5*u-3*t))**6 : 0.84)*(1-smooth((t-2.85)/1.45));
      } else {
        const offset=nock+length;
        o[0]+=offset+(0.095-offset)*release;
        o[2]+=0.12+0.14*release;
        pitch(o,0.07*Math.sin(TAU*release));
        // The glint on the tip travels into the inner contour. The red
        // feathers remain visible on the audience side, as in the clip.
        o[3]=1.06*(1-smooth((age+0.38+p[0]*1.3)/0.54));
        if(p[0]<-0.33) o[3]=1;
      }
      yaw(o,0.115);
      roll(o,0.335);
    }
    o[0]+=0.94;
    o[1]+=0.219;
  }}),7.4);
}
