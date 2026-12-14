import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { builders } from './jubilaeum.js';
import { springer } from './catalog-3d/sport.js';

for (const [build, n, act, water] of [['diveHorizon', 200, 0, -0.55], ['diveStory', 400, 1, -0.6]]) {
  test(build + ' · Armöffnung, Hände vor dem Kopf, Wasserkrone erst beim Eintauchen', async () => {
    const beat = (await builders[build](n)).beats[act];
    const count = beat.groups[0].count, { tags } = springer(count);
    const firstWater = n - beat.groups.at(-1).count;
    let opening = 0, hand = Infinity, head = Infinity, feet = Infinity, spray = Infinity;
    for (let i = 0; i <= beat.hold * 30; i++) {
      const t = i / 30;
      let left = Infinity, right = -Infinity;
      for (const [j, p] of beat.pts.entries()) {
        const o = [...p.slice(0, 3), 1];
        beat.live(p, j, t, o);
        if (j >= firstWater && o[1] > p[1] + 0.13) spray = Math.min(t, spray);
        if (j >= count) continue;
        if (tags[j].startsWith('uarm')) {
          left = Math.min(left, o[2]);
          right = Math.max(right, o[2]);
          if (o[1] <= water) hand = Math.min(t, hand);
        }
        if (tags[j] === 'kopf' && o[1] <= water) head = Math.min(t, head);
        if (tags[j].startsWith('schuh') && o[1] <= water) feet = Math.min(t, feet);
      }
      opening = Math.max(opening, right - left);
    }
    assert.ok(opening > 1.3, String(opening));
    assert.ok(hand < head && head < feet && feet < beat.hold, JSON.stringify({hand, head, feet}));
    assert.ok(spray > hand && spray < feet, JSON.stringify({hand, spray, feet}));
  });
}
