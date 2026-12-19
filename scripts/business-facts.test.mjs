import test from 'node:test';import assert from 'node:assert/strict';
import {BUSINESS_FACTS,businessText,businessValue,roundedShowsAllowed} from '../src/content/business-facts.mjs';
import {businessFactsSchema} from '../src/schemas/business-facts.mjs';
import {businessDrift,businessDocuments} from './check-business-drift.mjs';
test('Geschäftsfakten tragen Geltungsbereich und Stand; strukturierte Referenzen und {{facts.*}}-Tokens folgen Änderungen',()=>{
 assert.ok(businessFactsSchema.safeParse(BUSINESS_FACTS).success);
 assert.equal(businessValue({fact:'responseHours',display:'hours'}),'48 h');
 assert.equal(businessValue({fact:'responseHours',display:'hours'},'de',{responseHours:{value:36}}),'36 h');
 assert.equal(businessValue({fact:'showsFloor',display:'plus'}),'150+');
 assert.equal(businessValue({fact:'maxShowDrones'}),'700');
 assert.equal(businessValue({fact:'foundedYear'}),'2021');
 assert.equal(businessValue({fact:'showsPerYear',display:'plus'}),'30+');
 assert.equal(businessText('Über {{facts.showsFloor}} ({{facts.showsFloor.plus}}), max {{facts.maxShowDrones}}, seit {{facts.foundedYear}}, {{facts.showsPerYear.plus}}/Jahr, {{facts.showsTotal}}, {{facts.renewablePercent}}, {{facts.droneWeightGrams}}g','de'),'Über 150 (150+), max 700, seit 2021, 30+/Jahr, 178, 100 %, 300g');
 assert.equal(businessText('{{facts.renewablePercent}} green electricity','en'),'100% green electricity');
 assert.equal(factText('{{facts.showsFloor.plus}} Shows seit {{facts.foundedYear}}','de'),'150+ Shows seit 2021');
 assert.ok(roundedShowsAllowed(150));assert.ok(!roundedShowsAllowed(178));
});
test('Prosa-Driftbericht erfasst alle aktuellen Blätter und meldet zentrale sowie lokale Wertänderungen',()=>{
 const docs=businessDocuments(),result=businessDrift(docs);assert.deepEqual(result.drift,[]);assert.ok(result.checked.length>=40);
 // Ohne Fließtext-Verwendung kann nichts abweichen. Diese Menge ist ausdrücklich: die Flughöhe steht seit Moritz' Texten
 // (Runde 4, 15.11.2026) in keinem Text mehr; kehrt sie zurück, prüft der Wächter sie wieder. Das Drohnengewicht (rund
 // 300 g) stand nur in der Säule „Gebaut in der EU“ der Startseite, die seit Runde 14 (21.11.2026, Moritz) entfällt.
 const used=new Set(result.checked.map(d=>d.fact));
 // Neben ungenutzten Fakten (droneWeightGrams, maxAltitudeMetres) stehen die zentralen Kennzahlen (responseHours,
 // renewablePercent, showsTotal, showsFloor, maxShowDrones, foundedYear, showsPerYear, planningWeeksMin/Max,
 // setupLeadHours, offerDronesMin/Max) jetzt über {{facts.*}} / {fact} als SSOT statt als hartcodierte Prosa.
 assert.deepEqual(Object.keys(BUSINESS_FACTS).filter(fact=>!used.has(fact)),['responseHours','renewablePercent','droneWeightGrams','maxAltitudeMetres','showsTotal','showsFloor','maxShowDrones','foundedYear','showsPerYear','planningWeeksMin','planningWeeksMax','setupLeadHours','offerDronesMin','offerDronesMax']);
 for(const fact of Object.keys(BUSINESS_FACTS).filter(fact=>used.has(fact))){
  const changed=structuredClone(BUSINESS_FACTS);changed[fact].value++;
  assert.ok(businessDrift(docs,changed).drift.some(d=>d.fact===fact),fact);
 }
 assert.equal(businessDrift([{file:'new.yaml',path:['text'],text:'Wir antworten innerhalb von 49 Stunden.'}]).drift.length,1);
 // Gewicht nach Geltungsbereich: Outdoor-Drohne (rund 300 g) und Indoor-Obergrenze (unter 200 g) sind getrennte Fakten
 const weight=(file,text)=>businessDrift([{file,path:['text'],text}]).drift.map(d=>d.fact);
 assert.deepEqual(weight('src/content/pages/drohnenshow-indoor.yaml','Die Drohnen wiegen unter 200 Gramm.'),[]);
 assert.deepEqual(weight('src/content/pages/nachhaltigkeit.yaml','Unsere Drohnen wiegen rund 300 Gramm.'),[]);
 assert.deepEqual(weight('src/content/pages/nachhaltigkeit.yaml','Unsere Drohnen wiegen 200 Gramm.'),['droneWeightGrams']);
 assert.deepEqual(weight('src/content/pages/drohnenshow-indoor.yaml','Die Drohnen wiegen 300 Gramm.'),['indoorDroneWeightMaxGrams']);
 assert.deepEqual(weight('src/content/faq/funktion.md','Indoor-Drohnen wiegen 300 Gramm.'),['indoorDroneWeightMaxGrams']);
});

import {factText} from '../src/content/show-extras.mjs';
test('Unbekannte Faktenplatzhalter brechen die Projektion ab',()=>{
 for(const token of ['{{unknown.value}}','{{contact.constructor}}','{{project.constructor.name}}','{{project.puma-bundesliga.constructor}}','{{project.puma-bundesliga.drones.unknown}}','{{duration.outdoor.missing}}','{{offer.indoor.missing}}','{{facts.constructor}}','{{facts.missing}}','{{facts.showsFloor.unknown}}'])assert.throws(()=>factText(token),/Unbekannt/);
});
