import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareScene } from './index.js';

function sample(b, t) {
  return b.pts.map((p,j) => {
    const o = [...p.slice(0,3),1];
    b.live(p,j,t,o);
    return o;
  });
}
const distance = (a,b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);

for (const n of [300,450,1200]) {
  test('Falter · durchgehender Bogen, fester Sitz, Herz um den Falter bei '+n, async () => {
    const {beats} = await (await prepareScene({build:'butterflyStory'},n))();
    const [flight,rest,heart] = beats;
    for (const [i,b] of beats.entries()) {
      assert.equal(b.pts.length,n);
      assert.ok(sample(b,b.hold/2).every(p=>p.every(Number.isFinite)));
      assert.ok(sample(b,b.hold/2).slice(450).every(p=>p[3]===0));
      if (!i) continue;
      const prev=beats[i-1], last=sample(prev,prev.hold);
      assert.ok(b.seamless && !b.cloud);
      assert.ok(sample(b,0).every((p,j)=>distance(p,last[j])<1e-8),
        'Auch die dunkle Reserve muss für einen nahtlosen Schnitt stillstehen');
    }
    const [wings,legs,nectar] = rest.groups.map(g=>g.count);
    const bloom=wings+legs+nectar;
    const start=sample(flight,0), a=sample(rest,0), b=sample(rest,rest.hold/2);
    assert.ok(start[wings][0]+0.65 < a[wings][0]);
    assert.ok(start[bloom][1] !== a[bloom][1], 'Lotus öffnet sich beim Anflug');
    for (const j of [wings+legs/2-1,wings+legs-1]) {
      assert.ok(distance(a[j],b[j])<1e-8, 'Füße rutschen auf der Blüte');
      assert.ok(b.slice(bloom,450).some(p=>distance(p,b[j])<0.08));
    }
    assert.ok(a.slice(0,wings).some((p,j)=>distance(p,b[j])>0.15), 'Flügel ruhen nicht starr');
    assert.ok(b.slice(bloom,450).some(p=>distance(p,b[bloom-1])<0.05), 'Rüssel erreicht Nektar');
    const end=sample(heart,heart.hold);
    const extent=(p,k)=>Math.max(...p.map(o=>Math.abs(o[k])));
    for(const k of [0,1]) assert.ok(extent(end.slice(0,wings),k) < 0.69*extent(end.slice(bloom,450),k));
  });
}
