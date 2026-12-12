import {PACKAGE_NAMES} from './package-identity.mjs';
import {FORM_OCCASION_IDS} from './occasions.mjs';
import {dronesForPackage,fromPrice,listPrice,discountedPrice,PRICE_MODEL,TIER_IDS,MAX_DISCOUNT} from './price-model.mjs';
import SHOW_EXTRAS from './show-extras.json' with {type:'json'};
import {localizedHref} from '../i18n/routing.mjs';
export const INQUIRY_PACKAGES=[...PACKAGE_NAMES,'offen'];
/** Preismodell 2027 (12.12.2026): das Formular fragt nur noch nach der Drohnenzahl. Art der Show (2D/3D/3D+) gibt es nicht
 * mehr; Seiten aus dem Cache und alte Links schicken `art` noch mit, der Endpoint nimmt die Werte still an. */
export const INQUIRY_ARTS=['2d','3d','story','offen'];
const ART_PACKAGE={'2d':'SPARK','3d':'HORIZON',story:'ODYSSEY'};
/** Formular Runde 8 (Marc, 03.12.2026, Option B): Schweiz (fester Aufpreis, show-extras.json) und International (Flug in
 * Nicht-EU-Ländern, nach Anfrage) sind zwei Extras. `schweiz` bedeutete schon immer die Schweiz (Paketdetails, Preislogik,
 * Mails); nur der Konfigurator-Chip hieß bis Runde 7 „International“. Alte Links mit extras=schweiz wählen darum die Schweiz. */
export const EXTRA_IDS=['express','film','feedback','behoerden','kontrollzone','schweiz','international','indoor'];
/** Großanfrage für das Team (Marc, 12.12.2026: „lass mal ab 700 Drohnen machen. FlyingStars hatte noch nie ne Show größer
 * als 700“): ab dieser Drohnenzahl kennzeichnet die Team-Mail die Anfrage (Betreff, Kopf, Kasten), in JS und PHP gleich.
 * Der Großshow-Hinweis im Formular bleibt bei mehr als DRONES_MAX (1.500): Besucher*innen sehen ihn erst jenseits des Reglers. */
export const LARGE_LEAD_DRONES=700;
/** dronesMax ist keine fachliche Obergrenze (Marc, 12.12.2026: „wenn jemand 2500 eintragen will, dann sollen sie das ruhig
 * machen“), nur ein Schutz gegen Unsinn; ab LARGE_LEAD_DRONES markieren die Mails eine Großanfrage. `budget`
 * fragt das Formular seit 12.12.2026 nicht mehr ab; Seiten aus dem Cache und alte Links dürfen es weiter schicken. */
export const INQUIRY_LIMITS={name:120,email:200,message:5000,extra:200,body:64*1024,fields:40,extras:10,extraId:30,dronesMin:100,dronesMax:100000,budgetMax:10000000,skyText:60,summary:600};
/** Extras mit festem Betrag, Beträge nur aus show-extras.json und price-model.json. Express und International haben keinen
 * festen Preis und bleiben draußen. `feedback` gilt je Feedbackschleife (das Formular zählt bis FEEDBACK_MAX). */
export const EXTRA_AMOUNTS={film:SHOW_EXTRAS.film.price.amount,schweiz:SHOW_EXTRAS.schweiz.price.amount,feedback:PRICE_MODEL.extras.feedback,behoerden:PRICE_MODEL.extras.grundstueck.price,kontrollzone:PRICE_MODEL.extras.luftfahrt.price};
/** Extras ohne festen Betrag (Aufpreis nach Aufwand): das Formular markiert den Preis dann mit „*“ und nennt sie in der
 * Hinweiszeile unter der Drohnenzahl (Marc, 13.12.2026), damit niemand sie für kostenlos hält. */
export const VARIABLE_EXTRAS=['express','international'];
/** Zusätzliche Feedbackschleifen im Formular: 0 bis FEEDBACK_MAX, je PRICE_MODEL.extras.feedback (Runde 3, 13.12.2026). */
export const FEEDBACK_MAX=4;
/** Indoor ist eine eigene Showform „ab ca.“ (show-extras.json): ihr Betrag ist die Untergrenze der Schätzung. */
export const INDOOR_FROM=SHOW_EXTRAS.indoor.price.amount;
/** Design-Stufe aus Formular oder Adresse (`stufe`), sonst Freie Hand. @param {unknown} id @returns {import('./price-model.mjs').TierId} */
export const tierOrDefault=id=>TIER_IDS.includes(/** @type {any} */(id))?/** @type {import('./price-model.mjs').TierId} */(id):'freie-hand';
/** Anzahl Feedbackschleifen: ganze Zahl 0…FEEDBACK_MAX, sonst 0. @param {unknown} value */
export const feedbackCountOf=value=>{const n=Number(value);return Number.isInteger(n)&&n>=0&&n<=FEEDBACK_MAX?n:0;};
/** Preis im Anfrageformular, dieselbe Rechnung wie die Preistabelle (price-model.mjs): ohne Rabatt der Ab-Preis der
 * Design-Stufe, mit Rabatt (Prozent, höchstens MAX_DISCOUNT) der rabattierte Listenpreis wie in der Tabelle. Dazu die
 * Extras mit festem Betrag (Feedbackschleifen je Anzahl), mit Indoor mindestens INDOOR_FROM. `list` = Listenpreis samt
 * Extras (für den durchgestrichenen Preis), `priced` = Extras im Betrag, `variable` = gewählte Extras nach Aufwand.
 * @param {number} drones @param {string[]} [extras] @param {{tier?:string,discount?:number,feedbackCount?:number}} [options] */
