import assert from 'node:assert/strict';
import test from 'node:test';
import { LADDER, QUALITY, isAsset, renditionSrc, stepFor } from '../src/lib/asset-renditions.mjs';

const sha = 'a'.repeat(64);

test('a requested width rounds up to the next step and never enlarges the original', () => {
  assert.equal(stepFor(2400, 650), 720);
  assert.equal(stepFor(2400, 960), 960);
  assert.equal(stepFor(2400, 3000), 1920);
  assert.equal(stepFor(900, 960), undefined, 'Original ist kleiner als die Stufe: Original ausliefern');
  assert.equal(stepFor(960, 960), undefined, 'gleich breit: kein Umrechnen');
});

test('renditions live under /assets/r/ with source hash and width', () => {
  assert.ok(isAsset(`/assets/${sha}.webp`));
  assert.ok(!isAsset('/media/wordpress/x.jpg'));
  assert.equal(renditionSrc(`/assets/${sha}.webp`, 720), `/assets/r/${sha}-720.webp`);
  assert.throws(() => renditionSrc('/media/x.webp', 720));
});

test('steps cover cards, columns and full-width heroes; quality stays in the agreed range', () => {
  assert.deepEqual(LADDER, [...LADDER].sort((a, b) => a - b));
  assert.ok(LADDER[0] <= 320 && LADDER.at(-1) >= 1920);
  assert.ok(QUALITY >= 60 && QUALITY <= 75);
});
