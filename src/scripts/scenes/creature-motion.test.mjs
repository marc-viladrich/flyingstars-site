import test from 'node:test';
import assert from 'node:assert/strict';
import { OCCASIONS } from '../../content/show-configurator.js';
import { buildSequence } from '../show-scenes.js';
import { hund } from './catalog-3d/hund.js';
import { headModel, dragonHead } from './catalog-3d/drachenkopf.js';

function frame(beat, t) {
  return beat.pts.map((p, j) => {
    const out = [...p.slice(0, 3), 1];
    beat.live(p, j, t, out);
    return out;
  });
}
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('The lips stay connected and the tongue disappears behind the caught ball', () => {
  for (const n of [200, 400, 480]) {
    const plan = hund.plan(n, '3D+'), shape = plan.geometry(), beat = plan.animate(shape);
    const select = tag => shape.tags.flatMap((name, j) => name === tag ? [j] : []);
    const lip = select('lip'), tongue = select('tongue'), jaw = select('mandible');
    assert.ok(lip.length >= 5 && jaw.length >= 2 && tongue.length >= 3);
    const open = frame(beat, 2.45), caught = frame(beat, 4.2);
    assert.ok(tongue.every(j => open[j][3] > 0.8 && caught[j][3] === 0));
    assert.ok(lip.every(j => open[j][3] > 0.5 && caught[j][3] > 0.5));
    const gap = pose => distance(pose[lip.at(-1)], pose[jaw.at(-1)]);
    assert.ok(gap(open) > gap(caught) + 0.03);
  }
});

test('The dragon has horns, slanted eyes and visible armor before the fire breath', () => {
  for (const n of [300, 700]) {
    const model = headModel(n), pose = frame(dragonHead(n).beats[0], 3.8);
    const visible = tag => model.pts.filter((_, j) => model.tags[j] === tag && pose[j][3] > 0.4);
    assert.ok(visible('horn').some(([x, y]) => x < -0.7 && y > 0.25));
    const eye = visible('auge');
    const crest = dots => Math.max(...dots.map(p => p[1]));
    const inner = eye.filter(p => p[0] < -0.27), outer = eye.filter(p => p[0] > -0.12);
    assert.ok(inner.length && outer.length && crest(outer) > crest(inner) + 0.06);
    if (n >= 400) assert.ok(visible('panzer').length >= 10 && visible('schild').length >= 10);
  }
});

test('Each jet lifts the octopus and the ink detaches from its source', async () => {
  const { builders: squid } = await import('./gross/tintenfisch.js');
  for (const n of [400, 680]) {
    for (const [build, t] of [[squid.octopus3d, 0], [squid.octopusStory, 1.55]]) {
      const beat = build(n).beats.at(-1), count = beat.groups.find(group => group.name === 'tinte').count;
      const ink = time => frame(beat, time).slice(-count);
      const top = time => Math.max(...frame(beat, time).slice(0, -count).map(p => p[1]));
      const early = ink(t + 0.45), late = ink(t + 2.5);
      assert.ok(early[0][3] > 0.5 && early.at(-1)[3] === 0);
      assert.ok(late[0][3] === 0 && late.some(p => p[3] > 0.4));
      assert.ok(top(t + 2.3) > top(t) + 0.18);
      assert.ok(late.every(p => p.every(Number.isFinite)));
    }
  }
});

test('The same sleigh lights continue in the same direction while the landscape assembles into the team', async () => {
  const { sleighModel, teamSleigh } = await import('./gross/schlitten.js');
  const motifs = OCCASIONS.find(o => o.motifs.some(m => m.id === 'rentiersprung')).motifs;
  const i = motifs.findIndex(m => m.id === 'rentiersprung');
  assert.equal(motifs[i - 1].id, 'schlitten');
  const core = teamSleigh();
  for (const n of [600, 700, 760]) {
    const old = sleighModel(n);
    assert.ok(core.every(({ p, tag }, j) => tag === old.tags[j] && distance(old.pts[j], p) < 0.05));
  }
  for (const tier of ['HORIZON', 'ODYSSEY']) {
    const { beats: [solo, team] } = await buildSequence(motifs.slice(i - 1, i + 1), tier, 1000);
    assert.equal(solo.groups[0].name, 'schlitten');
    assert.equal(solo.groups[0].count, core.length);
    assert.deepEqual(team.groups[0], { name: 'schlitten', count: core.length, rigid: true });
    assert.ok(!team.cloud.includes('schlitten') && team.cloud.includes('hirsch'));
    const end = frame(solo, solo.hold), start = frame(team, 0);
    const rear = core.findIndex(q => q.p[0] < -0.65), front = core.findIndex(q => q.p[0] > 0.65);
    assert.ok((end[front][0] - end[rear][0]) * (start[front][0] - start[rear][0]) > 0);
    const n = team.drones, reins = team.groups.find(g => g.name === 'geschirr').count;
    assert.equal(n, 1000);
    assert.equal(team.groups.find(g => g.name === 'kutscher').count, 300);
    const { beats: [small] } = await buildSequence([motifs[i]], tier, 990);
    assert.equal(small.drones, 700);
    assert.ok(!small.groups.some(g => g.name === 'kutscher'));
    const { beats: [large] } = await buildSequence([motifs[i]], tier, 1200);
    assert.equal(large.drones, 1000);
    assert.ok(frame(large, 2).slice(n).every(p => p[3] === 0));
    const hand = n - reins - 1;
    for (let k = 0; k <= 8; k++) {
      const pose = frame(team, k * team.hold / 8);
      const plain = frame(small, k * small.hold / 8);
      // The passenger uses only the new 300 slots. Neither the deer nor
      // the runners change, and the mitten stays at the front harness.
      assert.deepEqual(pose.slice(0, n - reins - 300), plain.slice(0, n - reins - 300));
      const rider = pose.slice(n - reins - 300, n - reins);
      assert.ok(rider.every(p => p[3] > 0.3 && p.every(Number.isFinite)));
      assert.ok(rider.some(p => p[3] < 0.5), 'shadowed folds');
      assert.ok(new Set(rider.map(p => Math.round(p[3] * 100))).size > 15, 'continuous depth shading');
      if (k === 2) {
        const head = start.slice(n - reins - 300, n - reins - 200);
        assert.ok(head.some((p, j) => Math.abs(p[3] - rider[j][3]) > 0.02), 'light follows the head turn');
      }
      assert.ok(Math.max(...rider.map(p => p[2])) - Math.min(...rider.map(p => p[2])) > 0.33);
      const nearRein = tier === 'ODYSSEY' ? n - reins / 2 : n - reins;
      assert.ok(distance(pose[hand], pose[nearRein]) < 0.16);
      assert.ok(pose.slice(n).every(p => p[3] === 0));
      for (const first of [n - reins, n - reins / 2]) {
        const last = first + reins / 2 - 1;
        const nearest = (j, dots) => Math.min(...dots.map(p => distance(pose[j], p)));
        assert.ok(nearest(first, pose.slice(0, core.length)) < 0.13);
        assert.ok(nearest(last, pose.slice(core.length, n - reins)) < 0.09);
      }
    }
  }
});
