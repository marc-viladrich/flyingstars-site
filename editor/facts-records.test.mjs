import {reviewedRequest} from './test/requests.mjs';
import {contentData} from '../src/i18n/transaction.mjs';
import {codecs} from 'astro-frontend-editor/runtime/extensions';
import test from 'node:test';import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {i18nFixture} from './i18n-test-fixture.mjs';
import {builtPage} from './test/built-page.mjs';
import {NativeBuilder} from 'astro-frontend-editor/runtime';
test('Ein natives AFE-Speichern von Person und Projektfakten erreicht die echten DE/EN/NL-Ausgaben und ihre Besitzer',async t=>{
 const {source:dir,store}=await i18nFixture(t);
 t.after(()=>store.sync.close());
 const state=await store.state(),person=state.records.find(r=>r.id==='person/florian-becker'),facts=state.records.find(r=>r.id==='site/project-facts');
 assert.ok(person);assert.ok(facts);
 const before={};for(const locale of ['','en/','nl/'])for(const name of ['index','ueber-uns']){const f=`src/content/pages/${locale}${name}.yaml`;before[f]=await readFile(path.join(dir,f),'utf8');}
 // Seit 0a6c8e7e (27.11.2026) liegen die Relaunch-Medien selbst gehostet unter /media/wordpress/: dasselbe Quellbild wie Ronja
 const photo=JSON.parse(await readFile(path.join(dir,'src/content/people/ronja-donsbach.json'),'utf8')).image.src;
 assert.match(photo,/^\/media\/wordpress\//);
 const saved=await store.save(reviewedRequest(state,[
  [person.id,['name'],'Beweisname'],[person.id,['image','src'],photo],
  ...Object.entries({drones:101,client:'Beweiskunde',location:'Beweisort',date:'2022-11-12'}).map(([key,value])=>[facts.id,['puma-bundesliga',key],value]),
 ]));
 for(const [f,raw]of Object.entries(before))assert.deepEqual(contentData(codecs.yaml.parse(await readFile(path.join(dir,f),'utf8'))),contentData(codecs.yaml.parse(raw)),'Personen-/Faktenänderung bestätigt betroffene Nachweise und erhält alle Team-Bios und Sprachtexte');
 const persisted=JSON.parse(await readFile(path.join(dir,'src/content/people/florian-becker.json'),'utf8'));assert.equal(persisted.name,'Beweisname');assert.equal(persisted.image.src,photo);
 const builder=new NativeBuilder(store,path.join(dir,'artifacts'),{editor:true,origin:'https://flyingstars.art',env:{...process.env,AFE_STATE_DIR:path.join(dir,'build-state'),FLYINGSTARS_OFFLINE_MEDIA:'1'}}),artifact=await builder.prepare(saved.head);
 const markers=html=>[...html.matchAll(/data-afe="([^"]+)"/g)].flatMap(m=>{const parsed=JSON.parse(m[1].replaceAll('&quot;','"').replaceAll('&amp;','&'));return parsed.markers??[parsed];});
 for(const locale of ['','en/','nl/']){
  const home=await readFile(builtPage(artifact.site,'/',locale),'utf8'),about=await readFile(builtPage(artifact.site,'/ueber-uns/',locale),'utf8'),contact=await readFile(builtPage(artifact.site,'/kontakt/',locale),'utf8'),blog=await readFile(builtPage(artifact.site,'/blog/2025-01-14-wie-funktioniert-drohnenshow-drohne/',locale),'utf8'),puma=await readFile(builtPage(artifact.site,'/referenzen/puma-bundesliga/',locale),'utf8');
  const evidence=path.join(process.env.AFE_STATE_DIR??dir,'facts-proof');await mkdir(evidence,{recursive:true});for(const [name,html]of Object.entries({home,about,contact,blog,puma}))await writeFile(path.join(evidence,`${locale.replace('/','')||'de'}-${name}.html`),html);
  for(const html of [home,about,contact,blog])assert.ok(html.includes('Beweisname'),locale+': Person erreicht alle Verbraucher');
  const cards=[...home.matchAll(/<li\b[^>]*class="[^"]*\bmember\b[^"]*"[^>]*>([\s\S]*?)<\/li>/g)].map(match=>match[1]),visible=html=>html.replace(/<[^>]*>/g,''),imageOf=html=>/<img\b[^>]*src="([^"]+)"/.exec(html)?.[1];
  const team=cards.find(html=>visible(html).includes('Beweisname')),ronja=cards.find(html=>visible(html).includes('Ronja')); // Startseite zeigt seit feat/team-collage (16.12.2026) nur Vornamen
  assert.ok(team&&ronja);assert.ok(imageOf(team));assert.equal(imageOf(team),imageOf(ronja),'Team-Porträt wird wie das gleiche Ronja-Quellbild optimiert');
  const byline=blog.split('class="byline"')[1]?.split('</div>')[0],faces=home.split('class="faces"')[1]?.split('</ul>')[0];
  assert.ok(byline&&faces);assert.ok(imageOf(byline));assert.equal(imageOf(byline),imageOf(faces),'Blogfoto folgt dem neuen Quellbild mit derselben 160px-Projektion wie Faces');
  for(const value of ['101','Beweiskunde','Beweisort'])assert.ok(puma.includes(value),locale+': '+value);
  assert.ok(about.includes('101'));assert.ok(!/\{\{project\./.test(puma+about));
  assert.ok(markers(home).some(m=>m.address?.owner?.collection==='people'&&m.address?.owner?.id==='florian-becker'));
  assert.ok(markers(puma).some(m=>m.address?.owner?.collection==='projectFacts'&&m.mode==='panel'));
 }
});

test('Mutierte globale Geschäftsfakten aktualisieren Footer, Tempo, TextMedia, Qualitätssiegel und FAQ in DE/EN/NL',async t=>{
 const {source:dir,store}=await i18nFixture(t);
 t.after(()=>store.sync.close());
 const state=await store.state(),bf=state.records.find(r=>r.id==='site/business-facts');
 assert.ok(bf);
 const before={};
 for(const locale of ['','en/','nl/'])for(const name of ['index','drohnenshow-werbung','nachhaltigkeit']){
  const f=`src/content/pages/${locale}${name}.yaml`;
  before[f]=await readFile(path.join(dir,f),'utf8');
 }
 const saved=await store.save(reviewedRequest(state,[
  [bf.id,['responseHours','value'],36],
  [bf.id,['renewablePercent','value'],99],
  [bf.id,['planningWeeksMin','value'],2],
  [bf.id,['planningWeeksMax','value'],9],
  [bf.id,['setupLeadHours','value'],4.5],
  [bf.id,['offerDronesMin','value'],120],
  [bf.id,['offerDronesMax','value'],1200],
  [bf.id,['foundedYear','value'],2020],
  [bf.id,['showsFloor','value'],160],
 ]));
 for(const [f,raw]of Object.entries(before)){
  assert.deepEqual(contentData(codecs.yaml.parse(await readFile(path.join(dir,f),'utf8'))),contentData(codecs.yaml.parse(raw)),`Parametrische Geschäftsfakten erhalten ${f}`);
 }
 const builder=new NativeBuilder(store,path.join(dir,'artifacts-business'),{editor:false,origin:'https://flyingstars.art',env:{...process.env,AFE_STATE_DIR:path.join(dir,'build-state-business'),FLYINGSTARS_OFFLINE_MEDIA:'1'}});
 const artifact=await builder.prepare(saved.head);
 const expected={
  de:{
   footerBrand:'im Dezember 2020 gegründet und sind seit unserer ersten Show im August 2022 über 160 Shows geflogen',
   footerEco:'99 % Ökostrom für die ganze Flotte.',
   seal:'99 % Ökostrom von naturstrom',
   textMedia:'Aus 120 bis 1200+ Leuchtpixeln',
   tempo:['36 h','In spätestens 36 Stunden','2–9 Wochen','4,5 h','120–1200+'],
   cta:'Wir antworten innerhalb von 36 Stunden.',
   werbung:['36 h','2–9 Wochen','4,5 h Aufbau','99 % Ökostrom von naturstrom'],
   ecoProse:'mit 99 % Ökostrom von naturstrom',
   faq:['99 % Ökostrom','4,5 Stunden','ab 120 Drohnen','mit 1200 und mehr Drohnen'],
  },
  en:{
   footerBrand:'founded in December 2020 and have flown more than 160 shows since our first in August 2022',
   footerEco:'99% green electricity for the entire fleet',
   seal:'99% green electricity from naturstrom',
   textMedia:'with 120 to 1200+ points of light',
   tempo:['36 h','Within 36 hours at the latest','2–9 weeks','4.5 h','120–1200+'],
   cta:'We reply within 36 hours.',
   werbung:['36 h','2–9 weeks','4.5 h set-up','99% green electricity from naturstrom'],
   ecoProse:'with 99% green electricity from naturstrom',
   faq:['99% green electricity','4.5 hours','from 120 drones','with 1200 drones and more'],
  },
  nl:{
   footerBrand:'opgericht in december 2020 en hebben sinds onze eerste show in augustus 2022 meer dan 160 shows gevlogen',
   footerEco:'99% groene stroom voor de hele vloot',
   seal:'99% groene stroom van naturstrom',
   textMedia:'met 120 tot 1200+ lichtpixels',
   tempo:['36 u','Binnen uiterlijk 36 uur','2–9 weken','4,5 u','120–1200+'],
   cta:'We antwoorden binnen 36 uur.',
   werbung:['36 u','2–9 weken','4,5 u opbouw','99% groene stroom van naturstrom'],
   ecoProse:'met 99% groene stroom van naturstrom',
   faq:['99% groene stroom','4,5 uur','vanaf 120 drones','met 1200 drones en meer'],
  },
 };
 const normalize=html=>html.replaceAll('&nbsp;',' ').replaceAll('\u00a0',' ');
 for(const locale of ['de','en','nl']){
  const spec=expected[locale];
  const home=normalize(await readFile(builtPage(artifact.site,'/',locale),'utf8'));
  const werbung=normalize(await readFile(builtPage(artifact.site,'/drohnenshow-werbung/',locale),'utf8'));
  const eco=normalize(await readFile(builtPage(artifact.site,'/nachhaltigkeit/',locale),'utf8'));
  const faq=normalize(await readFile(builtPage(artifact.site,'/faq/',locale),'utf8'));
  for(const [name,html]of Object.entries({home,werbung,eco,faq})){
   assert.doesNotMatch(html,/\{\{\s*(?:facts|duration|offer|price|contact|project)\./,`${locale}/${name}: keine unaufgelösten Tokens`);
  }
  for(const needle of [spec.footerBrand,spec.footerEco,spec.seal,spec.textMedia,spec.cta,...spec.tempo]){
   assert.ok(home.includes(needle),`${locale}/home erwartet: ${needle}`);
  }
  for(const needle of spec.werbung)assert.ok(werbung.includes(needle),`${locale}/werbung erwartet: ${needle}`);
  assert.ok(eco.includes(spec.ecoProse),`${locale}/eco erwartet: ${spec.ecoProse}`);
  for(const needle of spec.faq)assert.ok(faq.includes(needle),`${locale}/faq erwartet: ${needle}`);
 }
});
