import test from 'node:test';import assert from 'node:assert/strict';
import {inquiryHref,parseInquiry,INQUIRY_LIMITS,EXTRA_IDS,INQUIRY_PACKAGES,INQUIRY_ARTS,LARGE_LEAD_DRONES} from '../src/content/inquiry.mjs';
import {DRONES_MAX} from '../src/content/price-model.mjs';
import {getPackageDetails} from '../src/content/package-details.ts';
import {contactPost,onRequestPost,onRequestGet} from '../functions/api/contact.ts';
import {localizedHref} from '../src/i18n/routing.mjs';
test('Anfrage-Codec erhält Sonderzeichen, Extras, Locale und Fragment durch einen echten URL-Roundtrip',()=>{
 const input={paket:'HORIZON',drohnen:250,anlass:'agenturen',extras:['express','film'],text:'Müller & Söhne + 50% <3 #? é',show:'Eigene Show\nKöln & Düsseldorf: "Ja!"'};
 for(const locale of ['de','en','nl']){
  const href=inquiryHref(input,locale,'/?quelle=Empfehlung#anfrage'),url=new URL(href,'https://example.test');
  assert.equal(url.pathname,locale==='de'?'/':`/${locale}/`);assert.equal(url.hash,'#anfrage');assert.equal(url.searchParams.get('quelle'),'Empfehlung');assert.deepEqual(parseInquiry(url.searchParams),{...input,budget:undefined});
  const withIndoor=inquiryHref({extras:['indoor'],anlass:'indoor'},locale,href),parsed=parseInquiry(new URL(withIndoor,'https://example.test').search);assert.equal(parsed.paket,'HORIZON');assert.equal(parsed.show,input.show);assert.equal(parsed.anlass,'indoor');assert.deepEqual(parsed.extras,['indoor']);
  assert.deepEqual(getPackageDetails(locale).EXTRAS.map(e=>e.id),EXTRA_IDS);
 }
 assert.equal(inquiryHref({extras:['film']},'en','https://example.test/en/?paket=SPARK#anfrage','https://example.test'),'/en/?paket=SPARK&extras=film#anfrage');
 assert.throws(()=>inquiryHref({},'de','https://external.test'),/lokaler Pfad/);
 assert.throws(()=>inquiryHref({},'de','https://external.test/','https://example.test'),/derselben Origin/);
});
test('Parser begrenzt nur am Eingangsrand und lässt unbekannte IDs nicht ins Formular',()=>{
 const parsed=parseInquiry(new URLSearchParams({paket:'UNKNOWN',anlass:'kultur',drohnen:'100001',extras:'film,unknown,film',text:'x'.repeat(100),show:'y'.repeat(800)}));
 assert.equal(parsed.paket,undefined);assert.equal(parsed.anlass,undefined);assert.equal(parsed.drohnen,undefined);assert.deepEqual(parsed.extras,['film']);assert.equal(parsed.text.length,INQUIRY_LIMITS.skyText);assert.equal(parsed.show.length,INQUIRY_LIMITS.summary);
 for(const n of [100,690,700,1000,1500,2500])assert.equal(parseInquiry(`drohnen=${n}`).drohnen,n); // keine fachliche Obergrenze (Marc, 12.12.2026)
 // Großanfrage fürs Team ab 700 (Marc, 12.12.2026), der Großshow-Hinweis im Formular erst über dem Regler (1.500)
 assert.equal(LARGE_LEAD_DRONES,700);assert.ok(LARGE_LEAD_DRONES<DRONES_MAX);
 assert.deepEqual(INQUIRY_PACKAGES,['SPARK','HORIZON','ODYSSEY','offen']);
});
test('No-JS Formulardaten erreichen den unveränderten API-Sicherheitsrand und einen sprachgleichen Rückweg',async()=>{
 for(const locale of ['de','en','nl']){
  const href=inquiryHref({paket:'ODYSSEY',drohnen:600,anlass:'unternehmen',extras:['express','film'],text:'Ä & +',show:'Entwurf'},locale),selection=parseInquiry(new URL(href,'https://example.test').search);
  const form=new URLSearchParams({name:'Müller & Söhne',email:'test@example.test',ort:'Köln',locale,paket:selection.paket,drohnen:String(selection.drohnen),anlass:selection.anlass,message:selection.text+'\n'+selection.show});for(const id of selection.extras)form.append('extras',id);
  // Ohne Versandkonfiguration: lesbare Seite in der Formularsprache mit Weg zurück zum Formular, keine Danke-Weiterleitung
  const response=await onRequestPost({request:new Request('https://example.test/api/contact',{method:'POST',headers:{accept:'text/html'},body:form}),env:{}});assert.equal(response.status,503);assert.equal(response.headers.get('location'),null);assert.equal(response.headers.get('cache-control'),'no-store');
  const html=await response.text();assert.ok(html.startsWith(`<!doctype html><html lang="${locale}">`));assert.ok(html.includes(`href="${localizedHref('/kontakt/',locale)}#anfrage"`));
  // Bestätigter Versand: 303 auf die Danke-Seite derselben Sprache (sie zeigt Dank und Herkunftsfrage immer)
  const post=contactPost(async()=>{});
  const config={SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_USER: 'test-user', SMTP_PASS: 'test-pass', CONTACT_TO:'to@example.test',CONTACT_FROM:'from@example.test'};
  const sent=await post({request:new Request('https://example.test/api/contact',{method:'POST',headers:{accept:'text/html'},body:new URLSearchParams(form)}),env:config});
  assert.equal(sent.status,303);assert.equal(sent.headers.get('location'),`https://example.test${localizedHref('/danke/',locale)}`);assert.equal(sent.headers.get('cache-control'),'no-store');
  assert.equal((await onRequestGet()).status,405);
 }
});

