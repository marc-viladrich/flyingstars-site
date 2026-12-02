import test from 'node:test';import assert from 'node:assert/strict';
import {inquiryHref,parseInquiry,INQUIRY_LIMITS,EXTRA_IDS,INQUIRY_PACKAGES,INQUIRY_ARTS} from '../src/content/inquiry.mjs';
import {getPackageDetails} from '../src/content/package-details.ts';
import {onRequestPost,onRequestGet} from '../functions/api/contact.ts';
test('Anfrage-Codec erhält Sonderzeichen, Extras, Locale und Fragment durch einen echten URL-Roundtrip',()=>{
 const input={paket:'HORIZON',drohnen:250,anlass:'agenturen',extras:['express','film'],text:'Müller & Söhne + 50% <3 #? é',show:'Eigene Show\nKöln & Düsseldorf: "Ja!"'};
 for(const locale of ['de','en','nl']){
  const href=inquiryHref(input,locale,'/?quelle=Empfehlung#anfrage'),url=new URL(href,'https://example.test');
  assert.equal(url.pathname,locale==='de'?'/':`/${locale}/`);assert.equal(url.hash,'#anfrage');assert.equal(url.searchParams.get('quelle'),'Empfehlung');assert.deepEqual(parseInquiry(url.searchParams),{...input,art:'3d',budget:undefined});
  const withIndoor=inquiryHref({extras:['indoor'],anlass:'indoor'},locale,href),parsed=parseInquiry(new URL(withIndoor,'https://example.test').search);assert.equal(parsed.paket,'HORIZON');assert.equal(parsed.show,input.show);assert.equal(parsed.anlass,'indoor');assert.deepEqual(parsed.extras,['indoor']);
  assert.deepEqual(getPackageDetails(locale).EXTRAS.map(e=>e.id),EXTRA_IDS);
 }
 assert.equal(inquiryHref({extras:['film']},'en','https://example.test/en/?paket=SPARK#anfrage','https://example.test'),'/en/?paket=SPARK&extras=film#anfrage');
 assert.throws(()=>inquiryHref({},'de','https://external.test'),/lokaler Pfad/);
 assert.throws(()=>inquiryHref({},'de','https://external.test/','https://example.test'),/derselben Origin/);
});
test('Parser begrenzt nur am Eingangsrand und lässt unbekannte IDs nicht ins Formular',()=>{
 const parsed=parseInquiry(new URLSearchParams({paket:'UNKNOWN',anlass:'kultur',drohnen:'1001',extras:'film,unknown,film',text:'x'.repeat(100),show:'y'.repeat(800)}));
 assert.equal(parsed.paket,undefined);assert.equal(parsed.anlass,undefined);assert.equal(parsed.drohnen,undefined);assert.deepEqual(parsed.extras,['film']);assert.equal(parsed.text.length,INQUIRY_LIMITS.skyText);assert.equal(parsed.show.length,INQUIRY_LIMITS.summary);
 for(const n of [100,1000])assert.equal(parseInquiry(`drohnen=${n}`).drohnen,n);
 assert.deepEqual(INQUIRY_PACKAGES,['SPARK','HORIZON','ODYSSEY','offen']);
});
test('No-JS Formulardaten erreichen den unveränderten API-Sicherheitsrand und einen sprachgleichen Rückweg',async()=>{
 for(const locale of ['de','en','nl']){
  const href=inquiryHref({paket:'ODYSSEY',drohnen:600,anlass:'unternehmen',extras:['express','film'],text:'Ä & +',show:'Entwurf'},locale),selection=parseInquiry(new URL(href,'https://example.test').search);
  const form=new URLSearchParams({name:'Müller & Söhne',email:'test@example.test',ort:'Köln',locale,paket:selection.paket,drohnen:String(selection.drohnen),anlass:selection.anlass,message:selection.text+'\n'+selection.show});for(const id of selection.extras)form.append('extras',id);
  // Ohne Versandkonfiguration: lesbare Seite in der Formularsprache mit Weg zurück zum Formular, keine Danke-Weiterleitung
  const response=await onRequestPost({request:new Request('https://example.test/api/contact',{method:'POST',headers:{accept:'text/html'},body:form}),env:{}});assert.equal(response.status,503);assert.equal(response.headers.get('location'),null);assert.equal(response.headers.get('cache-control'),'no-store');
  const html=await response.text();assert.ok(html.startsWith(`<!doctype html><html lang="${locale}">`));assert.ok(html.includes(`href="${locale==='de'?'':'/'+locale}/kontakt/#anfrage"`));
  // Bestätigter Versand: 303 auf die Danke-Seite derselben Sprache (sie zeigt Dank und Herkunftsfrage immer)
  const original=globalThis.fetch;globalThis.fetch=async()=>new Response('{}',{status:201});
  const config={BREVO_API_KEY:'k',CONTACT_TO:'to@example.test',CONTACT_FROM:'from@example.test'};
  try{
   const sent=await onRequestPost({request:new Request('https://example.test/api/contact',{method:'POST',headers:{accept:'text/html'},body:new URLSearchParams(form)}),env:config});
   assert.equal(sent.status,303);assert.equal(sent.headers.get('location'),`https://example.test${locale==='de'?'':'/'+locale}/danke/`);assert.equal(sent.headers.get('cache-control'),'no-store');
   assert.equal((await onRequestGet()).status,405);
  }finally{globalThis.fetch=original;}
 }
});

test('02.12.: Art der Show und Budget statt Paket; alte Paketlinks wählen Art, Drohnenzahl und Festpreis',()=>{
 assert.deepEqual(INQUIRY_ARTS,['2d','3d','story','offen']);
 const fromConfigurator=parseInquiry('art=story&drohnen=400&budget=44800');
 assert.equal(fromConfigurator.art,'story');assert.equal(fromConfigurator.drohnen,400);assert.equal(fromConfigurator.budget,44800);
 const card=parseInquiry('paket=ODYSSEY');
 assert.equal(card.art,'story');assert.equal(card.drohnen,300);assert.equal(card.budget,34900);
 const spark=parseInquiry('paket=SPARK&drohnen=150');
 assert.equal(spark.art,'2d');assert.equal(spark.drohnen,150);assert.equal(spark.budget,undefined); // Richtwert rechnet das Formular
 assert.equal(parseInquiry('paket=offen').art,'offen');
 const bad=parseInquiry('art=4d&budget=-5');assert.equal(bad.art,undefined);assert.equal(bad.budget,undefined);
 assert.equal(parseInquiry('budget=1.5').budget,undefined);assert.equal(parseInquiry(`budget=${INQUIRY_LIMITS.budgetMax+1}`).budget,undefined);
 const href=inquiryHref({art:'3d',drohnen:250,budget:19900},'de','/drohnenshow-preise/#anfrage');
 assert.equal(href,'/drohnenshow-preise/?art=3d&drohnen=250&budget=19900#anfrage');
});
