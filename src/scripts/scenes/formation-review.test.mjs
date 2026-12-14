import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { getConfiguratorContent, OCCASIONS, unlockAt } from '../../content/show-configurator.js';
import { DRONES_MAX } from '../../content/preview-slider.mjs';
import { prepareScene } from './index.js';
import { jewel, bridalBand } from './jewellery.js';
import { lebkuchen } from './catalog-3d/figuren.js';

function sample(b, j, t) {
  const p = b.pts[j], out = [...p.slice(0, 3), 1];
  b.live(p, j, t, out);
  return out;
}

test('Jede Fassung öffnet bei allen Anlässen und in allen Sprachen an derselben erreichbaren Stufe', () => {
  const thresholds = new Map();
  for (const locale of ['de', 'en', 'nl']) {
    const { OCCASIONS } = getConfiguratorContent(locale);
    for (const { id, motifs } of OCCASIONS) for (const m of motifs) {
      for (const [tier, v] of Object.entries(m.tiers)) {
        if (!v) continue;
        const key = m.id + '/' + tier;
        assert.ok(v.minDrones <= DRONES_MAX, key);
        if (thresholds.has(key)) assert.equal(v.minDrones, thresholds.get(key), [locale, id, key].join('/'));
        thresholds.set(key, v.minDrones);
      }
    }
  }
  for (const [id, min] of [['phoenix', 600], ['sternenkuppel', 400], ['weltenuhr', 800]]) {
    for (const tier of ['HORIZON', 'ODYSSEY']) assert.equal(thresholds.get(id + '/' + tier), min);
  }
});

const motifs = OCCASIONS.flatMap(o => o.motifs);
for (const [id, cap] of [['phoenix', 800], ['sternenkuppel', 520], ['weltenuhr', 1000], ['werkhalle', 760], ['klee', 280]]) {
  test(id + ' · die Lichtreserve bleibt bei maximaler Vorschau dunkel', async () => {
    const motif = motifs.find(m => m.id === id);
    for (const tier of ['HORIZON', 'ODYSSEY']) {
      const { beats } = await (await prepareScene(motif.tiers[tier], DRONES_MAX))();
      for (const beat of beats) {
        assert.equal(beat.pts.length, DRONES_MAX);
        assert.ok(beat.drones <= cap, tier);
        for (const t of [0, 1.2, (beat.hold ?? 4) * 0.9]) {
          for (let j = cap; j < DRONES_MAX; j++) assert.equal(sample(beat, j, t)[3], 0);
          if (id === 'werkhalle') for (let j = 0; j < cap; j++) assert.ok(sample(beat, j, t)[3] <= 1.06);
        }
      }
    }
  });
}

test('Das Schwanenpaar bleibt beim Verbeugen zentriert und trennt beide Schnäbel', async () => {
  const b = (await (await prepareScene({ build: 'heartsStory' }, 400))()).beats.at(-1);
  const half = b.groups[0].count / 2;
  for (let t = 0; t <= b.hold; t += 0.25) {
    const xs = b.pts.slice(0, half * 2).map((_, j) => sample(b, j, t)[0]);
    assert.ok(Math.max(...xs.slice(0, half)) < 0 && Math.min(...xs.slice(half)) > 0);
    assert.ok(Math.abs(Math.max(...xs) + Math.min(...xs)) < 0.025);
  }
});

test('Der Brillant hat eine einzelne untere Spitze und keine doppelt belegten Facetten', () => {
  for (const count of [12, 20, 32, 48]) {
    const pts = jewel(1, count);
    assert.equal(new Set(pts.map(p => p.join(','))).size, count);
    assert.equal(pts.filter(p => p[1] === 0).length, 1);
    assert.ok(pts.filter(p => p[1] > 1.3).length >= 2);
  }
});

test('Lebkuchenmann · nur der rechte Arm winkt, der Kopf bleibt am Körper', () => {
  const plan = lebkuchen.plan(360, '3D+'), shape = plan.geometry(), b = plan.animate(shape);
  const heightChange = tag => Math.max(...shape.tags.flatMap((name, j) => name === tag
    ? [Math.abs(sample(b, j, 0.65)[1] - sample(b, j, 0)[1])] : []));
  assert.equal(heightChange('head'), 0);
  assert.ok(heightChange('armR') > 0.1);
});

test('Die Fassung bleibt unter dem Stein, der Brillant misst knapp ein Drittel des Ringdurchmessers', () => {
  for (const n of [112, 200, 300, 480]) {
    const [band, gem] = bridalBand(n, 1, true);
    assert.equal(band.length + gem.length, n);
    assert.ok(Math.max(...band.map(p => p[1])) < Math.min(...gem.map(p => p[1])));
    assert.ok(Math.max(...gem.map(p => Math.abs(p[0]))) <= 0.31);
  }
});

