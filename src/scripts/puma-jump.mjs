// Borussia-Park, puma-v1.mp4, Bilder 131–168. Die ankommenden Drohnen bilden
// direkt die stehende Katze. Erst am Scheitel wird sie zum exakten Markenbild.
import { resample, spline } from './effects/rig2d.js';

const START = 0.06, PEAK = 4.86;
export const PUMA_JUMP_HOLD = PEAK + 1.45;
export const PUMA_JUMP_PHASES = [
  { id: 'stand', label: 'Sammeln', from: START, to: 1.22 },
  { id: 'absprung', label: 'Abdruck', from: 1.22, to: 2.98 },
  { id: 'streckung', label: 'Streckung', from: 2.98, to: PEAK },
];

// Stützstellen der Silhouette in Hundertsteln. Gelenke, Pfoten und Schwanz
// haben eigene Bahnen. Die Hinterpfote bleibt über den ersten Brusthub am Boden.
// Kopfversatz, Rücken, Schwanz (hin und zurück), Sprunggelenk, Knie, Bauch,
// Ellbogen und Vorderpfote. Der Kopf behält die beiden Ohren der Originalmarke.
const poses = [
  {
    head: [39,-54],
    back: [[-14,4],[12,0],[36,1],[52,-6]],
    tail: [[74,-17],[91,-37],[112,-39],[116,-44],[111,-49],[89,-47],[66,-27],[55,-19]],
    hock: [[55,-35],[62,-53],[57,-68],[57,-76]],
    knee: [[46,-76],[45,-70],[49,-63],[48,-54],[32,-38],[26,-26]],
    belly: [[10,-29],[-4,-30],[-15,-26]],
    fore: [[-12,-42],[-18,-57],[-19,-72],[-23,-76],[-34,-76],[-35,-71],[-29,-66],[-28,-51],[-31,-29]],
  },
  {
    head: [42,-65],
    back: [[-4,-6],[24,-3],[43,-6],[54,-12]],
    tail: [[74,-21],[91,-29],[109,-25],[115,-29],[112,-35],[94,-39],[71,-32],[56,-25]],
    hock: [[54,-38],[64,-52],[58,-68],[57,-76]],
    knee: [[46,-76],[45,-70],[51,-64],[52,-56],[29,-44],[21,-34]],
    belly: [[5,-39],[-8,-39],[-14,-36]],
    fore: [[-9,-48],[-18,-59],[-19,-72],[-23,-76],[-34,-76],[-35,-71],[-29,-66],[-27,-53],[-31,-41]],
  },
  {
    head: [24,-34],
    back: [[-22,20],[8,8],[32,-1],[49,-4]],
    tail: [[72,-9],[94,-7],[108,1],[114,-3],[112,-9],[93,-18],[72,-19],[54,-15]],
    hock: [[55,-33],[63,-53],[59,-69],[57,-76]],
    knee: [[46,-76],[45,-70],[51,-63],[49,-53],[31,-38],[22,-26]],
    belly: [[1,-26],[-18,-21],[-27,-13]],
    fore: [[-24,-26],[-33,-39],[-38,-47],[-46,-48],[-51,-42],[-48,-35],[-42,-33],[-38,-22],[-47,-6]],
  },
  {
    head: [9,-9],
    back: [[-35,46],[0,25],[27,11],[43,8]],
    tail: [[63,12],[82,24],[100,29],[108,26],[107,19],[91,14],[69,4],[51,-2]],
    hock: [[56,-28],[67,-49],[68,-66],[67,-76]],
    knee: [[58,-76],[54,-67],[54,-57],[47,-45],[32,-25],[17,-10]],
    belly: [[-6,-10],[-24,-4],[-39,8]],
    fore: [[-44,-1],[-56,-7],[-65,-11],[-74,-9],[-75,-1],[-69,5],[-63,6],[-59,15],[-61,26]],
  },
  {
    head: [2,0],
    back: [[-40,60],[-4,34],[26,18],[44,16]],
    tail: [[60,27],[80,55],[94,61],[101,57],[99,50],[85,44],[67,25],[53,10]],
    hock: [[56,-23],[65,-43],[75,-61],[75,-71]],
    knee: [[66,-73],[60,-67],[57,-57],[45,-42],[29,-17],[15,-2]],
    belly: [[-4,1],[-27,6],[-46,21]],
    fore: [[-59,12],[-72,12],[-83,11],[-92,14],[-93,21],[-84,26],[-72,28]],
  },
];

