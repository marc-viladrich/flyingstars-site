import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareScene } from './index.js';
import { zahnraeder } from './catalog-3d/technik.js';
import { glocke } from './catalog-3d/dinge.js';
import { gearPhases, GEARS_2D } from './catalog-actions.js';
import { OCCASIONS, unlockAt } from '../../content/show-configurator.js';
import { GROSS } from './gross/index.js';
import { yaw, TAU } from '../show-motion.js';

const { _tagOf } = await GROSS.skaters3d();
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

test('Eisläufer · ohne Bande, ab 250 als Paar und ab 300 mit Herz, höchstens 420 Punkte',async()=>{
  const motif=OCCASIONS.flatMap(o=>o.motifs).find(m=>m.id==='eislaeufer');
  assert.equal(unlockAt(motif,240),250);
  assert.equal(unlockAt(motif,250),null);
  for(const [tier,min] of [['HORIZON',250],['ODYSSEY',300]]) {
    const v=motif.tiers[tier];
    assert.equal(v.minDrones,min);
    for(const n of [min,420,1200]) {
      const beats=await scene(v.build,n), max=Math.min(n,420);
      for(const b of beats){
        assert.deepEqual(b.groups.map(g=>g.name),n>max?['paar','spur','reserve']:['paar','spur']);
        assert.equal(b.pts.length,n);
        assert.equal(b.groups[0].count+b.groups[1].count,max);
        assert.ok(b.groups[1].count<=max*0.2);
        for(let j=max;j<n;j++) assert.equal(point(b,j,b.hold)[3],0);
      }
      if(tier==='ODYSSEY'){
        const [pair,trail]=beats[0].groups;
        assert.ok(pair.count>=240 && trail.count>=60);
        for(let j=pair.count;j<max;j++){
          assert.ok(point(beats[0],j,0)[3]<0.1);
          assert.ok(point(beats.at(-1),j,beats.at(-1).hold)[3]>0.5);
        }
      }
    }
  }
});

test('Eisläufer · Arme, Beine und Kufen bleiben auch bei kleinen Budgets vollständig',()=>{
  for(let n=250;n<=420;n+=10){
    const tags=new Set(Array.from({length:n},(_,j)=>_tagOf(n<300?'skaters3d':'skatersStory',n,j)));
    for(const who of ['er','sie']) for(const side of ['L','R']) {
      for(const part of ['oarm','uarm','osch','usch','fuss','kufe']) {
        const tag=who+':'+part+side;
        assert.ok(tags.has(tag),tag+' bei '+n);
      }
    }
  }
});

test('Eisläufer · beide Hände bleiben bei der Pirouette verbunden',async()=>{
  for(const build of ['skaters3d','skatersStory']) for(const n of [build==='skaters3d'?250:300,400,420,900]){
    const b=(await scene(build,n)).at(-1);
    const k=Math.min(n,420);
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
    assert.ok(peak>0.007 && peak<0.021);
    assert.ok(dist(p,point(b,j,hit+1.5))<peak*0.3);
  }
});
