import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareScene } from './index.js';
import { zahnraeder } from './catalog-3d/technik.js';
import { glocke } from './catalog-3d/dinge.js';
import { gearPhases, GEARS_2D } from './catalog-actions.js';
import { storyModel } from './gross/satellit.js';
import { _tagOf } from './gross/eislaeufer.js';
import { countdownModel, BEZEL } from './gross/countdown.js';
import { yaw, TAU } from '../show-motion.js';

const scene = async (build,n) => (await (await prepareScene({build},n))()).beats;
const point = (b,j,t) => {const p=b.pts[j], o=[...p.slice(0,3),1]; b.live(p,j,t,o); return o;};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

test('Zahnräder · gemeinsame Teilkreise und Gegenphase über eine ganze Teilung',()=>{
  const plan=zahnraeder.plan(400,'3D+'), m=plan.geometry(), b=plan.animate(m);
  const phase=gearPhases();
  for(let i=1;i<3;i++){
    const a=GEARS_2D[i-1], c=GEARS_2D[i], dir=Math.atan2(c.c[1]-a.c[1],c.c[0]-a.c[0]);
    const j=m.tags.indexOf('gear'+i);
    for(let k=0;k<=24;k++){
      const t=k*TAU/(24*0.32*a.teeth);
      const u=(dir-phase[i-1]+0.32*a.w*t)*a.teeth/TAU-0.35;
      const v=(dir+Math.PI-phase[i]+0.32*c.w*t)*c.teeth/TAU-0.35;
      assert.ok(Math.abs(Math.cos(TAU*(u+v))+1)<1e-10);
      const p=point(b,j,t); yaw(p,0.36-0.42*Math.sin(t*TAU/14),-0.1,0);
      assert.ok(Math.abs(Math.hypot(p[0]-c.c[0],p[1]-c.c[1])-Math.hypot(m.pts[j][0]-c.c[0],m.pts[j][1]-c.c[1]))<1e-8);
    }
  }
});

test('Satellit · Speisehorn und viertes Paneel innerhalb des Limits',async()=>{
  for(const [n,horn,K] of [[400,false,3],[800,true,3],[900,true,4]]){
    const {sat}=storyModel(Math.min(n,760),n);
    assert.equal(sat.tags.includes('horn'),horn);
    assert.equal(sat.K,K);
    for(const s of [-1,1]) assert.equal(new Set(sat.wing.filter(w=>w?.s===s).map(w=>w.i)).size,K);
  }
  for (const [prefix, cap] of [['satellite',760],['skaters',620]]) {
    for (const tier of ['3d','Story']) {
      const base = (await scene(prefix+tier, cap)).at(-1);
      const full = (await scene(prefix+tier,1200)).at(-1);
      assert.equal(full.drones,cap);
      assert.notDeepEqual(base.pts,full.pts.slice(0,cap));
      assert.ok(full.pts.slice(cap).every((_,j)=>point(full,j+cap,2)[3]===0));
    }
  }
});

test('Eisläufer · beide Hände bleiben bei der Pirouette verbunden',async()=>{
  for(const n of [400,900]) for(const build of ['skaters3d','skatersStory']){
    const b=(await scene(build,n)).at(-1);
    const k=Math.min(n,620);
    const tags=b.pts.slice(0,k).map((_,j)=>_tagOf(build,k,j,n));
    assert.equal(tags.includes('er:schal'),n===900);
    const hands=tag=>tags.flatMap((s,j)=>s===tag?[j]:[]);
    for(const t of [0,2,4,6]) for(const side of ['L','R']){
      const a=hands('er:uarm'+side), c=hands('sie:uarm'+(side==='L'?'R':'L'));
      const gap=Math.min(...a.flatMap(j=>c.map(k=>dist(point(b,j,t),point(b,k,t)))));
      assert.ok(gap>=0.02 && gap<0.08, 'Abstand '+gap);
    }
  }
});

test('Countdown · Strahlenkranz ab 600, lesbare Ziffern',()=>{
  for(const n of [600,620]){
    const model=countdownModel(n);
    assert.ok(model.outer>BEZEL);
    assert.ok(model.digits.every(d=>d.length>=25));
    assert.ok(model.sigma.every(s=>s>=0.042 && s<0.095));
  }
});

test('Weinglas · versetzte Tropfenbögen mit Ausblenden',async()=>{
  for(const build of ['wineGlass3d','wineGlassStory']){
    const [b]=await scene(build,600);
    const j=b.pts.length-1, times=[];
    for(let i=j-10;i<=j;i++){
      const frames=Array.from({length:Math.round(b.hold*20)+1},(_,k)=>point(b,i,k/20));
      const lit=frames.filter(p=>p[3]>0.5);
      assert.ok(lit.length>12 && frames.at(-1)[3]===0);
      const top=Math.max(...lit.map(p=>p[1]));
      assert.ok(top>lit[0][1]+0.1 && top>lit.at(-1)[1]+0.2);
      times.push(frames.indexOf(lit[0]));
    }
    assert.ok(new Set(times).size>5);
  }
});

test('Glocken · Klöppel schwingen relativ zum Mund und lösen dort das Licht aus',()=>{
  const plan=glocke.plan(400,'3D+'), shape=plan.geometry(), b=plan.animate(shape);
  for(const i of [0,1]){
    const bell=shape.tags.indexOf('bell'+i), clap=shape.tags.indexOf('clap'+i);
    const frames=Array.from({length:90},(_,k)=>point(b,bell,k/30));
    const bright=frames.findIndex(p=>p[3]>1.35);
    assert.ok(bright>=0 && point(b,clap,bright/30)[3]>1.2);
  }
});

test('Bass · Jede Saite schwingt erst nach ihrem Anschlag und klingt wieder aus',async()=>{
  const [b]=await scene('bassGuitarStory',650);
  const start=b.groups[0].count+b.groups[1].count, length=b.groups[2].count;
  for(let si=0;si<4;si++){
    const j=start+Math.floor(length*(si+0.5)/4), hit=0.5+si*0.9, p=point(b,j,0);
    assert.ok(dist(p,point(b,j,hit-0.1))<1e-8);
    const peak=dist(p,point(b,j,hit+0.14));
    assert.ok(peak>0.001 && peak<0.01);
    assert.ok(dist(p,point(b,j,hit+1.5))<peak*0.3);
  }
});
