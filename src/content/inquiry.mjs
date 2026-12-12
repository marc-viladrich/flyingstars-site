import {PACKAGE_NAMES} from './package-identity.mjs';
import packageData from './show-packages.json' with {type:'json'};
import {FORM_OCCASION_IDS} from './occasions.mjs';
import {localizedHref} from '../i18n/routing.mjs';
export const INQUIRY_PACKAGES=[...PACKAGE_NAMES,'offen'];
/** 02.12. (Marc): das Formular fragt nach Art der Show statt nach dem Paket (Werte wie im Konfigurator, show-packages.ts). */
export const INQUIRY_ARTS=['2d','3d','story','offen'];
const PACKAGE_ART={SPARK:'2d',HORIZON:'3d',ODYSSEY:'story'};
/** Mindestdrohnen je Art der Show (2D 100, 3D 200, 3D+ 300): Einstieg des Pakets, das die Art einführt. Dieselben Werte wie
 * artMin() in show-packages.ts (Wächter: src/scripts/contact-show.test.mjs); hier ohne TS, damit der Endpoint sie prüfen kann. */
export const INQUIRY_ART_MIN=Object.fromEntries(Object.entries(PACKAGE_ART).map(([name,art])=>[art,packageData[name].base]));
/** Formular Runde 8 (Marc, 03.12.2026, Option B): Schweiz (fester Aufpreis, show-extras.json) und International (Flug in
 * Nicht-EU-Ländern, nach Anfrage) sind zwei Extras. `schweiz` bedeutete schon immer die Schweiz (Paketdetails, Preislogik,
 * Mails); nur der Konfigurator-Chip hieß bis Runde 7 „International“. Alte Links mit extras=schweiz wählen darum die Schweiz. */
export const EXTRA_IDS=['express','film','feedback','behoerden','kontrollzone','schweiz','international','indoor'];
export const INQUIRY_LIMITS={name:120,email:200,message:5000,extra:200,body:64*1024,fields:40,extras:10,extraId:30,dronesMin:100,dronesMax:1000,budgetMax:10000000,skyText:60,summary:600};
/** URL input is untrusted. Only actual form identities and bounded plain text reach the DOM. */
export function parseInquiry(input){
 const params=input instanceof URLSearchParams?input:new URLSearchParams(input);
 const selected=(key,ids)=>ids.includes(params.get(key))?params.get(key):undefined;
 const drones=Number(params.get('drohnen')),budget=Number(params.get('budget'));
 const paket=selected('paket',INQUIRY_PACKAGES),fromPackage=paket&&paket!=='offen'?packageData[paket]:null;
 // Alte Links mit ?paket=… (Paketkarten, Fallstudien) wählen Art und Drohnenzahl des Pakets; der Festpreis wird zum Budget,
 // solange keine eigene Drohnenzahl mitkommt (sonst rechnet das Formular den Richtwert)
 return {
  paket,
  art:selected('art',INQUIRY_ARTS)??(paket==='offen'?'offen':PACKAGE_ART[paket]),
  drohnen:Number.isInteger(drones)&&drones>=INQUIRY_LIMITS.dronesMin&&drones<=INQUIRY_LIMITS.dronesMax?drones:fromPackage?.base,
  budget:Number.isInteger(budget)&&budget>0&&budget<=INQUIRY_LIMITS.budgetMax?budget:fromPackage&&!params.has('drohnen')?fromPackage.price:undefined,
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
 for(const key of ['paket','art','drohnen','budget','anlass','text','show','extras'])if(Object.hasOwn(selection,key)){
  const value=key==='extras'?selection.extras.join(','):selection[key];
  if(value===undefined||value==='')url.searchParams.delete(key);else url.searchParams.set(key,String(value));
 }
 return url.pathname+url.search+url.hash;
}
