import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {builtPage} from './test/built-page.mjs';
import {factFixture} from './test/fact-fixture.mjs';
test('Editor-Showzeiten ändern Startseite, Konfigurator, FAQ und Indoor-Fakten in allen drei Sprachen',async t=>{
 const proof=await factFixture(t);
 const state=await proof.save('site/show-duration',{outdoor:{min:11,max:24,typical:14},indoor:{min:6,max:9}});
 const artifact=await proof.build(state.head);
 for(const locale of ['','en/','nl/']){
  // Die Startseite nennt seit Moritz' Text (15.11.2026) nur die Outdoor-Höchstdauer (Ablauf und Zeitstrahl)
  const home=await readFile(path.join(artifact.site,locale,'index.html'),'utf8');
  assert.match(home,/24 (?:Min|min)/);assert.doesNotMatch(home,/25 (?:Min|min)/);
  const pricing=await readFile(builtPage(artifact.site,'/drohnenshow-preise/',locale),'utf8');
  // Preismodell 2027 (12.12.2026): unter dem Ab-Preis steht der Preishinweis; die Liste „Immer dabei“ nennt die
  // Mindest-Showzeit aus show-duration (ui.json: „Mindestens {min} Minuten Showzeit, im Schnitt 10–15 Minuten.“)
  assert.match(pricing,/cfg-always-list[^>]*>[\s\S]*?(?:Mindestens|At least|Minimaal) 11 (?:Minuten|minutes|minuten) /);
  const faq=await readFile(builtPage(artifact.site,'/faq/',locale),'utf8');
  assert.match(faq,/14(?:[ \u00a0]|&nbsp;)(?:Minuten|minutes|minuten)/);assert.match(faq,/6 (?:bis|to|tot) 9/);
  const indoor=await readFile(builtPage(artifact.site,'/drohnenshow-indoor/',locale),'utf8');
  assert.match(indoor,/<dd[^>]*class="fact-value"[^>]*>(?:<span[^>]*>)?6–9/);
  assert.ok(!indoor.includes('{{duration.'));assert.ok(!faq.includes('{{duration.'));
  const markers=[...faq.matchAll(/data-afe="([^"]+)"/g)].map(match=>JSON.parse(match[1].replaceAll('&quot;','"').replaceAll('&amp;','&'))).flatMap(value=>value.markers??[value]);
  assert.ok(markers.some(marker=>marker.kind==='field'&&marker.mode==='panel'&&marker.address.part==='body'),'FAQ bearbeitet ihre Vorlage im Panel statt aufgelöste Dauerwerte zurückzuschreiben');
 }
});