test('Preismodell 2027: nur Drohnenzahl und freies Budget; alte Paket- und Art-Links zeigen auf die Drohnenzahl des Pakets',()=>{
 assert.deepEqual(INQUIRY_ARTS,['2d','3d','story','offen']); // der Endpoint nimmt sie von Seiten aus dem Cache noch an
 const fromConfigurator=parseInquiry('drohnen=400&budget=44800');
 assert.equal(fromConfigurator.drohnen,400);assert.equal(fromConfigurator.budget,44800);assert.equal('art' in fromConfigurator,false);
 // kein Festpreis mehr als Budget: den Ab-Preis rechnet das Formular
 for(const [query,drones] of [['paket=SPARK',100],['paket=HORIZON',200],['paket=ODYSSEY',300],['art=2d',100],['art=3d',200],['art=story',300],['paket=offen',undefined],['art=offen',undefined]]){
  const parsed=parseInquiry(query);assert.equal(parsed.drohnen,drones,query);assert.equal(parsed.budget,undefined,query);
 }
 assert.equal(parseInquiry('paket=SPARK&drohnen=150').drohnen,150); // eine eigene Zahl geht vor
 const bad=parseInquiry('art=4d&budget=-5');assert.equal(bad.drohnen,undefined);assert.equal(bad.budget,undefined);
 assert.equal(parseInquiry('budget=1.5').budget,undefined);assert.equal(parseInquiry(`budget=${INQUIRY_LIMITS.budgetMax+1}`).budget,undefined);
 // neue Links: ?drohnen=N; ein art im Auswahlobjekt schreibt der Codec nicht mehr
 assert.equal(inquiryHref({drohnen:250,budget:19900},'de','/drohnenshow-preise/#anfrage'),'/drohnenshow-preise/?drohnen=250&budget=19900#anfrage');
 assert.equal(inquiryHref({art:'3d',drohnen:250},'de','/kontakt/'),'/kontakt/?drohnen=250');
});

test('Runde 3 (13.12.2026): Design-Mitsprache als ?stufe= im Anfrage-Link, unbekannte Stufen fallen weg',()=>{
 for(const stufe of ['freie-hand','gemeinsam','detail']){const href=inquiryHref({stufe,drohnen:300},'en','/en/drone-show-prices/#anfrage');assert.equal(href,`/en/drone-show-prices/?stufe=${stufe}&drohnen=300#anfrage`);assert.equal(parseInquiry(new URL(href,'https://example.test').search).stufe,stufe);}
 assert.equal('stufe' in parseInquiry('stufe=gold&drohnen=200'),false);
});
