import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { cuts, selection, reelCards, withHeroCut } from '../../../src/content/show-reels.mjs';
import { createSweep } from '../../../src/scripts/show-reel-sweep.mjs';
import { highlightReel } from '../../../src/scripts/show-sequence-direction.mjs';

const root = new URL('../../../public/media/projekte/', import.meta.url);

test('Jede vorhandene Showfolge hat einen prüfbaren Schnitt', () => {
  const sources = readdirSync(root, { withFileTypes:true })
    .filter(x => x.isDirectory() && readdirSync(new URL(x.name+'/',root)).includes('showfolge.json'));
  assert.deepEqual(Object.keys(cuts).sort(), sources.map(x => x.name).sort());
});

for (const slug in cuts) test(slug + ' · echte Spuren, lesbare Einstellungen und Lichtwechsel bis zur Schleife', () => {
  const index = withHeroCut(slug+'/showfolge.json', JSON.parse(readFileSync(new URL(slug+'/showfolge.json', root))));
  const plan = selection(slug, index);
  const titles = index.scenes.filter(s=>!s.part && !s.storyOnly).map(s=>s.id);
  const scenes = reelCards(index, titles);
  if (slug === 'extraschicht-duisburg') {
    assert.equal(scenes[0].id, 'u02');
    assert.ok(!scenes.some(s => s.id === 'u01'));
    assert.equal(index.scenes[0].id, 'u01');
  }
  if (slug === 'nfl') assert.equal(scenes.at(-1).title, 'n09');
  const reel = highlightReel(plan, scenes);
  assert.ok(reel.duration > 11 && reel.duration <= 16);
  assert.deepEqual([...new Set(reel.shots.map(q => q.i))],scenes.map((_,i)=>i));
  for (const { id } of scenes) {
    const file = new URL(slug+'/showfolge/'+id+'.fsb',root);
    const bytes = brotliDecompressSync(readFileSync(new URL(file.href+'.br')));
    assert.equal(bytes.readUInt32BE(),0x46534202);
    assert.ok(bytes.equals(readFileSync(file)));
  }

  const lit = new Float32Array([-.38,0,12,22,32,1, .38,0,42,52,62,.7]);
  const original = lit.slice(), view = { x:0, y:0, s:1 }, room = { w:1, h:1 };
  const filter = createSweep(reel,2);
  const frame = t => filter(lit,t % reel.duration,view,room).slice();
  for (const {start,end,seconds} of reel.shots) {
    assert.ok(seconds >= .95);
    assert.deepEqual(frame(start+.2),original);
    assert.deepEqual(frame(end-.2),original);
    assert.equal(frame(start)[5],0);
    assert.equal(frame(end)[11],0);
    const coming = frame(start+.09), going = frame(end-.09);
    assert.ok(coming[5] > coming[11] && going[5] < going[11]);
    let previous = frame(end-.2);
    for(let j=1; j<=48; j++) {
      const t = (end-.2+j/120+reel.duration) % reel.duration;
      const next = frame(t);
      for (const k of [5,11]) assert.ok(Math.abs(previous[k]-next[k]) < .14);
      previous = next;
    }
  }
  assert.deepEqual(lit,original);
});

test('Die Karten aller Sprachfassungen zeigen auf den richtigen Clip und das Bild der Gruppe', () => {
  const sources = new URL('../../../src/content/projects/',import.meta.url);
  for (const locale of ['./','en/','nl/']) {
    const dir = new URL(locale,sources);
    const found = new Set();
    for (const file of readdirSync(dir).filter(name=>name.endsWith('.md'))) {
      const article = JSON.parse(readFileSync(new URL(file,dir),'utf8').split('---')[1]);
      const src = article.showcase?.sequence?.src;
      if (!src) continue;
      const slug = src.split('/').at(-2);
      found.add(slug);
      const raw = JSON.parse(readFileSync(new URL(slug+'/showfolge.json',root)));
      const index = withHeroCut(src,raw), titles = article.showcase.setlist.at(-1).items.map(s=>s.value);
      assert.deepEqual(index.scenes,raw.scenes);
      assert.equal(index.scenes.filter(s=>!s.storyOnly&&!s.part).length,titles.length);
      const cards = reelCards(index,titles);
      assert.deepEqual(cards.map(s=>s.id),[...new Set(index.teaser.reel.map(([id])=>id))]);
      for (const card of cards) {
        assert.ok(card.title?.trim(),file+' '+card.id);
        assert.ok(readFileSync(new URL(slug+'/showfolge/'+card.thumb+'.webp',root)).length>0);
      }
    }
    assert.deepEqual(found,new Set(Object.keys(cuts)));
  }
});

test('Berlin · der Anflug bleibt sichtbar, der Stillstand an der Deutschlandkontur dauert unter 0,2 s', () => {
  const raw = JSON.parse(readFileSync(new URL('nfl/showfolge.json', root)));
  const index = withHeroCut('nfl/showfolge.json',raw);
  const cards = reelCards(index,[]);
  const reel = highlightReel(index.teaser,cards);
  const flight = reel.shots.find(s=>cards[s.i].id==='n03');
  assert.ok(flight.from < 10 && flight.to >= 22);
  let hold = 0;
  for (let t=flight.start;t<flight.end;t+=1/60) if (reel.at(t).tau >= 21.5) hold += 1/60;
  assert.ok(hold < .2, 'Standzeit '+hold);
});