const range = (a,b) => Array.from({length:b-a+1},(_,i)=>a+i);
function contour(logo, pose) {
  const shape = [];
  for (const i of [6,7,8,9,10,11,12,54,55,56,57,58]) {
    shape[i] = logo[i].slice(0,2).map((v,k)=>v+pose.head[k]/100);
  }
  // Konturen nur innerhalb einer anatomischen Kette gleichmäßig verteilen.
  // Sonst wandern die Lichtfarben beim Strecken über die Gelenke hinweg.
  function chain(from, ids, path, to) {
    const points = [shape[from], ...path.map(([x,y])=>[x/100,y/100])];
    if (to !== undefined) points.push(shape[to]);
    const line = resample(spline(points), ids.length + (to === undefined ? 1 : 2), false, true);
    ids.forEach((id,j)=>{ shape[id]=line[j+1]; });
  }
  chain(12,range(59,74),pose.back);
  chain(74,range(75,95),pose.tail);
  chain(95,[0,...range(13,23),1],pose.hock);
  chain(1,[24,25,26,2,...range(27,35)],pose.knee);
  chain(35,[...range(36,43),3],pose.belly);
  chain(3,[...range(44,48),4,5,...range(49,53)],pose.fore,6);
  return shape;
}

const prefersStill = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function pumaJump(pts, { reducedMotion = prefersStill } = {}) {
  // Kubischer B-Spline mit wiederholten Endpunkten. Nur Antritt und Ziel
  // ruhen, an den inneren Stützstellen bleiben Tempo und Beschleunigung stetig.
  const shapes = pts.length === 96 ? poses.map(p=>contour(pts,p)) : [];
  const controls = [...shapes,pts];
  const frame = i => controls[Math.max(0, Math.min(i,controls.length-1))];
  const fitPts = controls.flatMap(shape=>shape.map(([x,y])=>[x,y,0]));
  const live = (_,j,t,o) => {
    if (!shapes.length || j<0 || j>=pts.length || t>=PEAK || reducedMotion()) return;
    // Den kurzen Antritt weich beschleunigen. Der letzte Kontrollpunkt
    // liegt bei controls.length + 2, dort sind alle vier Nachbarn das Logo.
    const elapsed = Math.max(0,t-START);
    const clock = elapsed < 0.24 ? elapsed*elapsed/0.48 : elapsed-0.12;
    const progress = clock/(PEAK-START-0.12);
    const u = 1.93 + progress*(controls.length+0.07)*(1-1.6*progress**5*(1-progress));
    const i = Math.floor(u), x=u-i, y=1-x;
    const a=frame(i-3)[j], b=frame(i-2)[j], c=frame(i-1)[j], d=frame(i)[j];
    const wa=y**3, wb=4-6*x*x+3*x**3, wc=4-6*y*y+3*y**3, wd=x**3;
    for (let k=0;k<2;k++) o[k]=(wa*a[k]+wb*b[k]+wc*c[k]+wd*d[k])/6;
  };
  const poseAt = t => pts.map((p,j)=>{const o=p.slice(); live(p,j,t,o); return o;});
  return {hold:PUMA_JUMP_HOLD, phases:PUMA_JUMP_PHASES, fitPts, live, poseAt};
}

export function showcaseLogoMotion(logoId, pts, options) {
  return logoId === 'puma' ? pumaJump(pts, options) : null;
}
