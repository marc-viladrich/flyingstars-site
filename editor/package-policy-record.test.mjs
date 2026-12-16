import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {factFixture} from './test/fact-fixture.mjs';
import {money} from '../src/lib/price.mjs';
import {percent} from '../src/content/offer-core.mjs';
// Preismodell 2027 (12.12.2026): die Preisseite zeigt Design-Stufen statt Pakete. Eine Änderung im Preismodell
// (src/content/price-model.json) erreicht Preisformel, Stufenkarte und Beispielpreise; eine Änderung der Vorschau-Politik
// (preview-policy.json) ändert keinen Preis.
test('Preismodell-Änderung projiziert Basispreis, Ab-Preis, Form und Farbe der Stufe; Vorschau-Politik ändert keinen Preis',async t=>{
 const proof=await factFixture(t),model=JSON.parse(await readFile(path.join(proof.dir,'src/content/price-model.json'),'utf8'));
 const base={...model.base,price:8000};
 await proof.save('site/price-model',{base,tiers:[{...model.tiers[0],orb:'torus',color:[10,20,30]},...model.tiers.slice(1)]});
 const policy=JSON.parse(await readFile(path.join(proof.dir,'src/content/preview-policy.json'),'utf8'));
 const state=await proof.save('site/preview-policy',{extension:{...policy.extension,add:600}});
 const artifact=await proof.build(state.head);
 // Preismodell 2027 (14.12.2026): kein Ab-Rabatt mehr, Ab-Preis = Listenpreis (listPrice in price-model.mjs) für die
 // Basis-Drohnenzahl der Stufe „Freie Hand“: Basispreis + Drohnen über der Basis × perDrone + Stufenaufschlag.
 const from=base.price+(100-base.drones)*model.perDrone+model.tiers[0].surcharge;
 assert.equal(from,8000);
 const early=model.discounts.early;assert.equal(typeof early.percent,'number');
 for(const locale of ['de','en','nl']){
  const prefix=locale==='de'?'':locale+'/';
  const pricing=await readFile(path.join(artifact.site,prefix,'drohnenshow-preise/index.html'),'utf8');
  const section=(id)=>pricing.split(`id="${id}"`)[1]?.split('</section>')[0]??'';
  assert.match(section('pakete'),/data-orb="torus" data-color="10,20,30" data-n="100"/,`${locale}: Figur der Stufe Freie Hand`);
  assert.ok(section('preis').includes(money(8000,locale)),`${locale}: Basispreis in der Preisformel`);
  assert.ok(section('beispielpreise').includes(money(from,locale)),`${locale}: Ab-Preis für 100 Drohnen in den Beispielpreisen`);
  assert.ok(section('beispielpreise').includes(percent(early.percent,locale).replace(' ','\u00a0')),`${locale}: Frühbucherrabatt in der Preisformel`);
  // Die Vorschau-Politik schreibt das Preismodell nicht um
  const stored=JSON.parse(await readFile(path.join(proof.dir,'src/content/price-model.json'),'utf8'));
  assert.equal(stored.base.price,8000);assert.equal(stored.perDrone,model.perDrone);
 }
});
