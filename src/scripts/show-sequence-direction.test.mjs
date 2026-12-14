import test from 'node:test';
import assert from 'node:assert/strict';
import { teaserDirection, moveCamera, highlightReel } from './show-sequence-direction.mjs';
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

test('Bokkenrijders · Wind ohne Zeitsprung, Schriftzug mit dem Aufleuchten der Originalspuren', () => {
  const { scenes, clips, index } = loadShow('bokkenrijders');
  const i = scenes.findIndex(s=>s.id==='b09');
  assert.equal(scenes[i].to, scenes[i+1].from);
  const a=clips[i].pos.slice(-1800), b=clips[i+1].pos;
  assert.ok(a.every((v,k)=>Math.abs(v-b[k])<0.002));
  const title = clips.find(c=>c.id==='b19');
  const lights = t => {
    const start = Math.round(t*title.colFps)*title.K;
    return title.col.slice(start,start+title.K).filter(rgb=>Math.max(rgb>>16&255,rgb>>8&255,rgb&255)>50).length;
  };
  assert.equal(lights(0.5),0);
  for(const [t,count] of [[0.625,21],[0.75,202],[0.875,401],[1,551]]) {
    assert.ok(Math.abs(lights(t)-count)<=4, 'BR 114 bei '+t);
  }
  assert.equal(teaserDirection(index.teaser).sections.get('b19')[2].stand[0],1);
});

for (const slug of ['bokkenrijders','extraschicht-duisburg']) {
  test(slug+' · kurzer Schnitt zeigt alle Karten, ohne dunkle Pausen und ohne Zwischenstopp', () => {
    const {index,scenes,clips}=loadShow(slug);
    const reel=highlightReel(index.teaser,scenes);
    assert.deepEqual([...new Set(reel.shots.map(s=>s.i))],scenes.flatMap((s,i)=>s.part?[]:[i]));
    assert.ok(reel.duration>=11 && reel.duration<=16);
    assert.deepEqual(reel.at(reel.duration),reel.at(0));
    let dark=0, prev;
    for(let t=0;t<reel.duration;t+=1/60){
      const {i,tau,progress}=reel.at(t);
      const c=clips[i], start=Math.round(tau*c.colFps)*c.K;
      const lit=c.col.slice(start,start+c.K).filter(rgb=>Math.max(rgb>>16&255,rgb>>8&255,rgb&255)>50).length;
      dark=lit<c.K*0.1?dark+1:0;
      assert.ok(dark<10,'Dunkelpause '+c.id+' '+t);
      assert.ok(progress>=0 && progress<=1);
      if(prev?.i===i) assert.ok(tau>prev.tau && progress>prev.progress);
      prev={i,tau,progress};
    }
    assert.ok(reel.shots.every(s=>s.seconds>=0.95));
  });
}
