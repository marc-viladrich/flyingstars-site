import '../../../scripts/show-node-env.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogScene, flatVariant } from './catalog.js';
import { prepareScene } from './index.js';
import { MASKS_2D, bulb2d, clover2d, notes2d, shield, trophy2d } from '../show-shapes.js';
import { GOLD, RED } from '../show-motion.js';

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function nearestRatio(points) {
  const nn = points.map((p, i) => points.reduce((d, q, j) => i !== j ? Math.min(d, distance(p, q)) : d, Infinity));
  const typical = [...nn].sort((a, b) => a - b)[nn.length >> 1];
  return Math.min(...nn) / typical;
}

const red = (p) => p[3] > 170 && p[4] < 60 && p[5] < 60;
const pose = (beat, t) => beat.pts.flatMap((p, i) => {
  const out = [...p.slice(0, 3), 1];
  beat.live(p, i, t, out);
  return out[3] > 0.05 ? [[out[0], out[1], out[2], ...p.slice(3, 6)]] : [];
});

test('both eyes on each 2D bat survive sampling and remain lit in flight', async () => {
  const key = 'fledermaeuse';
  for (const n of [100, 150, 300]) {
    const variant = flatVariant(key, n, 'SPARK');
    const file = new URL(`../../../public/media/katalog/${variant.id}.json`, import.meta.url);
    const eyes = JSON.parse(readFileSync(file, 'utf8')).points.filter(red);
    const [beat] = (await catalogScene(key, 'SPARK', n, '')).beats;
    assert.equal(eyes.length, 6, 'the source contains three eye pairs');
    const resting = pose(beat, 0).filter(red);
    assert.equal(resting.length, eyes.length);
    for (const eye of eyes) assert.ok(resting.some((p) => distance(p, eye) < 1e-8), `missing eye at ${eye.slice(0, 2)}`);
    for (const t of [0.6, 2, 4, 5.4]) assert.equal(pose(beat, t).filter(red).length, eyes.length);
  }
});

function faceCoordinates(points, [cx, cy, tilt]) {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return points.map(([x, y]) => [(x - cx) * c + (y - cy) * s, (y - cy) * c - (x - cx) * s]);
}

test('each 2D theatre mask has a complete rim, readable eyes and mouth, and space to sway', async () => {
  for (const n of [100, 150, 280, 399]) {
    const render = await prepareScene({ build: 'masks', caption: '' }, n);
    const [beat] = (await render()).beats;
    const groups = [[MASKS_2D.tragedy, RED, true], [MASKS_2D.comedy, GOLD, false]];
    for (const [center, color, sad] of groups) {
      const points = faceCoordinates(beat.pts.filter((p) => color.every((v, k) => p[k + 3] === v)), center);
      const eyes = points.filter(([x, y]) => Math.abs(x) < 0.3 && y > 0.025 && y < 0.24);
      for (const side of [-1, 1]) assert.ok(eyes.filter(([x]) => x * side > 0.06).length >= 2, `eye ${side} at ${n}`);
      const mouth = points.filter(([x, y]) => Math.abs(x) < 0.26 && y > -0.39 && y < -0.1);
      assert.ok(mouth.length >= 5, `mouth at ${n}`);
      const mouthMiddle = mouth.reduce((a, b) => Math.abs(a[0]) < Math.abs(b[0]) ? a : b);
      assert.ok((mouthMiddle[1] - mouth[0][1]) * (sad ? 1 : -1) > 0.06, `expression at ${n}`);
      const rim = points.filter((p) => !eyes.includes(p) && !mouth.includes(p));
      const steps = rim.map((p, i) => distance(p, rim[(i + 1) % rim.length]));
      assert.ok(Math.max(...steps) < 1.3 * (steps.reduce((a, b) => a + b) / steps.length), `rim gap at ${n}`);
    }
    for (const t of [0, 1.75, 3.5, 5.25]) {
      assert.ok(nearestRatio(pose(beat, t)) > 0.6, `overlapping points at ${n}, t=${t}`);
    }
  }
});

test('2D contour crossings have space between lit points and preserve the fleet size', () => {
  for (const shape of [bulb2d, clover2d, notes2d, shield, trophy2d]) {
    for (const n of [100, 150, 200, 280, 360]) {
      const points = shape(n);
      assert.equal(points.length, n, `${shape.name} at ${n}`);
      assert.ok(nearestRatio(points) > 0.35, `${shape.name} at ${n}`);
    }
  }
});

test('2D holiday and helicopter contours stay separated while moving and cap their light budget', async () => {
  for (const [key,limit] of [['palme',120],['strandliege',150],['hubschrauber',150]]) {
    for (const n of [limit, 300]) {
      const [beat] = (await catalogScene(key, 'SPARK', n, '')).beats;
      assert.equal(beat.pts.length,n);
      for (let frame=0; frame<25; frame++) {
        const points = pose(beat,frame/5);
        assert.ok(points.length >= limit*.94 && points.length <= limit, key);
        const ratio = nearestRatio(points);
        assert.ok(ratio > .51, key+' at '+frame/5+' s: '+ratio);
      }
    }
  }
});

test('the 2D sample logo lights only the dots in the FlyingStars mark', async () => {
  const logo = JSON.parse(readFileSync(new URL('../../data/logo-dots.json', import.meta.url), 'utf8'));
  for (const n of [100,170,300]) {
    const [beat] = (await (await prepareScene({build:'logo', caption:''},n))()).beats;
    assert.equal(beat.pts.length,n);
    for (const t of [0,1.5,3.8]) {
      assert.deepEqual(pose(beat,t).map(([x,y,,...rgb]) => [x,y,...rgb]),logo.dots);
    }
  }
});