test('GT · zusätzliche Linien am Fahrzeug, dunkle Reserve beim Tacho und oberhalb der höchsten Detailstufe', async () => {
  for (const [build, cap] of [['tachoCarStory',820],['sportsCarTrack3d',1000],['sportsCarTrackStory',1000]]) {
    const { beats } = await (await prepareScene({build},1200))();
    if (build === 'tachoCarStory') assert.equal(beats[0].drones,480);
    const car = beats.at(-1);
    assert.equal(car.drones,cap);
    for(const t of [0,car.hold/2,car.hold]) {
      const points=car.pts.map((_,j)=>sample(car,j,t));
      assert.ok(points.every(p=>p.every(Number.isFinite)));
      assert.ok(points.slice(cap).every(p=>p[3]===0));
      assert.ok(points.slice(0,cap).filter(p=>p[3]>0.2).length > 660);
    }
  }
});

test('Amor · links unten beginnt der Bogen, das Herz pulsiert nach dem Treffer, die Federn bleiben sichtbar', async () => {
  for (const n of [300,400,480,1200]) {
    const { beats: [b, swans] } = await (await prepareScene({build:'heartsStory'},n))();
    assert.equal(b.pts.length,n);
    assert.ok(swans);
    const count = name => b.groups.find(g=>g.name===name).count;
    const heart = count('heart'), start = heart+count('bow')+count('string');
    const frame = t => b.pts.map((_,j)=>sample(b,j,t));
    const a=frame(0), c=frame(4.5), d=frame(b.hold);
    const xs=pts=>pts.map(p=>p[0]);
    const width=pts=>Math.max(...xs(pts))-Math.min(...xs(pts));
    assert.ok(Math.max(...xs(a.slice(start,start+count('arrow')))) < Math.min(...xs(a.slice(0,heart))));
    assert.ok(width(c.slice(0,heart))>width(a.slice(0,heart)));
    assert.ok(d.slice(heart,start).every(p=>p[3]===0));
    assert.ok(d.slice(start,start+count('arrow')).some(p=>p[3]===0));
    assert.ok(d[start+count('arrow')-1][3]>0.8);
    assert.ok(d.slice(480).every(p=>p[3]===0));
  }
});

test('Hochzeit · Tunnel und Flügelherz bleiben in beiden 3D-Stufen getrennt und erscheinen je einmal', async () => {
  const wedding = OCCASIONS.find(o=>o.id==='hochzeit');
  for(const id of ['herz-szene','fluegelherz']) {
    const m = wedding.motifs.find(m=>m.id===id);
    assert.equal(unlockAt(m,190),200);
    assert.equal(unlockAt(m,200),null);
    assert.equal(m.tiers.HORIZON.build,m.tiers.ODYSSEY.build);
  }
  for (const [tier,n] of [['HORIZON',200],['ODYSSEY',300],['ODYSSEY',1200]]) {
    const versions = OCCASIONS.find(o=>o.id==='hochzeit').motifs.map(m=>m.tiers[tier]).filter(v=>v?.minDrones<=n);
    for (const build of ['heartTunnel','wingedHeart']) {
      const matches=versions.filter(v=>v.build===build);
      assert.equal(matches.length,1,build+' '+tier);
      const {beats:[b]}=await (await prepareScene(matches[0],n))();
      const k=Math.min(n,480);
      assert.equal(b.pts.length,n);
      assert.ok(b.pts.slice(k).every((_,j)=>sample(b,k+j,1)[3]===0));
      const depths=new Set(b.pts.slice(0,k).map(p=>p[2]));
      if (build==='heartTunnel') assert.equal(depths.size,5);
      else assert.ok(depths.size>5);
    }
    assert.equal(versions.filter(v=>v.build==='heartsStory').length, n>=300 ? 1 : 0);
  }
});

test('Amor · fester Bildausschnitt und ein gemeinsamer, kleiner Puls beim Treffer', async () => {
  const {beats:[b]}=await (await prepareScene({build:'heartsStory'},400))();
  const n=b.groups[0].count;
  const heart=t=>b.pts.slice(0,n).map((_,j)=>sample(b,j,t));
  const first=heart(0);
  const width=pts=>Math.max(...pts.map(p=>p[0]))-Math.min(...pts.map(p=>p[0]));
  const w=width(first);
  for (let i=0;i<=74;i++) {
    const frame=heart(i/10), scale=width(frame)/w;
    assert.ok(scale>=0.99999 && scale<=1.03, 'Größe bei '+i/10);
    for (const [j,p] of frame.entries()) {
      assert.ok(Math.hypot(p[0]-first[j][0],p[1]-first[j][1]) < 0.026, 'Versatz bei '+i/10);
      if (i<40 || i>59) assert.deepEqual(p.slice(0,3),first[j].slice(0,3));
    }
  }
});
