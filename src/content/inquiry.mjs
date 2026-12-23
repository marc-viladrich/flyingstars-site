import {PACKAGE_NAMES} from './package-identity.mjs';
import {FORM_OCCASION_IDS} from './occasions.mjs';
import {dronesForPackage,showQuote,PRICE_MODEL,TIER_IDS,DRONES_START,INDOOR_FROM} from './price-model.mjs';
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
export const INQUIRY_LIMITS={name:120,email:200,message:5000,extra:200,body:64*1024,fields:40,extras:10,extraId:30,dronesMin:100,dronesMax:100000,budgetMax:10000000,skyText:60,summary:600,
 // Zulässige Einzelpreise je Stufe im Formularvertrag für PHP (contact-php-data.mjs).
 // Erst beim Export ableiten, damit Änderungen an Beträgen und Inklusivleistungen sofort gelten.
 get extraUnitPrices() {
  return Object.fromEntries(TIER_IDS.map(tier=>[tier,Object.fromEntries(
   Object.entries(EXTRA_AMOUNTS).filter(([id])=>!includedExtra(id,tier))
  )]));
 }
};
/** Extras mit festem Betrag, Beträge nur aus show-extras.json und price-model.json. Express und International haben keinen
 * festen Preis und bleiben draußen. `feedback` gilt je Feedbackschleife (das Formular zählt bis FEEDBACK_MAX). */
export const EXTRA_AMOUNTS={film:SHOW_EXTRAS.film.price.amount,schweiz:SHOW_EXTRAS.schweiz.price.amount,feedback:PRICE_MODEL.extras.feedback,behoerden:PRICE_MODEL.extras.grundstueck.price,kontrollzone:PRICE_MODEL.extras.luftfahrt.price};
/** Extras ohne festen Betrag (Aufpreis nach Aufwand): das Formular markiert den Preis dann mit „*“ und nennt sie in der
 * Hinweiszeile unter der Drohnenzahl (Marc, 13.12.2026), damit niemand sie für kostenlos hält. */
export const VARIABLE_EXTRAS=['express','international'];
/** Zusätzliche Feedbackschleifen im Formular: 0 bis FEEDBACK_MAX, je PRICE_MODEL.extras.feedback (Runde 3, 13.12.2026). */
export const FEEDBACK_MAX=4;
/** Indoor-Einstieg „ab 15.000 €“ (Hinweis am Chip, Preis im Formular, Mails), aus show-extras.json über price-model.mjs.
 * Runde 7 (Marc, 15.12.2026): bei Indoor zeigt das Formular nur diesen Betrag, jede Indoor-Show wird einzeln kalkuliert. */
export {INDOOR_FROM};
/** Indoor ist eine eigene Showform mit eigener Drohnenzahl (Runde 5, Marc 15.12.2026: „Indoor begrenzt die Drohnenzahl“; die
 * Indoor-Seite sagt 20–50, show-extras.json `indoor.drones`). Formular, Pages Function und PHP prüfen mit denselben Grenzen.
 * Preis (Runde 7, Marc 15.12.2026): unabhängig von der Drohnenzahl „ab INDOOR_FROM“, individuell kalkuliert (price-model.mjs). */
export const INDOOR_DRONES={min:SHOW_EXTRAS.indoor.drones.min,max:SHOW_EXTRAS.indoor.drones.max};
/** Erlaubte Drohnenzahl je Auswahl: mit Indoor dessen Spanne, sonst ab dronesMin ohne fachliche Obergrenze.
 * @param {readonly string[]} [extras] @returns {{min:number,max:number,indoor:boolean}} */
export const dronesRange=(extras=[])=>extras.includes('indoor')?{...INDOOR_DRONES,indoor:true}:{min:INQUIRY_LIMITS.dronesMin,max:INQUIRY_LIMITS.dronesMax,indoor:false};
/** Serverprüfung (Pages Function, PHP-Spiegel): ganze Zahl in der Spanne der Auswahl. Leer ist erlaubt (Richtwert).
 * @param {string} value @param {readonly string[]} [extras] */
export const dronesValid=(value,extras=[])=>{if(value==='')return true;const r=dronesRange(extras),n=Number(value);return /^\d+$/.test(value)&&n>=r.min&&n<=r.max;};
/** Richtwert, wenn das Feld leer bleibt: Indoor mit seiner kleinsten Zahl, sonst die Zahl eines alten Paket-Links oder der
 * Startwert. @param {readonly string[]} extras @param {number|undefined} legacy */