export function inquiryEstimate(drones,extras=[],{tier,discount=0,feedbackCount}={}){
 const id=tierOrDefault(tier),pct=Math.min(MAX_DISCOUNT,Math.max(0,Math.round(Number(discount)||0)));
 const feedback=feedbackCount===undefined?(extras.includes('feedback')?1:0):feedbackCountOf(feedbackCount);
 const priced=extras.filter(id=>id!=='feedback'&&(Object.hasOwn(EXTRA_AMOUNTS,id)||id==='indoor'));
 if(feedback)priced.push('feedback');
 const add=priced.reduce((total,x)=>total+(x==='feedback'?feedback*EXTRA_AMOUNTS.feedback:EXTRA_AMOUNTS[x]??0),0);
 const floor=sum=>priced.includes('indoor')?Math.max(sum,INDOOR_FROM):sum;
 return {amount:floor((pct?discountedPrice(drones,id,pct):fromPrice(drones,id))+add),list:floor(listPrice(drones,id)+add),discount:pct,tier:id,feedback,priced,variable:extras.filter(x=>VARIABLE_EXTRAS.includes(x))};
}
/** URL input is untrusted. Only actual form identities and bounded plain text reach the DOM. */
export function parseInquiry(input){
 const params=input instanceof URLSearchParams?input:new URLSearchParams(input);
 const selected=(key,ids)=>ids.includes(params.get(key))?params.get(key):undefined;
 const drones=Number(params.get('drohnen')),budget=Number(params.get('budget'));
 const paket=selected('paket',INQUIRY_PACKAGES),art=selected('art',INQUIRY_ARTS),stufe=selected('stufe',TIER_IDS);
 // Alte Links mit ?paket=… oder ?art=… (Paketkarten, Fallstudien, Konfigurator bis 12.12.2026) zeigen auf die Drohnenzahl
 // des früheren Pakets; ein Festpreis wird nicht mehr zum Budget, den Ab-Preis rechnet das Formular
 return {
  paket,
  ...(stufe?{stufe}:{}),
  drohnen:Number.isInteger(drones)&&drones>=INQUIRY_LIMITS.dronesMin&&drones<=INQUIRY_LIMITS.dronesMax?drones:dronesForPackage(paket)??dronesForPackage(ART_PACKAGE[art]),
  budget:Number.isInteger(budget)&&budget>0&&budget<=INQUIRY_LIMITS.budgetMax?budget:undefined,
  anlass:selected('anlass',FORM_OCCASION_IDS),
  extras:[...new Set((params.get('extras')??'').split(',').filter(id=>EXTRA_IDS.includes(id)))],
  text:params.get('text')?.replace(/\s+/g,' ').trim().slice(0,INQUIRY_LIMITS.skyText),
  show:params.get('show')?.replace(/\r/g,'').trim().slice(0,INQUIRY_LIMITS.summary),
 };
}
/** Same-page form handoff and dedicated contact links use the same codec. Existing query/hash survive. */
export function inquiryHref(selection,locale='de',href='/kontakt/',origin='https://inquiry.invalid'){
 const target=new URL(href,origin);
 if(href.startsWith('//')||target.origin!==new URL(origin).origin||!['http:','https:'].includes(target.protocol))throw Error('Anfrageziel muss ein lokaler Pfad derselben Origin sein.');
 const url=new URL(localizedHref(target.pathname+target.search+target.hash,locale),origin);
 for(const key of ['paket','stufe','drohnen','budget','anlass','text','show','extras'])if(Object.hasOwn(selection,key)){
  const value=key==='extras'?selection.extras.join(','):selection[key];
  if(value===undefined||value==='')url.searchParams.delete(key);else url.searchParams.set(key,String(value));
 }
 return url.pathname+url.search+url.hash;
}
