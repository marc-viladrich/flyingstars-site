import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { OCCASIONS } from '../../content/show-configurator.js';
import { loadClip } from './showclip.js';
import { createTrackSampler } from '../show-data.js';
import { devilBeat } from './bokkenrijders-quelle.js';
import { prepareScene } from './index.js';

function sample(b, j, t) {
  const p = b.pts[j],
    o = [...p.slice(0, 3), 1, ...p.slice(3)];
  b.live(p, j, t, o);
  return o;
}

test('Statia · die Publikumssicht der drei gerenderten Ausschnitte bleibt bei 3D+ unverzerrt', async () => {
  for (const [id, offset] of [
    ['st-wal', 17],
    ['st-delfin-qualle', 18],
    ['st-vogelflug', 8],
  ]) {
    const {
      beats: [b],
    } = await (
      await prepareScene({ build: 'showclip:' + id + ':swing' }, 1000)
    )();
    const clip = await loadClip(id),
      track = createTrackSampler(clip),
      o = new Float32Array(7);
    assert.ok(clip.is2d);
    assert.equal(b.pts.length, 702);
    assert.equal(b.offstageDrones, 298);
    for (let t = 0; t < b.hold; t += 0.7)
      for (let j = 0; j < 702; j += 21) {
        track(offset + t * 2.2, j, o);
        const p = sample(b, j, t);
        assert.ok(Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) < 1e-6, id + ' ' + t);
      }
  }
});

test('Bokkenrijders · Originalspuren in der Einzelansicht und bei beiden Umbauten, einschließlich der Lichtstärken', async () => {
  const clip = await loadClip('bk-totenkopf');
  assert.equal(clip.is2d, false);
  assert.equal(clip.K, 600);
  const track = createTrackSampler(clip),
    p = new Float32Array(7);
  const {
    beats: [single],
  } = await (
    await prepareScene({ build: 'showclip:bk-totenkopf' }, 800)
  )();
  const { beats } = await (await prepareScene({ build: 'bokkenrijdersStory' }, 800))();
  const { pts } = await devilBeat(600);
  for (const [b, t] of [
    [beats[0], beats[0].hold],
    [beats[4], 0],
  ]) {
    for (let j = 0; j < 600; j++) {
      const o = sample(b, j, t);
      assert.ok(pts[j].slice(0, 3).every((v, h) => Math.abs(o[h] - v) < 1e-6));
    }
  }
  const head = beats[2];
  assert.ok(head.original);
  assert.equal(head.hold, single.hold);
  assert.ok(beats.every((b) => b.pts.length === 600 && b.offstageDrones === 200));
  for (const u of [0, 0.28, 0.53, 0.9, 1])
    for (let j = 0; j < 600; j++) {
      const q = sample(head, j, u * head.hold);
      track(u * clip.duration, j, p);
      assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1e-6);
      assert.deepEqual(q, sample(single, j, u * single.hold));
    }
  for (const k of [1, 3]) {
    const a = beats[k - 1],
      m = beats[k],
      b = beats[k + 1];
    for (let j = 0; j < 600; j++) {
      const i = m.umbau.slotOf[j];
      for (const [x, y] of [
        [sample(a, j, a.hold), sample(m, j, 0)],
        [sample(m, j, m.hold), sample(b, i, 0)],
      ]) {
        assert.ok(x.slice(0, 4).every((v, h) => Math.abs(v - y[h]) < 1e-6));
      }
    }
  }
});

test('Beide AHK-Fassungen beginnen mit zwei Händen und zeigen den vollständigen Griff', async () => {
  const motif = OCCASIONS.flatMap(o=>o.motifs).find(m=>m.id==='handschlag');
  for(const n of [100,120]) {
    const {beats:[b]}=await (await prepareScene(motif.tiers.SPARK,n))();
    assert.equal(b.pts.length,n);
    assert.equal(b.hold,8.4);
    const frame = t => b.pts.map((_,j)=>sample(b,j,t)).filter(p=>p[3]>0.05);
    const a=frame(0), z=frame(b.hold);
    assert.equal(a.length,n);
    assert.ok(z.length>=n*0.8);
    assert.ok(Math.max(...a.map(p=>p[0]))>0.9 && Math.max(...z.map(p=>p[0]))<0.6);
  }
});

test('Porträts · nach dem Lichtlauf ruhen die Originalgesichter', async () => {
  const motif=OCCASIONS.flatMap(o=>o.motifs).find(m=>m.id==='portraets');
  for(const version of Object.values(motif.tiers)) {
    const {beats}=await (await prepareScene(version,300))();
    assert.equal(beats.length,2);
    for(const beat of beats) for(let j=0;j<beat.pts.length;j++){
      assert.deepEqual(sample(beat,j,3.5),sample(beat,j,5));
      assert.deepEqual(sample(beat,j,1).slice(0,3),sample(beat,j,5).slice(0,3));
    }
  }
});