export const suggestedDrones=(extras,legacy)=>extras.includes('indoor')?INDOOR_DRONES.min:legacy??DRONES_START;
/** Getippte Zahl in die Spanne der Auswahl holen (beim Verlassen des Felds, Pfeiltasten). Ohne Indoor nur nach unten
 * (Großanfragen bleiben stehen, Marc 12.12.2026), mit Indoor in beide Richtungen. `note`: welcher Hinweis dazugehört.
 * @param {number} n @param {readonly string[]} [extras] @returns {{drones:number,note:'min'|'indoor'|null}} */
export function fitDrones(n,extras=[]){
 const r=dronesRange(extras),k=Math.round(n),drones=Math.max(r.min,r.indoor?Math.min(r.max,k):k);
 return {drones,note:drones===k?null:r.indoor?'indoor':'min'};
}
/** Indoor an- oder abwählen (reine Regel, contact.ts): an → kleinste Indoor-Zahl, die bisherige Eingabe (auch leer) wird
 * gemerkt; ab → die gemerkte Eingabe kommt zurück. Ohne gemerkten Wert (Indoor kam vorbelegt) bleibt `fallback`, sofern
 * er außerhalb der Indoor-Spanne liegt, sonst das leere Feld (Platzhalter).
 * @param {boolean} on @param {string} current Feldinhalt @param {string|undefined} saved gemerkter Feldinhalt
 * @param {string} [fallback] Zahl aus dem gemeinsamen Zustand @returns {{value:string,saved:string|undefined}} */
export function indoorSwitch(on,current,saved,fallback=''){
 if(on){
  const n=Number(current),keep=current!==''&&Number.isInteger(n)&&n>=INDOOR_DRONES.min&&n<=INDOOR_DRONES.max;
  return {value:keep?current:String(INDOOR_DRONES.min),saved:keep?saved:current};
 }
 if(saved!==undefined)return {value:saved,saved:undefined};
 const n=Number(fallback);
 return {value:fallback!==''&&Number.isInteger(n)&&n>=INQUIRY_LIMITS.dronesMin?fallback:'',saved:undefined};
}
/** Was das gewählte Paket (Design-Stufe) schon enthält (Runde 5, Marc 15.12.2026: enthaltene Extras sind im Formular
 * angehakt, gesperrt und in der Paketfarbe statt „… inklusive“): die Extras aus price-model.json `includedFrom` und die Zahl
 * der Feedbackschleifen (`feedbackLoops`, z. B. „4+“). Die Liste entsteht aus EXTRA_IDS, nicht von Hand.
 * @param {unknown} tier @returns {{extras:string[],feedbackLoops:string,color:number[]}} */
export function tierIncludes(tier){
 const id=tierOrDefault(tier),data=PRICE_MODEL.tiers.find(x=>x.id===id)??PRICE_MODEL.tiers[0];
 return {extras:EXTRA_IDS.filter(x=>includedExtra(x,id)),feedbackLoops:data.feedbackLoops,color:data.color};
}
/** Darstellung eines Extras im Formular: im Paket enthalten (Paketfarbe, gesperrt), selbst gewählt (weiß) oder aus.
 * @param {string} extra @param {unknown} tier @param {ReadonlySet<string>|readonly string[]} own selbst gewählte Extras
 * @returns {'included'|'own'|'off'} */
export function extraState(extra,tier,own){
 if(extra!=='feedback'&&includedExtra(extra,tier))return 'included';
 return (own instanceof Set?own.has(extra):own.includes(extra))?'own':'off';
}
/** Design-Stufe aus Formular oder Adresse (`stufe`), sonst Freie Hand. @param {unknown} id @returns {import('./price-model.mjs').TierId} */
export const tierOrDefault=id=>TIER_IDS.includes(/** @type {any} */(id))?/** @type {import('./price-model.mjs').TierId} */(id):'freie-hand';
/** Anzahl Feedbackschleifen: ganze Zahl 0…FEEDBACK_MAX, sonst 0. @param {unknown} value */
export const feedbackCountOf=value=>{const n=Number(value);return Number.isInteger(n)&&n>=0&&n<=FEEDBACK_MAX?n:0;};
/** Genehmigungen bleiben als Anforderung in der Anfrage, auch wenn sie nichts zusätzlich kosten.
 * @param {string} extra @param {unknown} tier */
