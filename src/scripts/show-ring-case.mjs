import { OPEN, ringCase, solitaire, slot, elevated, view } from './scenes/ring-case.js';
import { smooth } from './show-motion.js';

// Both clips use the same local origin, camera and drone order. In the reel
// the lift begins in a02 itself because the edit goes straight to the hand.
export function caseEffect(clip, short) {
  if (clip.id !== 'a02' && clip.id !== 'a03') return null;
  const n = Math.round(clip.K * .18);
  const ring = solitaire(n);
  const box = ringCase(clip.K - n);
  const colours = box.pose(0);
  const second = clip.id === 'a03';
  const p = [0,0,0,1];
  return (time, out) => {
    const u = time/clip.duration;
    const angle = OPEN * (second ? 1 : smooth(u / (short ? .68 : 1)));
    const lift = second ? smooth(u) : short ? .79 * smooth((u-.56)/.44) : 0;
    const centre = view(slot.map((v,i)=>v+(elevated[i]-v)*lift));
    const turn = .51 * lift;
    for (let j=0; j<clip.K; j++) {
      const o = 6*j;
      if (j<n) {
        const [x,y,z] = ring.pts[j];
        const stone = j>=ring.band;
        p[0]=centre[0]+x*Math.cos(turn)+z*Math.sin(turn);
        p[1]=centre[1]+y;
        p[3]=smooth((angle-.58)/.68)*smooth((p[1]+.045)/.064);
        out[o+2]=stone ? 215 : 255;
        out[o+3]=stone ? 245 : 198+31*Math.cos(time*2.7-12*x);
        out[o+4]=stone ? 255 : 92;
      } else {
        const k = j-n;
        box.move(k,angle,p);
        const rgb = colours[k];
        out[o+2]=rgb[3]; out[o+3]=rgb[4]; out[o+4]=rgb[5];
      }
      out[o]=1.39*p[0]+.043;
      out[o+1]=1.39*(p[1]-.225);
      out[o+5]=p[3];
    }
  };
}
