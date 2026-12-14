import test from 'node:test';
import assert from 'node:assert/strict';
import { createCameraTravel, mixTracks, resetAfterDip } from './show-sequence-transition.mjs';
import { readFileSync } from 'node:fs';

test('Statia · Fahrt zwischen den Rahmen s06 und s07 beginnt und endet in Ruhe', () => {
  const { scenes } = JSON.parse(readFileSync(new URL('../../public/media/projekte/statia-oranjestad/showfolge.json', import.meta.url)));
  function target(id) {
    const { box: [[l, b], [r, t]], zoom } = scenes.find(s => s.id === id);
    return { x: (l+r)/2, y: (b+t)/2, s: zoom * Math.min(1080/(r-l), 621/(t-b)) };
  }
  const advance = createCameraTravel(), a = target('s06'), b = target('s07');
  for (const dpr of [1, 1.5, 2]) {
    const view = { ...a, s: a.s*dpr }, aim = { ...b, s: b.s*dpr };
    const screen = () => [view.x * view.s / dpr, view.y * view.s / dpr, .5 * view.s / dpr];
    let last = screen(), delta = [0,0,0];
    for (let frame = 0; frame < 100; frame++) {
      advance(view, aim, 1/60, dpr);
      const pos = screen(), velocity = pos.map((n,i) => n-last[i]);
      assert.ok(Math.hypot(...velocity.map((n,i) => n-delta[i])) < 2.5);
      if (!frame || frame >= 60) assert.ok(Math.hypot(...velocity) < .25);
      last = pos;
      delta = velocity;
    }
    assert.ok(Math.abs(view.s-aim.s) < 1e-8 && Math.abs(view.x-aim.x) < 1e-8 && Math.abs(view.y-aim.y) < 1e-8);
  }
});

test('Keine Resthelligkeit aus einer anderen Szene nach einem Wechsel über Schwarz', () => {
  const lit = new Float32Array([1,0,255,255,0,.13]);
  const next = new Float32Array([-1,0,0,0,255,0]);
  const previous = new Float32Array([.8]);
  resetAfterDip(lit, next, previous);
  assert.deepEqual(lit, next);
  assert.equal(previous[0], 0);
});

test('Lichtwechsel während der Überblendung ändern die Bahn nicht', () => {
  const a = new Float32Array([0,0,255,0,0,1, 0,0,255,0,0,1]);
  const b = new Float32Array([1,1,0,0,255,1, 1,1,0,0,255,0]);
  const out = new Float32Array(12), lit = a.slice(), paths = new Uint8Array(2), xf = {};
  for (let i=0; i<=60; i++) {
    if (i===24) { b[5]=0; b[11]=1; }
    if (i===47) b[5]=1;
    mixTracks(a,b,out,lit,paths,xf,i/60);
    assert.ok(Math.abs(out[0]-i/60)<1e-6);
    assert.equal(out[6],i<30?0:1);
    if(i===30) { assert.equal(out[11],0); assert.equal(lit[11],0); }
  }
  assert.deepEqual(out,b);
});

test('Statia · zusammengehörige Motive teilen die Kamera, das breite Schiff bleibt vollständig', async () => {
  const { sharedFrames } = await import('./show-sequence-transition.mjs');
  const { scenes } = JSON.parse(readFileSync(new URL('../../public/media/projekte/statia-oranjestad/showfolge.json', import.meta.url)));
  const frames = sharedFrames(scenes, (i,j) => scenes[i].to === scenes[j].from, 16/9);
  assert.equal(frames.get('s02'), frames.get('s03'));
  assert.notEqual(frames.get('s11'), frames.get('s12'));
  for (const { id, box: [[l,b],[r,t]] } of scenes) {
    const [[x,y],[u,v]] = frames.get(id);
    assert.ok(x <= l && y <= b && u >= r && v >= t);
    assert.ok(Math.max((r-l)*9/16,t-b) >= .75 * Math.max((u-x)*9/16,v-y));
  }
});