export function includedExtra(extra,tier) {
 const rule = extra==='behoerden' ? PRICE_MODEL.extras.grundstueck : extra==='kontrollzone' ? PRICE_MODEL.extras.luftfahrt : null;
 return !!rule && TIER_IDS.indexOf(tierOrDefault(tier)) >= TIER_IDS.indexOf(tierOrDefault(rule.includedFrom));
}
/** Nur der Showpreis einschließlich Design ist rabattfähig. Extras bleiben separat.
 * Indoor (Runde 7, Marc 15.12.2026): schlicht „ab INDOOR_FROM“, unabhängig von Drohnenzahl, Paket, Saison und Extras; jede
 * Indoor-Show wird einzeln kalkuliert (`individual`). Der Frühbucher-Rabatt gilt für den Termin (`discount`, Abzeichen),
 * der Betrag bleibt der Einstieg.
 * Drohnenzahl offen (Runde 7, „Noch nicht festgelegt“): gerechnet wird mit der kleinsten Zahl der Auswahl (outdoor
 * DRONES_MIN, Indoor dessen Untergrenze), der Betrag ist dann immer ein Ab-Preis.
 * `exact`: der Betrag gilt genau so (Termin bekannt, Zahl festgelegt, nicht Indoor), sonst „ab …“.
 * @param {number} drones @param {string[]} [extras]
 * @param {{tier?:string,date?:string|null,today?:Date,feedbackCount?:number,open?:boolean}} [options] */
export function inquiryEstimate(drones,extras=[],{tier,date,today,feedbackCount,open=false}={}){
 const id=tierOrDefault(tier), indoor=extras.includes('indoor');
 const quote=showQuote(open?dronesRange(extras).min:drones,id,date,today,{indoor});
 const feedback=feedbackCount===undefined?(extras.includes('feedback')?1:0):feedbackCountOf(feedbackCount);
 const variable=extras.filter(x=>VARIABLE_EXTRAS.includes(x));
 if(quote.individual)return {...quote,tier:id,feedback,extraTotal:0,priced:[],variable,open,exact:false};
 const priced=extras.filter(x=>x!=='feedback'&&!includedExtra(x,id)&&Object.hasOwn(EXTRA_AMOUNTS,x));
 if(feedback)priced.push('feedback');
 const add=priced.reduce((total,x)=>total+(x==='feedback'?feedback*EXTRA_AMOUNTS.feedback:EXTRA_AMOUNTS[x]??0),0);
 return {...quote,amount:quote.amount+add,list:quote.list+add,tier:id,feedback,extraTotal:add,priced,variable,open,exact:quote.dated&&!open};
}
/** Anlass → Extra (Runde 6, Marc 15.12.2026): der Anlass „Indoor“ wählt das Extra Indoor. Nur in diese Richtung; ein Extra
 * ändert nie den Anlass. Schlüssel = Anlass-ID (occasions.json), Wert = Extra-ID (EXTRA_IDS). */
export const OCCASION_EXTRAS=/** @type {Record<string,string>} */({indoor:'indoor'});
/** Extras nach einem Anlass (reine Regel, contact.ts): Der Anlass setzt sein Extra (gemerkt in `auto`) und sperrt es, solange
 * er gewählt ist. Wechselt der Anlass weg, geht nur ein vom Anlass gesetztes Extra wieder; ein selbst gewähltes bleibt.
 * Ohne Anlass (noch keiner gewählt, andere Seite) ändert sich nichts. `auto` bleibt eine Teilmenge der Extras.
 * @param {string|null|undefined} occasion @param {readonly string[]} own selbst und automatisch gewählte Extras
 * @param {readonly string[]} auto davon vom Anlass gesetzt @returns {{extras:string[],auto:string[],locked:string[]}} */
export function occasionExtras(occasion,own,auto){
 const tied=occasion?OCCASION_EXTRAS[occasion]:undefined;
 let extras=[...own],next=auto.filter(x=>own.includes(x));
 if(occasion)for(const x of Object.values(OCCASION_EXTRAS))if(x!==tied&&next.includes(x)){extras=extras.filter(y=>y!==x);next=next.filter(y=>y!==x);}
 if(tied&&!extras.includes(tied)){extras.push(tied);next.push(tied);}
 return {extras,auto:next,locked:tied?[tied]:[]};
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
