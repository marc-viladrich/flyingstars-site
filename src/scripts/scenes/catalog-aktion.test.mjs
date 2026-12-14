import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { packageForDrones } from '../../content/show-packages.ts';
import { OCCASIONS, playable } from '../../content/show-configurator.js';
import { prepareScene } from './index.js';
import { bodyBuilder, LIT_MAX } from './catalog-3d/load.js';

const ids = ['fledermaeuse', 'golfer', 'bagger'];
const sample = (b, j, t) => {
  const p = b.pts[j], o = [...p.slice(0, 3), 1];
  b.live(p, j, t, o);
  return o;
};

test('Die drei Aktionen behalten ihre kleine Katalogfassung und die dunkle Reserve', async () => {
  for (const id of ids) {
    const m = OCCASIONS.flatMap(o => o.motifs).find(m => m.id === id);
    assert.ok(m.tiers.SPARK.build.startsWith('catalog:' + id + ':SPARK:'));
    for(const n of [100,190,200,290,300,1200]) {
      const tier = packageForDrones(n);
      assert.ok(playable(m,tier,n),id+' / '+n);
      const {beats} = await (await prepareScene(m.tiers[tier], n))();
      assert.equal(Boolean(beats.at(-1).catalog3d),n>=200,id+' / '+n);
      const b = beats.at(-1);
      assert.equal(b.pts.length, n);
      for (let j = 0; j < n; j++) {
        const p = sample(b, j, (b.hold ?? 4) / 2);
        assert.ok(p.every(Number.isFinite));
        if (j >= LIT_MAX) assert.equal(p[3], 0);
      }
    }
  }
});

test('Kuh und UFO · die alte 2D-Zeichnung bleibt erreichbar',async()=>{
  const motif = OCCASIONS.flatMap(o=>o.motifs).find(m=>m.id==='kuhufo');
  assert.deepEqual(Object.keys(motif.tiers),['SPARK']);
  assert.ok(playable(motif,packageForDrones(150),150));
  assert.equal(bodyBuilder('kuhufo'),undefined);
  const {beats} = await (await prepareScene(motif.tiers.SPARK,150))();
  assert.ok(beats.length && beats.every(b=>b.pts.length===150));
});

async function actor(id, n) {
  const builder = await bodyBuilder(id)(), plan = builder.plan(n, '3D+');
  const shape = plan.geometry(), beat = plan.animate(shape);
  return (tag,t) => shape.tags.flatMap((name,j) => name === tag ? [sample(beat,j,t)] : []);
}
const center = pts => [0,1,2].map(c => pts.reduce((sum,p) => sum+p[c],0) / pts.length);
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

test('Fledermäuse · jeder Handflügel schlägt relativ zum Körper zu einer anderen Zeit', async () => {
  for (const n of [200, 480]) {
    const pose = await actor('fledermaeuse',n);
    const crests = [0,1,2].map(i => {
      const heights = Array.from({length: 28},(_,k) => {
        const [x,y] = center(pose(i+'body',k/10));
        const tips = pose(i+'wing',k/10).sort((a,b) => Math.abs(b[0]-x)-Math.abs(a[0]-x)).slice(0,4);
        return center(tips)[1] - y;
      });
      assert.ok(Math.max(...heights) - Math.min(...heights) > 0.19);
      return heights.indexOf(Math.max(...heights));
    });
    assert.equal(new Set(crests).size,3);
  }
});

test('Abschlag · die Schlägerkante trifft den ruhenden Ball, erst dann löst er sich', async () => {
  for (const n of [200, 480]) {
    const pose = await actor('golfer',n);
    const ball = t => center(pose('ball',t));
    const contact = 5.5;
    assert.deepEqual(ball(0),ball(contact));
    assert.ok(distance(center(pose('iron',3)),ball(3)) > 1);
    assert.ok(Math.min(...pose('iron',contact).map(p=>distance(p,ball(contact)))) < 0.09);
    assert.ok(ball(7.7)[0] > ball(contact)[0]+0.62);
    assert.ok(ball(7.7)[1] > ball(contact)[1]+0.64);
  }
});

test('Bagger · Fahrwerk bleibt am Boden, die Ladung folgt dem Löffel und fällt zeitversetzt', async () => {
  for (const n of [200, 480]) {
    const pose = await actor('bagger',n);
    const scoop = t => center(pose('bucket',t));
    assert.deepEqual(pose('track',0),pose('track',8));
    assert.ok(scoop(2.4)[1] < scoop(0)[1] - 0.08);
    assert.ok(scoop(6.3)[1] > scoop(2.4)[1] + 0.35);
    assert.ok(pose('soil',0).every(p=>p[3]===0));
    assert.ok(pose('soil',6.3).every(p=>p[3]===1 && distance(p,scoop(6.3))<0.24));
    const drops = pose('soil',8.4).map(p=>p[1]);
    assert.ok(Math.max(...drops) - Math.min(...drops)>0.09);
    assert.ok(pose('soil',9.75).every(p=>p[1]<-0.58));
  }
});

test('2D-Fledermäuse · pro Tier zwei schlagende Flügel, unterschiedliche Phasen und unveränderte Ruhezeichnung',async()=>{
  const motif=OCCASIONS.flatMap(o=>o.motifs).find(m=>m.id==='fledermaeuse');
  for(const n of [100,150,190]) {
    const b=(await (await prepareScene(motif.tiers.SPARK,n))()).beats[0];
    const spread=[];
    for(const [x,y] of [[-.5,.07],[.54,.38],[.53,-.3]]){
      const ids=b.pts.flatMap(([px,py],j)=>(x<0 ? px<.06 : px>.06 && y*py>0) && sample(b,j,0)[3]>.1 ? [j] : []);
      const nearest=(tx)=>ids.reduce((a,j)=>Math.abs(b.pts[j][0]-tx)<Math.abs(b.pts[a][0]-tx)?j:a);
      const left=nearest(x-1),right=nearest(x+1),mid=nearest(x);
      for (const j of ids) assert.ok(distance(sample(b,j,0),b.pts[j])<1e-7);
      const swing=Array.from({length:60},(_,k)=>{
        const lift=j=>sample(b,j,k/30)[1]-b.pts[j][1];
        return (lift(left)+lift(right))/2-lift(mid);
      });
      const range=Math.max(...swing)-Math.min(...swing);
      assert.ok(range>.06 && range<.19, String(range));
      spread.push(swing.indexOf(Math.max(...swing)));
    }
    assert.equal(new Set(spread).size,3);
  }
});
