import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {factFixture} from './test/fact-fixture.mjs';
import {money} from '../src/lib/price.mjs';
import {createTranslator} from '../src/i18n/ui.mjs';
test('Sonderangebote: gespeicherte Preise projizieren sich in Upgrades, Anlass-Preis und FAQ',async t=>{
 const proof=await factFixture(t),data=JSON.parse(await readFile(path.join(proof.dir,'src/content/show-extras.json'),'utf8'));
 const state=await proof.save('site/show-extras',{film:{...data.film,price:{...data.film.price,amount:1200}},schweiz:{...data.schweiz,price:{...data.schweiz.price,amount:2200}},indoor:{...data.indoor,price:{...data.indoor.price,amount:16000},drones:{min:25,max:55},ceilingMin:4}});
 const artifact=await proof.build(state.head);
 for(const locale of ['de','en','nl']){
  const prefix=locale==='de'?'':locale+'/';
  const pricing=await readFile(path.join(artifact.site,prefix,'drohnenshow-preise/index.html'),'utf8');
  const extraPrice=id=>new RegExp(`<span\\b[^>]*id="x-${id}-p"[^>]*>([^<]*)</span>`).exec(pricing)?.[1];
  for(const [id,amount]of [['film',1200],['indoor',16000]]){
   assert.ok(extraPrice(id)?.includes(money(amount,locale)),`${locale}: ${id}`);
  }
  // Seit Formular Runde 8 (4d76a64a, 03.12.2026, Option B) zeigt das Raster den gespeicherten Schweiz-Aufpreis;
  // seit Preismodell 2027 (281b8b7e, 12.12.2026, Flo: „Schweiz ab 1.900 €“) als Ab-Preis.
  assert.equal(extraPrice('schweiz'),createTranslator(locale)('preise.x.from',{price:money(2200,locale)}));
  assert.equal(state.records.find(record=>record.id==='site/show-extras').data.schweiz.price.amount,2200);
  const indoor=await readFile(path.join(artifact.site,prefix,'drohnenshow-indoor/index.html'),'utf8');
  assert.ok(indoor.includes(money(16000,locale)));assert.ok(indoor.includes('25–55'));assert.ok(!indoor.includes('{{offer.'));
  const faq=await readFile(path.join(artifact.site,prefix,'faq/index.html'),'utf8');assert.ok(faq.includes(money(16000,locale)));assert.ok(!faq.includes('{{offer.'));
  const wedding=await readFile(path.join(artifact.site,prefix,'drohnenshow-hochzeit/index.html'),'utf8');assert.ok(wedding.includes(money(1200,locale,{style:'suffix'})));
 }
});
