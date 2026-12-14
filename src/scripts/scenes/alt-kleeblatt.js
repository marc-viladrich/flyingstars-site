import { t as message } from "../../i18n/ui.mjs";
import { GREEN, GOLD, paint, mix, smooth, yaw, roll, glint, sparkle, part, act } from "../show-motion.js";
import { clover2d, clover3d, share, sparkleShell } from "../show-shapes.js";

function clover2dScene(n, caption) {
  return { beats: [{ pts: paint(clover2d(n), GREEN), caption, live: (b, j, t, o) => { roll(o, t * 0.12); o[3] = glint(b[0] + b[1], t, 4, 0.3); } }] };
}

// Leaf edges catch more light than the grooves. Let the leaves lift a little
// in the breeze without turning the entire clover edge-on.
const foliage = (n,k=4) => paint(clover3d(n,k), p=>mix([58,168,113],[163,251,98],0.2+1.6*p[2]));
const breeze = (b,t,o) => {
  const r=Math.hypot(b[0],b[1]);
  o[2]+=0.062*r*r*Math.sin(1.72*t-2*r+1.35*b[0])*smooth(t);
  yaw(o,0.38*Math.sin(t*0.75));
  roll(o,0.07*Math.sin(t*1.03));
};
function clover3dScene(n, caption) {
  return { beats: [{ pts: foliage(n), caption, live: (b, j, t, o) => { breeze(b,t,o); o[3] = glint(b[1], t, 3.6, 0.35); } }] };
}

function cloverStoryScene(n, caption) {
  const [a, r] = share(n, [4, 1]);
  return { beats: [
    act([part("clover", foliage(n,3))], { caption: message('showScenes.aThreeLeafClover'), hold: 1, live: (b, j, t, o) => breeze(b,t,o) }),
    act([part("clover", foliage(n))], { caption: message('showScenes.aFourthLeafAppearsForLuck'), hold: 1.2, live: (b, j, t, o) => breeze(b,t,o) }),
    act([part("clover", foliage(a)), part("rain", paint(sparkleShell(r, 1.35), GOLD))], { caption: message('showScenes.forTheNewYearSurroundedBySparks'), live: (b, j, t, o) => { if (j < a) breeze(b,t,o); else { yaw(o, -t * 0.12); o[3] = sparkle(j, t, 0.85, 1.4); } } }),
  ] };
}

export const builders = { clover2d: clover2dScene, clover3d: clover3dScene, cloverStory: cloverStoryScene };
