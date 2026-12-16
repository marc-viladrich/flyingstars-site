import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { unpackClip } from './show-data.js';
import { paceSegments } from './show-sequence-pace.mjs';
import { storyWindows, createStorySweep, STORY_WAVE } from './show-story.mjs';

test('Alle erzählten Motive beginnen im Licht, auch Folgeteile und reine Bewegung', () => {
  const projects = new URL('../content/projects/', import.meta.url);
  for (const file of readdirSync(projects).filter(f => f.endsWith('.md'))) {
    const { showcase } = JSON.parse(readFileSync(new URL(file, projects), 'utf8').split('---')[1]);
    if (!showcase?.sequence) continue;
    const url = new URL('../../public' + showcase.sequence.src, import.meta.url);
    const { scenes } = JSON.parse(readFileSync(url));
    for (const { scene } of showcase.story) {
      if (!scene) continue;
      const ids = scene.split(' ');
      const first = scenes.findIndex(s => s.id === ids[0]);
      let last = scenes.findIndex(s => s.id === ids.at(-1));
      assert.ok(first >= 0 && last >= first, file + ' ' + scene);
      while (scenes[last + 1]?.part) last++;
      for (const s of scenes.slice(first, last + 1)) {
        const clip = unpackClip(readFileSync(new URL(url.href.replace(/\.json$/, '/' + s.id + '.fsb'))));
        clip.pace = paceSegments(clip, s.gaps);
        const shots = storyWindows(s, clip);
        const name = file + ' ' + s.id;
        assert.ok(shots.length, name);
        for (const { from, to } of shots) {
          assert.ok(from >= 0 && from <= to && to <= clip.duration, name);
          assert.ok(!clip.pace.some(p => p.kind === 'dark' && p.a < to && p.b > from), name);
          if (s.storyStill || s.stillFade) assert.equal(from, s.still, name);
          else if (clip.pace.some(p => p.stand)) {
            assert.ok(clip.pace.some(p => p.stand && from >= p.stand[0] && from < p.stand[1]), name);
          } else assert.ok(clip.pace.some(p => p.kind === 'move' && from >= p.a && from < p.b), name);
        }
      }
    }
  }
});

test('Der Sweep wechselt am dunklen Schnitt ohne Punktflug und ist in unter einer Sekunde fertig', () => {
  assert.ok(STORY_WAVE > .185 && 2 * STORY_WAVE < 1);
  const lit = new Float32Array([-.38,0,12,22,32,1, .38,0,42,52,62,.7]);
  const original = lit.slice(), view = { x:0, y:0, s:1 }, room = { w:1, h:1 };
  const sweep = createStorySweep(2);
  const frame = t => sweep(lit, t, view, room).slice();
  assert.deepEqual(frame(-STORY_WAVE), original);
  assert.deepEqual(frame(STORY_WAVE), original);
  const leaving = frame(-STORY_WAVE / 2), entering = frame(STORY_WAVE / 2);
  assert.ok(leaving[5] < leaving[11] && entering[5] > entering[11]);
  for (const o of [0,6]) {
    assert.equal(frame(0)[o+5], 0);
    for (const f of [leaving, entering]) assert.deepEqual(f.slice(o,o+5), original.slice(o,o+5));
  }
  assert.deepEqual(lit, original);
});
