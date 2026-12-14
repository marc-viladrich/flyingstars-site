import test from 'node:test';
import assert from 'node:assert/strict';
import { teaserDirection, moveCamera } from './show-sequence-direction.mjs';
import { loadShow, simulate } from '../../tools/showfolge-takt/messen.mjs';

test('ohne Vorschauschnitt keine eigene Kamera oder Uhr', () => {
  assert.equal(teaserDirection(), null);
});

test('Kamerafahrt beginnt und endet in Ruhe und überschießt ihr Ziel nicht', () => {
  const view = {},
    a = { x: 0, y: 1, s: 7 },
    b = { x: 1, y: -2, s: 2 };
  for (let i = -10; i <= 110; i++) {
    moveCamera(view, a, b, i / 100);
    assert.ok(view.x >= 0 && view.x <= 1 && view.y >= -2 && view.y <= 1);
    assert.ok(view.s >= 2 && view.s <= 7);
    if (i <= 1) assert.ok(Math.abs(view.s - a.s) < 0.0001);
    if (i >= 99) assert.ok(Math.abs(view.s - b.s) < 0.0001);
  }
});

for (const slug of ['bokkenrijders', 'extraschicht-duisburg']) {
  test(slug + ' · lückenlose Schnittliste, statische Rahmen und Standzeiten erst am fertigen Bild', () => {
    const show = loadShow(slug);
    const { boxes, sections } = teaserDirection(show.index.teaser);
    const { frames, segs, dt } = simulate(show);
    assert.equal(boxes.size, show.scenes.length);
    for (const [i, s] of show.scenes.entries()) {
      assert.ok(boxes.has(s.id));
      if (s.part) assert.deepEqual(boxes.get(s.id), boxes.get(show.scenes[i - 1].id));
      const list = sections.get(s.id);
      if (list) {
        assert.equal(list.at(-1).b, show.clips[i].duration);
        for (const q of list) assert.ok(q.a < q.b && (q.seconds > 0 || q.stand));
      }
      const n = show.scenes[i + 1];
      if (n && Math.abs(s.to - n.from) < 0.05 && boxes.get(s.id) !== boxes.get(n.id)) {
        const last = segs[i].at(-1);
        assert.equal(last.kind, 'dark', s.id);
        const travel = frames.filter((f) => !f.loop && f.cur === i && f.tau >= last.a).length * dt;
        assert.ok(travel >= 0.4 && travel < 1.35, s.id + ' ' + travel);
      }
      if (['b04', 'u07', 'u08', 'u10'].includes(s.id)) {
        assert.equal(segs[i].filter((q) => q.stand).length, 1, s.id);
      }
      if (s.id === 'u07') {
        const duration = frames.filter((f) => !f.loop && f.cur === i).length * dt;
        assert.ok(duration > 6 && duration < 8, duration);
      }
    }
  });
}
