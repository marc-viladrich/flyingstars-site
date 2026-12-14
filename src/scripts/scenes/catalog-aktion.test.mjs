import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { OCCASIONS } from '../../content/show-configurator.js';
import { prepareScene } from './index.js';
import { bodyBuilder, LIT_MAX } from './catalog-3d/load.js';

const ids = ['fledermaeuse', 'golfer', 'bagger', 'kuhufo'];
const sample = (b, j, t) => {
  const p = b.pts[j], o = [...p.slice(0, 3), 1];
  b.live(p, j, t, o);
  return o;
};

test('Die vier Aktionen behalten ihre kleine Katalogfassung und die dunkle Reserve', async () => {
  for (const id of ids) {
    const m = OCCASIONS.flatMap(o => o.motifs).find(m => m.id === id);
    assert.ok(m.tiers.SPARK.build.startsWith('catalog:' + id + ':SPARK:'));
    assert.equal(m.tiers.HORIZON?.minDrones, 200, id);
    for (const [tier, n] of [['HORIZON', 200], ['ODYSSEY', 1200]]) {
      const { beats } = await (await prepareScene(m.tiers[tier], n))();
      const b = beats.at(-1);
      assert.ok(b.catalog3d);
      assert.equal(b.pts.length, n);
      for (let j = 0; j < n; j++) {
        const p = sample(b, j, b.hold / 2);
        assert.ok(p.every(Number.isFinite));
        if (j >= LIT_MAX) assert.equal(p[3], 0);
      }
    }
  }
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

test('Kuh und UFO · erst die Ankunft, dann der Lichtkegel, dann hebt die Kuh ab', async () => {
  const pose = await actor('kuhufo',400);
  assert.ok(center(pose('rim',0))[0] < -0.3);
  assert.ok(Math.abs(center(pose('rim',2.55))[0])<0.04);
  assert.ok(pose('ray',1.8).every(p=>p[3]===0));
  assert.ok(pose('ray',3.55).every(p=>p[3]>0.4));
  assert.deepEqual(pose('torso',0),pose('torso',3.3));
  assert.ok(center(pose('torso',8))[1] > center(pose('torso',0))[1]+0.32);
});
