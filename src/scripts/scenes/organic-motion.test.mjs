import test from 'node:test';
import assert from 'node:assert/strict';
import { OCCASIONS } from '../../content/show-configurator.js';
import { buildSequence } from '../show-scenes.js';
import { prepareScene } from './index.js';
import { bodyBuilder } from './catalog-3d/load.js';
import { selection } from '../../../docs/formationen/auswahl.mjs';

const all = OCCASIONS.flatMap(o => o.motifs);
function pose(b, t) {
  return b.pts.map((p,j) => {
    const o = [...p.slice(0,3),1];
    b.live(p,j,t,o);
    return o;
  });
}

// Projected nearest-neighbour gaps, independent of how each builder orders its
// material curves. Ignore dark reserves and allow individual line crossings.
function gaps(points) {
  const lit = points.filter(o => o[3] > 0.3);
  const nearest = new Float64Array(lit.length).fill(Infinity);
  for (let j = 0; j < lit.length; j++) for (let k = 0; k < j; k++) {
    const d = (lit[j][0]-lit[k][0])**2 + (lit[j][1]-lit[k][1])**2;
    nearest[j] = Math.min(nearest[j],d);
    nearest[k] = Math.min(nearest[k],d);
  }
  nearest.sort();
  return q => Math.sqrt(nearest[Math.floor(q*lit.length)]);
}

for (const [id,n,tier='HORIZON'] of selection) {
  test(id + ' · selectable, finite 3D poses and discrete lights', async () => {
    const m=all.find(m => m.id===id && m.tiers[tier]?.minDrones<=n);
    assert.ok(m);
    const {beats}=await (await prepareScene(m.tiers[tier],n))();
    for(const beat of beats) {
      assert.equal(beat.pts.length,n);
      assert.ok(beat.pts.every(p=>p.length===6 && p.every(Number.isFinite)));
      const hold=beat.hold??3;
      for(const u of [0,0.125,0.24,0.375,0.5,0.625,0.76,0.875,1]) {
        const points=pose(beat,u*hold);
        assert.ok(points.every(p=>p.every(Number.isFinite)));
        const z=points.filter(p=>p[3]>0.3).map(p=>p[2]);
        assert.ok(Math.max(...z)-Math.min(...z)>0.05, 'lost depth at '+u);
        const q=gaps(points);
        assert.ok(q(0.5)>0 && q(0.1)>0.13*q(0.5) && q(0.9)<3*q(0.5),
          'projected gaps at '+u+' '+[q(0.1),q(0.5),q(0.9)]);
      }
    }
  });
}

test('the assembled catalogue sequence plays the entire action, including the landing', async () => {
  for (const tier of ['HORIZON','ODYSSEY']) {
    const m=all.find(m=>m.id==='hund');
    const {beats}=await buildSequence([m],tier,600);
    const b=beats.findLast(b=>b.catalog3d);
    assert.equal(b.clockEnd,7);
    assert.equal(b.drones,480);
    assert.ok(pose(b,b.hold/2).slice(480).every(p=>p[3]===0));
    const fit=b.fitPts.map(p=>p[1]);
    const lo=Math.min(...fit), hi=Math.max(...fit);
    for(let i=0;i<30;i++){
      const frame=pose(b,b.hold*i/30).slice(0,480);
      assert.ok(frame.every(p=>p[1]>=lo-0.01 && p[1]<=hi+0.01));
    }
  }
});

test('each wing flexes internally while retaining the same drones', async () => {
  for(const [key,tag] of [['taube','near'],['biene','fore1']]){
    const builder=await bodyBuilder(key)();
    const plan=builder.plan(300,'3D+'), shape=plan.geometry(), b=plan.animate(shape);
    const wing=shape.tags.flatMap((name,i)=>name===tag?[i]:[]);
    assert.ok(wing.length>12);
    const a=pose(b,0), c=pose(b,1.3);
    const dist=(p,i,j)=>Math.hypot(...[0,1,2].map(k=>p[i][k]-p[j][k]));
    assert.ok(wing.some(i=>wing.some(j=>Math.abs(dist(a,i,j)-dist(c,i,j))>0.01)));
  }
});

test('the phoenix closes the glide and bank without moving any dot across the seam', async () => {
  const {beats:[b]}=await (await prepareScene({build:'phoenix3d'},1000))();
  const a=pose(b,0), c=pose(b,b.hold);
  assert.equal(b.drones,800);
  assert.ok(c.slice(800).every(o=>o[3]===0));
  assert.ok(c.every((o,j)=>o.slice(0,3).every((v,k)=>Math.abs(v-a[j][k])<1e-8)));
});
