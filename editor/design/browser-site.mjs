import {sharedPaths} from '../../src/i18n/transaction.mjs';
import {sectionMedia} from '../../src/lib/section-media.mjs';
import {attributePolicy,presentPreview,logoStatus} from '../extensions/flyingstars/web/preview.mjs';
import {inlineCodec} from './inline.mjs';
import {imageControl,chooseImage,library,mediaUsage,mediaUsers,collectionOf} from './media-browser.mjs';
import {planReview,prepareSave,reviewLocales,uniqueSection,keyedListChange} from './locale-review.mjs';
import {recordKinds,customerReferences,pressReferences} from '../extensions/flyingstars/web/record-kinds.mjs';
import {routeTools} from '../extensions/flyingstars/web/routing.mjs';
import {motifPicker,listItemSummary} from '../extensions/flyingstars/web/motif-picker.mjs';
import {createFormatters} from '../extensions/flyingstars/web/formatters.mjs';
import {projectContact,contactText,contact as defaultContact} from '../../src/content/contact.mjs';
import {PROJECT_FACTS,projectValue,projectFactPath} from '../../src/content/project-facts.mjs';
import {BUSINESS_FACTS,businessText} from '../../src/content/business-facts.mjs';
import {PRICE_MODEL} from '../../src/content/price-model.mjs';
import {SHOW_DURATION,durationText} from '../../src/content/show-duration.mjs';
import defaultExtras from '../../src/content/show-extras.json' with {type:'json'};
import {offerTextCore,percent} from '../../src/content/offer-core.mjs';
import {money} from '../../src/lib/price-core.mjs';
import {formatNumber,localeFormat} from '../../src/i18n/routing.mjs';
import {translatorFor} from '../../src/i18n/ui-core.mjs';
import defaultUi from '../../src/i18n/ui.json' with {type:'json'};

const kinds={'package/':['Show-Pakete (alt)','package','Show-Pakete (alt)'],'person/':['Person','user','Team'],'customer/':recordKinds['customer/'],'press/':recordKinds['press/'],'shared-list/':recordKinds['shared-list/'],'media/':['Bild','image','Mediathek'],'page/':['Seite','file-text','Seiten'],'post/':['Blogartikel','newspaper','Blog'],'project/':['Projekt','folder-open','Projekte'],'site/':['Website-Daten','settings','Website-Daten'],'motif/':['Drohnenmotiv','layout-grid','Drohnenmotive'],'playlist/':['Konfigurator-Motivliste','list-ordered','Konfigurator-Motivlisten'],'faq/':['Frage','circle-help','FAQ']};
const localeNames={de:'Deutsch',en:'English',nl:'Nederlands'};
const localeOf=id=>/^\w+\/(en|nl)\//.exec(id)?.[1]||'de';
const sourceIdOf=id=>id.replace(/^(\w+)\/(?:en|nl)\//,'$1/');
// Only language records carry a language tag; site data, motifs, people, customers and media are the same in every language.
const localized=id=>/^(page|post|project|faq)\//.test(id);
const name=record=>localized(record.id)?`${record.title} · ${localeOf(record.id).toUpperCase()}`:record.title;
const group=id=>id.split('/')[0];

/** Where a change shows (AFE recordScope, same answer in the runtime adapter): every page, several pages, one page. */
const siteWide=new Set(['site/contact','site/ui','site/navigation','site/business-facts','site/price-model','site/show-duration','site/show-extras','site/occasions','site/safety-concept','site/sustainability-pillars','site/preview-policy','site/motifs','site/configurator-playlists']);
export function recordScope(id){
 if(siteWide.has(id))return 'site';
 if(id==='site/project-facts'||/^(person|customer|press|shared-list|faq|media)\//.test(id))return 'shared';
 if(/^(page|post|project)\//.test(id))return 'page';
 return null;
}

/** Key facts of a project live in the shared list site/project-facts. A project's panel edits only its own entries. */
const projectKeys=data=>{
 const keys=new Set();
 const walk=value=>{
  if(typeof value==='string'){for(const match of value.matchAll(/\{\{project\.([\w-]+)\./g))keys.add(match[1]);return;}
  if(!value||typeof value!=='object')return;
  if(typeof value.project==='string'&&typeof value.field==='string')keys.add(value.project);
  Object.values(value).forEach(walk);
 };
 [data?.client,data?.date,data?.drones,data?.location,data?.showcase].forEach(walk);
 return keys;
};
const humanKey=key=>key.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
export function projection(record,{records=[]}={}){
 if(!record?.id?.startsWith('project/'))return null;
 const facts=records.find(r=>r.id==='site/project-facts')?.data;
 if(!facts||typeof facts!=='object')return null;
 const slug=record.id.split('/').at(-1),keys=[...projectKeys(record.data)];
 if(!keys.length&&Object.hasOwn(facts,slug))keys.push(slug);
 // The project's own entry first and simply called "Eckdaten"; another show it refers to is named.
 const own=keys.includes(slug)?slug:keys[0];
 return keys.filter(key=>Object.hasOwn(facts,key)).sort((a,b)=>(b===own)-(a===own)).map(key=>{
  const other=key===own?null:records.find(r=>r.id===`project/${key}`);
  return {ownerId:'site/project-facts',prefix:[key],label:key===own?'Eckdaten':`Eckdaten · ${other?.data?.showcase?.name||other?.title||humanKey(key)}`};
 });
}

// Page picker: short editorial names in the language of the page, never the SEO title.
const normalize=route=>{const path=String(route??'').trim().replace(/^\/+|\/+$/g,'');return !path||path==='index'?'/':`/${path}/`;};
const homeLabel={de:'Startseite',en:'Home',nl:'Home'};
// The head before ":" or a dash, unless that leaves a single word of a short title ("Testflug: Wie eine Drohnenshow entsteht").
const shortTitle=title=>{
 const full=String(title??'').replace(/­/g,'').replace(/\s*\([^)]*\)/g,'').trim(),head=full.split(/:\s|\s[–—|·]\s/)[0].trim();
 return head.split(/\s+/).length<2&&full.length<=48?full:head;
};
function navLabels(records){
 const ui=records.find(r=>r.id==='site/ui')?.data||{},navigation=records.find(r=>r.id==='site/navigation')?.data||{},labels=new Map();
 const text=(label,locale)=>(Object.hasOwn(ui,label)?ui[label]?.[locale]??ui[label]?.de:label);
 const links=[...(navigation.nav||[]).flatMap(item=>[item,...(item.children||[])]),...(navigation.footer?.legal||[])];
 links.forEach((link,position)=>{
  const route=normalize(link.href?.split('#')[0]);
  if(route!=='/'&&!labels.has(route))labels.set(route,{label:locale=>text(link.label,locale),order:position});
 });
 const occasions=records.find(r=>r.id==='site/occasions')?.data?.occasions||[];
 occasions.forEach((occasion,position)=>{
  if(!occasion.page)return;
  const id='page/'+occasion.page.replace(/^\/+|\/+$/g,'');
  if(!labels.has(id))labels.set(id,{label:locale=>(occasion.menuLabel||occasion.label)?.[locale]??(occasion.menuLabel||occasion.label)?.de,order:links.length+position});
 });
 return labels;
}
const groupOf=type=>type==='post'?'Blog':type==='project'?'Projekte':'Seiten';
export function pageChoices(records){
 const labels=navLabels(records),byId=new Map(records.map(r=>[r.id,r]));
 return records.filter(r=>r.route&&!r.data?.draft&&['page','project','post'].includes(r.type)).map(r=>{
  const locale=localeOf(r.id),route=normalize(r.route),source=byId.get(sourceIdOf(r.id));
  const sourceRoute=source?.route?normalize(source.route):normalize(routeTools.splitLocale(route).path);
  const nav=r.type==='page'?labels.get(sourceRoute)||labels.get(sourceIdOf(r.id)):null;
  const label=r.data?.shortTitle?.trim()||(r.type==='page'&&sourceRoute==='/'?homeLabel[locale]:null)||r.data?.showcase?.name?.trim()||nav?.label(locale)||shortTitle(r.title)||r.title;
  const time=r.type==='post'?Date.parse(String(r.data?.date??'')):NaN;
  const order=r.type==='page'?(sourceRoute==='/'?-1:nav?.order):r.type==='project'?r.data?.showcase?.order:Number.isFinite(time)?-time:undefined;
  return {id:r.id,value:route,sourceRoute,locale,label:String(label).replace(/­/g,'').trim(),group:groupOf(r.type),...Number.isFinite(order)?{order}:{}};
 });
}
/** Short editorial name of a record for dialogs (translation review): "Startseite", "Über uns", "AIRPOWER24",
 * never a 70-character SEO title. Same sources as the page picker; records without a route keep their title. */
export function recordShortLabel(records,record){
 if(!record)return '';
 const locale=localeOf(record.id),type=record.type||record.id.split('/')[0],source=records.find(r=>r.id===sourceIdOf(record.id))||record;
 const route=source.route?normalize(source.route):record.route?normalize(routeTools.splitLocale(normalize(record.route)).path):null;
 const nav=type==='page'?(()=>{const labels=navLabels(records);return labels.get(route)||labels.get(sourceIdOf(record.id));})():null;
 const home=type==='page'&&(route==='/'||sourceIdOf(record.id)==='page/index')?homeLabel[locale]:null;
 const label=record.data?.shortTitle?.trim()||home||record.data?.showcase?.name?.trim()||nav?.label(locale)||(['page','project','post'].includes(type)?shortTitle(record.title):null)||record.title||record.id;
 return String(label).replace(/­/g,'').trim();
}
/** The routed record of the page in the frame: AFE passes the path without slashes ("index" for the start page). */
export function currentPage(records,route){
 const wanted=normalize(route);
 return records.find(r=>r.route&&['page','project','post'].includes(r.type)&&normalize(r.route)===wanted)||records.find(r=>r.id==='page/'+String(route).replace(/^\/+|\/+$/g,''))||null;
}

/** Eigenes Symbol je Website-Datensatz (Marc, 17.12.2026: „bei den globalen Einstellungen haben alle Sachen dieses
 * Cog-Icon, wir brauchen für jedes Ding ein eigenes Icon“). Dieselben Namen stehen als x-afe.collection.icon an den
 * Schemas (src/schemas/*.mjs); hier zusätzlich für Datensätze ohne eigene Sammlungsangabe (Website-Texte, Projektfakten,
 * Sicherheitskonzept, Nachhaltigkeitspunkte). Nur Namen aus dem Symbolsatz des Editors (AFE web/ui-icons.mjs). */
export const SITE_ICONS=Object.freeze({
 'site/contact':'phone','site/business-facts':'chart-no-axes-column','site/project-facts':'table-2','site/occasions':'party-popper',
 'site/navigation':'menu','site/ui':'languages','site/price-model':'euro','site/show-extras':'sparkles','site/show-duration':'timer',
 'site/preview-policy':'eye','site/safety-concept':'shield-check','site/sustainability-pillars':'leaf','site/motifs':'layout-grid',
 'site/configurator-playlists':'list-ordered','package/configuration':'package',
});
export const recordIcon=record=>SITE_ICONS[sourceIdOf(String(record?.id??''))]??null;

// Logos & Marken (Marc, 17.12.2026: „bei den meisten Logos sehe ich nur einen Path statt Bild … das darf es nirgends
// geben“). Logos sind keine Mediathek-Datensätze, sondern Dateien unter public/brand/logos/, die Felder speichern den Pfad
// als Text (logos[].file, pressItems[].logo, quality[].logo) oder im Kunden-Datensatz (customer/*.json → logo.src).
export const LOGO_COLLECTION='logos';
const LOGO_PATH=/^\/brand\/logos\/[a-z0-9][a-z0-9._-]*\.(svg|png|webp)$/;
export const isLogoPath=value=>typeof value==='string'&&LOGO_PATH.test(value);
const LOGO_MIME={svg:'image/svg+xml',png:'image/png',webp:'image/webp'};
const LOGO_WORDS={kunde:'Kunde',presse:'Presse',quali:'Qualität'};
// Schreibweisen, die sich nicht aus dem Dateinamen ergeben
const LOGO_NAMES={easa:'EASA',eon:'E.ON',mckinsey:'McKinsey',loreal:'L’Oréal',ntv:'ntv',heise:'heise',naturstrom:'naturstrom'};
/** „kunde-volkswagen-weiss.svg“ → „Volkswagen (Kunde)“ */
export function logoTitle(src){
 const [kind,...rest]=String(src).split('/').at(-1).replace(/\.[a-z0-9]+$/i,'').split('-');
 const words=(LOGO_WORDS[kind]?rest:[kind,...rest]).filter(word=>!['weiss','white','mono'].includes(word));
 const name=words.map(word=>LOGO_NAMES[word]??(word.length<=3?word.toUpperCase():word[0].toUpperCase()+word.slice(1))).join(' ')||'Logo';
 return LOGO_WORDS[kind]?`${name} (${LOGO_WORDS[kind]})`:name;
}
const logoUsage=(records,files)=>{
 const usage=new Map(files.filter(isLogoPath).map(src=>[src,[]]));
 for(const record of records){
  if(String(record?.id).startsWith('media/'))continue;
  const walk=(value,path)=>{
   if(isLogoPath(value)){if(!usage.has(value))usage.set(value,[]);usage.get(value).push({recordId:record.id,path,matchedBy:'src'});return;}
   if(value&&typeof value==='object')for(const [key,child] of Object.entries(value))walk(child,[...path,Array.isArray(value)?Number(key):key]);
  };
  walk(record?.data,[]);
 }
 return usage;
};
/** Die Mediathek mit der Sammlung „Logos & Marken“. `files`: weitere Logo-Pfade ohne Verwendung (nur der Server kennt den Ordner). */
export function withLogos(result,records,files=[]){
 const known=new Set((result?.assets||[]).map(asset=>asset.data?.src));
 const logos=[...logoUsage(records,files)].filter(([src])=>!known.has(src)).sort(([a],[b])=>a.localeCompare(b)).map(([src,usage])=>({
  id:'media/logo-'+src.split('/').at(-1).replace(/[^a-z0-9-]+/gi,'-').toLowerCase(),
  data:{src,title:logoTitle(src),defaultAlt:'',mime:LOGO_MIME[LOGO_PATH.exec(src)[1]]},collections:[LOGO_COLLECTION],usage,
 }));
 if(!logos.length)return result;
 const collections=[...(result.collections||[])],entry={id:LOGO_COLLECTION,label:'Logos & Marken',count:logos.length};
 const all=collections.find(c=>c.id==='all');if(all)all.count+=logos.length;
 // Hinter „Alle“ und den Sammlungen der Datensatztypen, vor „Nicht verwendet“
 const unused=collections.findIndex(c=>c.id==='unused');collections.splice(unused<0?collections.length:unused,0,entry);
 return {...result,collections,assets:[...(result.assets||[]),...logos]};
}
const logoLibrary=records=>withLogos(library(records),records);
// Bildfelder, die nur einen Pfad speichern (Logo, Vorschaubild beim Teilen), neben den Bildobjekten {src, alt, …}
const srcOf=value=>typeof value==='string'?value:value?.src;
const selectMedia=(existing,asset,field)=>typeof existing==='string'||field?.media?.shape?.kind==='path'||field?.['x-afe']?.media?.shape?.kind==='path'||field?.kind==='text'||field?.kind==='union'?asset.data.src:chooseImage(existing||{},asset);
const referencePrefixes={projects:'project/',people:'person/',customers:'customer/',press:'press/','shared-lists':'shared-list/'};
const findRecord=(records,id)=>{
 if(!id||!records)return null;
 if(records instanceof Map)return records.get(id)??null;
 if(Array.isArray(records))return records.find(r=>r?.id===id)??null;
 if(typeof records.record==='function')return records.record(id)??null;
 if(Array.isArray(records.records))return records.records.find(r=>r?.id===id)??null;
 if(typeof records.get==='function')return records.get(id)??null;
 return null;
};
/** Determines whether a list or item path stores customer or press reference IDs. */
export function referenceCollectionForPath(record,path){
 if(!Array.isArray(path)||!path.length)return null;
 const listPath=typeof path.at(-1)==='number'?path.slice(0,-1):path;
 const field=listPath.at(-1);
 if(field==='items'){
  if(listPath.length!==1)return null;
  const collection=record?.data?.itemCollection;
  return ['customers','press'].includes(collection)?collection:null;
 }
 const section=listPath[0]==='sections'&&Number.isInteger(listPath[1])?record?.data?.sections?.[listPath[1]]:null;
 if(section?.type&&section.type!=='logoBar')return null;
 if(field==='customers')return 'customers';
 if(field==='override')return {customerList:'customers',pressList:'press'}[listPath.at(-2)]??null;
 return null;
}
/** Resolves a reference item ID inside shared-list/* (items) or logoBar (customerList.override, pressList.override, customers)
 * to its real display name (e.g. 'heise' → 'heise online', 'ndr' → 'NDR', 'eon' → 'E.ON'), falling back to itemId. */
export function resolveItemLabel(recordId,path,itemId,records){
 if(typeof itemId!=='string'||!itemId)return typeof itemId==='string'?itemId:'';
 const record=typeof recordId==='object'&&recordId!==null?recordId:findRecord(records,recordId);
 const collection=referenceCollectionForPath(record,path);
 if(!collection)return itemId;
 const prefix=referencePrefixes[collection];
 const target=prefix?findRecord(records,prefix+itemId):null;
 const display=target?.data?.name;
 return typeof display==='string'&&display.trim()?display.trim():itemId;
}
/** Zeilen der Logo- und Kunden-Listen (Laufband, Presse, Qualität & Sicherheit) mit Vorschau des Logos. */
function logoRowSummary(record,path,entry,index,helpers){
 const own=listItemSummary(record,path,entry,index,helpers);
 if(own)return own;
 if(typeof entry==='string'){
  const collection=referenceCollectionForPath(record,path);
  if(!collection)return null;
  const target=findRecord(helpers,referencePrefixes[collection]+entry);
  const title=resolveItemLabel(record,path,entry,helpers);
  const src=srcOf(target?.data?.logo);
  const {display,reason}=collection==='press'&&target&&!target.data?.cleared
   ? {display:'text',reason:'Keine Logofreigabe'}
   : !src ? {display:'unavailable',reason:target?'Logo fehlt':'Eintrag fehlt'}
   : logoStatus(src)??{display:'logo'};
  return {title,display,...(display==='logo'?{thumb:src}:{reason,badge:display==='text'?'Text':'Nicht verfügbar',subtitle:reason,muted:true})};
 }
 if(!entry||typeof entry!=='object'||Array.isArray(entry))return null;
 // Nur Logo-Einträge: ein Logo-Pfad, oder im Laufband (logos[]) das Live-PNG aus dem Medienspeicher
 const logo=[entry.file,entry.logo].find(isLogoPath)??(path?.at(-2)==='logos'&&typeof entry.image?.src==='string'?entry.image.src:null);
 if(!logo)return null;
 const title=[entry.name,entry.title].find(value=>typeof value==='string'&&value.trim());
 return {title:title?helpers?.inlinePlain?.(title)??title:logoTitle(logo),thumb:logo};
}
// Fallstudien (Marc, 17.12.2026: „beim Artikeltext von Böllerciao steht nur ‚aus dem Live-Inventar übernommen‘ … weird,
// dass wir dieses Artikeltext-Ding noch haben“): Eine Referenz mit Fallstudie zeigt ausschließlich showcase
// (CaseStudy.astro); der Markdown-Text darunter wird nirgends ausgegeben und enthält nur Herkunftsnotizen. Blogartikel
// und Referenzen ohne Fallstudie behalten ihren Text. Gleiche Regel im Laufzeit-Adapter (omitField).
export const unusedCaseBody=(id,data,path)=>/^project\//.test(String(id))&&!!data?.showcase&&path?.length===1&&path[0]==='body';

// ---------------------------------------------------------------------------
// Dynamischer Fakten-/Token-Katalog für Inline-Token-Chips ({{contact.*}},
// {{price.*}}, {{offer.*}}, {{duration.*}}, {{facts.*}}, {{project.*}}). Liest aus den
// aktuellen Editor-Datensätzen (Live-Vorschau ungespeicherter Änderungen) und
// liefert ownerId + ownerPath für direktes Klick-Bearbeiten am Chip.
// ---------------------------------------------------------------------------
const TOKEN_GROUPS=Object.freeze({
 contact:'Kontakt',
 price:'Preise',
 offer:'Extras & Angebote',
 duration:'Showdauer',
 facts:'Geschäftsfakten',
 project:'Projekt-Eckdaten',
});
const BUSINESS_FACT_LABELS=Object.freeze({
 responseHours:'Antwortzeit (Stunden)',
 depositPercent:'Anzahlung (%)',
 earlyBookingPercent:'Frühbucherrabatt (%)',
 liabilityEUR:'Haftpflicht-Deckung (€)',
 renewablePercent:'Ökostrom-Anteil (%)',
 droneWeightGrams:'Drohnengewicht (g)',
 indoorDroneWeightMaxGrams:'Höchstgewicht Indoor-Drohne (g)',
 maxAltitudeMetres:'Maximale Flughöhe (m)',
 windForce:'Maximale Windstärke (Beaufort)',
 showsTotal:'Shows insgesamt',
 showsFloor:'Shows (Mindestzahl)',
 maxShowDrones:'Größte Show (Drohnen)',
 foundedYear:'Gründungsjahr',
 showsPerYear:'Shows pro Jahr (Mindestzahl)',
 planningWeeksMin:'Planungsvorlauf (Min. Wochen)',
 planningWeeksMax:'Planungsvorlauf (Max. Wochen)',
 setupLeadHours:'Vorlaufzeit vor Ort (Stunden)',
 offerDronesMin:'Drohnen-Spanne (Min.)',
 offerDronesMax:'Drohnen-Spanne (Max.)',
});
const BUSINESS_DISPLAY_LABELS=Object.freeze({
 plus:'mit +',
 hours:'Stunden',
 shows:'Shows',
 discount:'Rabatt',
 percent:'%',
 number:'Zahl',
});
const PROJECT_FIELD_LABELS=Object.freeze({
 client:'Auftraggeber',
 drones:'Drohnen',
 date:'Datum',
 endDate:'Enddatum',
 location:'Spielort',
 shows:'Shows',
 totalDrones:'Drohnen gesamt',
});
const safeLocale=locale=>['de','en','nl'].includes(locale)?locale:'de';
const recordData=(records,id,fallback)=>{
 const hit=Array.isArray(records)?records.find(r=>r?.id===id)?.data:null;
 return hit&&typeof hit==='object'?hit:fallback;
};
const cleanToken=raw=>String(raw??'').trim().replace(/^\{\{|\}\}$/g,'').trim();

function resolvePriceFromModel(subpath,model,locale){
 const base=model?.base??PRICE_MODEL.base;
 const perDrone=model?.perDrone??PRICE_MODEL.perDrone;
 const drones=model?.drones??PRICE_MODEL.drones;
 const tiers=Array.isArray(model?.tiers)?model.tiers:PRICE_MODEL.tiers;
 const early=model?.discounts?.early??PRICE_MODEL.discounts.early;
 const tierIndex=id=>Math.max(0,tiers.findIndex(t=>t.id===id));
 if(subpath==='from')return {label:`Ab-Preis (${base.drones} Drohnen)`,previewValue:money(base.price,locale),ownerPath:['base','price']};
 if(subpath==='base')return {label:'Basispreis',previewValue:money(base.price,locale),ownerPath:['base','price']};
 if(subpath==='perDrone')return {label:'Preis je weiterer Drohne',previewValue:money(perDrone,locale),ownerPath:['perDrone']};
 if(subpath==='maxDiscount')return {label:'Frühbucherrabatt (max.)',previewValue:percent(early.percent,locale),ownerPath:['discounts','early','percent']};
 if(subpath==='discount.early')return {label:'Frühbucherrabatt',previewValue:percent(early.percent,locale),ownerPath:['discounts','early','percent']};
 if(subpath==='discount.earlyMinDrones')return {label:'Mindest-Drohnen für Frühbucherrabatt',previewValue:formatNumber(early.minDrones,localeFormat(locale)),ownerPath:['discounts','early','minDrones']};
 const listMatch=/^list\.(\d+)$/.exec(subpath);
 if(listMatch){
  const n=Number(listMatch[1]);
  if(n<drones.min||n>drones.max)return null;
  const amount=base.price+Math.max(0,n-base.drones)*perDrone;
  return {label:`Listenpreis ${n} Drohnen`,previewValue:money(amount,locale),ownerPath:['perDrone']};
 }
 const tierMatch=/^tier\.(gemeinsam|detail)$/.exec(subpath);
 if(tierMatch){
  const idx=tierIndex(tierMatch[1]),tier=tiers[idx];
  if(!tier)return null;
  return {label:tierMatch[1]==='gemeinsam'?'Aufpreis Design „Gemeinsam“':'Aufpreis Design „Detail“',previewValue:money(tier.surcharge,locale),ownerPath:['tiers',idx,'surcharge']};
 }
 return null;
}

const OFFER_META=Object.freeze({
 'indoor.priceAmount':{label:'Indoor-Einstiegspreis (Betrag)',ownerPath:['indoor','price','amount']},
 'indoor.priceLine':{label:'Indoor-Einstiegspreis (Zeile)',ownerPath:['indoor','price','amount']},
 'indoor.priceGuide':{label:'Indoor-Richtpreis',ownerPath:['indoor','price','amount']},
 'indoor.drones.min':{label:'Indoor-Drohnen (min.)',ownerPath:['indoor','drones','min']},
 'indoor.drones.max':{label:'Indoor-Drohnen (max.)',ownerPath:['indoor','drones','max']},
 'indoor.ceilingMin':{label:'Indoor-Mindesthöhe (m)',ownerPath:['indoor','ceilingMin']},
 'indoor.ceilingWords':{label:'Indoor-Mindesthöhe (Wort)',ownerPath:['indoor','ceilingMin']},
 'film.priceSuffix':{label:'Drohnenvideo-Aufpreis',ownerPath:['film','price','amount']},
 'film.priceLine':{label:'Drohnenvideo-Preis',ownerPath:['film','price','amount']},
 'film.priceAmount':{label:'Drohnenvideo-Betrag',ownerPath:['film','price','amount']},
 'film.included':{label:'Drohnenvideo inklusive in',ownerPath:['film','includedIn']},
 'schweiz.priceLine':{label:'Schweiz-Zuschlag',ownerPath:['schweiz','price','amount']},
 'schweiz.priceAmount':{label:'Schweiz-Zuschlag (Betrag)',ownerPath:['schweiz','price','amount']},
});

const CONTACT_META=Object.freeze({
 'phone.international':{label:'Telefon (international)',ownerPath:['phone']},
 'phone.label':{label:'Telefon (national)',ownerPath:['phone']},
 'phone.href':{label:'Telefon-Link',ownerPath:['phone']},
 email:{label:'E-Mail',ownerPath:['email']},
});

const DURATION_META=Object.freeze({
 'outdoor.min':{label:'Showdauer Outdoor (min.)',ownerPath:['outdoor','min']},
 'outdoor.max':{label:'Showdauer Outdoor (max.)',ownerPath:['outdoor','max']},
 'outdoor.typical':{label:'Showdauer Outdoor (typisch)',ownerPath:['outdoor','typical']},
 'indoor.min':{label:'Showdauer Indoor (min.)',ownerPath:['indoor','min']},
 'indoor.max':{label:'Showdauer Indoor (max.)',ownerPath:['indoor','max']},
});

/** Löst einen einzelnen Fakten-Platzhalter (mit oder ohne {{ }}) gegen die aktuellen Datensätze auf. */
export function resolveToken(rawToken,records=[],locale='de'){
 const token=cleanToken(rawToken);
 if(!token)return null;
 const lang=safeLocale(locale);
 const dot=token.indexOf('.');
 if(dot<=0)return null;
 const namespace=token.slice(0,dot),rest=token.slice(dot+1);
 try{
  if(namespace==='contact'){
   const meta=CONTACT_META[rest];if(!meta)return null;
   const raw=recordData(records,'site/contact',null);
   const projected=raw?projectContact(raw):defaultContact;
   const previewValue=contactText(`{{${token}}}`,projected);
   if(previewValue===`{{${token}}}`)return null;
   return {token,namespace,groupLabel:TOKEN_GROUPS.contact,label:meta.label,previewValue,ownerId:'site/contact',ownerPath:meta.ownerPath};
  }
  if(namespace==='price'){
   const model=recordData(records,'site/price-model',PRICE_MODEL);
   const resolved=resolvePriceFromModel(rest,model,lang);
   if(!resolved)return null;
   return {token,namespace,groupLabel:TOKEN_GROUPS.price,label:resolved.label,previewValue:resolved.previewValue,ownerId:'site/price-model',ownerPath:resolved.ownerPath};
  }
  if(namespace==='duration'){
   const meta=DURATION_META[rest];if(!meta)return null;
   const source=recordData(records,'site/show-duration',SHOW_DURATION);
   const previewValue=durationText(`{{${token}}}`,source);
   if(previewValue===`{{${token}}}`)return null;
   return {token,namespace,groupLabel:TOKEN_GROUPS.duration,label:meta.label,previewValue,ownerId:'site/show-duration',ownerPath:meta.ownerPath};
  }
  if(namespace==='offer'){
   const source=recordData(records,'site/show-extras',defaultExtras);
   const ui=recordData(records,'site/ui',defaultUi);
   const previewValue=offerTextCore(`{{${token}}}`,lang,source,{t:translatorFor(ui,lang)});
   if(previewValue===`{{${token}}}`)return null;
   const meta=OFFER_META[rest];
   const parts=rest.split('.');
   const ownerPath=meta?.ownerPath??(parts.length===2&&parts[1].startsWith('price')?[parts[0],'price','amount']:parts);
   return {token,namespace,groupLabel:TOKEN_GROUPS.offer,label:meta?.label??`Angebot · ${rest}`,previewValue,ownerId:'site/show-extras',ownerPath};
  }
  if(namespace==='facts'){
   const [key,display,...extra]=rest.split('.');
   if(!key||extra.length)return null;
   const source=recordData(records,'site/business-facts',BUSINESS_FACTS);
   if(!Object.hasOwn(source,key))return null;
   const previewValue=businessText(`{{${token}}}`,lang,source);
   if(previewValue===`{{${token}}}`)return null;
   const baseLabel=BUSINESS_FACT_LABELS[key]??key;
   const label=display?`${baseLabel} (${BUSINESS_DISPLAY_LABELS[display]??display})`:baseLabel;
   return {token,namespace,groupLabel:TOKEN_GROUPS.facts,label,previewValue,ownerId:'site/business-facts',ownerPath:[key,'value']};
  }
  if(namespace==='project'){
   const [slug,field,display]=rest.split('.');
   if(!slug||!field)return null;
   const source=recordData(records,'site/project-facts',PROJECT_FACTS);
   if(!Object.hasOwn(source,slug))return null;
   const previewValue=String(projectValue({project:slug,field,display:display??(['date','endDate'].includes(field)?'iso':undefined)},lang,source));
   const projectRecord=Array.isArray(records)?records.find(r=>r?.id===`project/${slug}`):null;
   const projectName=projectRecord?.data?.showcase?.name||projectRecord?.title||humanKey(slug);
   const fieldLabel=PROJECT_FIELD_LABELS[field]??field;
   const label=display?`${projectName} · ${fieldLabel} (${display})`:`${projectName} · ${fieldLabel}`;
   return {token,namespace,groupLabel:TOKEN_GROUPS.project,label,previewValue,ownerId:'site/project-facts',ownerPath:projectFactPath({project:slug,field})};
  }
 }catch{return null;}
 return null;
}

/** Liefert den vollständigen Katalog aller verfügbaren Fakten-Platzhalter mit Live-Vorschauwerten. */
export function tokenCatalog(records=[],locale='de'){
 const lang=safeLocale(locale);
 const tokens=[
  ...Object.keys(CONTACT_META).map(key=>`contact.${key}`),
  'price.from','price.base','price.perDrone','price.discount.early','price.maxDiscount','price.discount.earlyMinDrones',
  'price.list.200','price.list.300','price.list.500','price.list.1000','price.tier.gemeinsam','price.tier.detail',
  ...Object.keys(DURATION_META).map(key=>`duration.${key}`),
  ...Object.keys(OFFER_META).map(key=>`offer.${key}`),
 ];
 const businessFacts=recordData(records,'site/business-facts',BUSINESS_FACTS);
 for(const key of Object.keys(businessFacts||{})){
  tokens.push(`facts.${key}`);
  if(['showsFloor','showsPerYear','offerDronesMax'].includes(key))tokens.push(`facts.${key}.plus`);
  if(['responseHours','setupLeadHours'].includes(key))tokens.push(`facts.${key}.hours`);
 }
 const facts=recordData(records,'site/project-facts',PROJECT_FACTS);
 for(const [slug,entry]of Object.entries(facts||{})){
  if(!entry||typeof entry!=='object')continue;
  for(const field of ['client','drones','date','endDate','location','shows']){
   if(entry[field]!==undefined)tokens.push(`project.${slug}.${field}`);
  }
  if(entry.drones!==undefined&&entry.shows!==undefined)tokens.push(`project.${slug}.totalDrones`);
 }
 return tokens.map(token=>resolveToken(token,records,lang)).filter(Boolean);
}

// AFE 0.8 ruft den Hook teils nur mit dem Datensatz auf. Der Server prüft jede Löschung erneut.
function canDelete(item,records=[]){
 const references=item?.id?.startsWith('customer/')?customerReferences:item?.id?.startsWith('press/')?pressReferences:null;
 return !!references && Array.isArray(records) && references(records,item).length===0;
}

// Shared fields follow the source language. Index the policy once per immutable draft value,
// including whole shared containers. Reordering rows creates a new value with new paths.
const sharedControls=new WeakMap();
function projectedField(item,data,path){
 if(!item?.schema||!data||data.legacyPath||localeOf(item.id)==='de')return false;
 let hidden=sharedControls.get(data);
 if(!hidden){
  hidden=new Set(sharedPaths(item.schema,data).map(p=>JSON.stringify(p)));
  sharedControls.set(data,hidden);
 }
 for(let n=path.length;n>0;n--)if(hidden.has(JSON.stringify(path.slice(0,n))))return true;
 return false;
}

function hiddenMediaSide(data,path){
 if(path.at(-1)!=='mediaSide')return false;
 const section=path.slice(0,-1).reduce((parent,key)=>parent?.[key],data);
 return section?.type==='textMedia'&&sectionMedia(section).mode==='none';
}

// Probe each optional capability against the installed host's closed vocabulary.
import {createBrowserExtensionRegistry} from '../../node_modules/astro-frontend-editor/web/extensions.mjs';
const supported=Object.fromEntries(Object.entries({planReview,prepareSave,presentPreview}).filter(([key,hook])=>{
 try{createBrowserExtensionRegistry([{name:'flyingstars/probe',contractVersion:'1.0',hooks:{[key]:hook}}]);return true;}
 catch(error){if(!String(error).includes('Invalid extension hook: '+key))throw error;return false;}
}));
export default [{name:'flyingstars/design',contractVersion:'1.0',hooks:{
 attributePolicy,isRuntime:node=>!!node.querySelector?.('canvas,video,form,[data-rotate]')||!!node.matches?.('canvas,video,form,[data-rotate]'),routeTools:()=>routeTools,recordKinds:()=>kinds,navigatorOrder:()=>['page','post','project','faq','person','customer','press','shared-list','media','motif','playlist','site','package'],
 // Language records, no overlay storage (no translationStorage hook): the switcher shows each language's own records.
 languages:()=>({source:'de',locales:{en:localeNames.en,nl:localeNames.nl}}),localeNames:()=>localeNames,
 pageChoices,pageGroups:()=>['Seiten','Projekte','Blog'],currentPage,navigatorName:name,
 navigation:records=>records.filter(r=>r.route).map(r=>({value:r.route,label:name(r)})),
 changeKinds:()=>Object.entries(kinds).map(([key,value])=>({test:id=>id.startsWith(key),title:value[2],icon:value[1]})),recordGroup:group,
 recordScope,projection,singletonKinds:()=>['motif','playlist'],
 mediaLibrary:logoLibrary,mediaUsage,mediaUsers,mediaCollection:collectionOf,isMedia:r=>r.type==='media',mediaSource:srcOf,imageSummary:v=>({label:typeof v==='string'?(isLogoPath(v)?logoTitle(v):v.split('/').at(-1)||'Bild'):v?.caption?.trim()||v?.alt?.trim()||v?.src?.split('/').at(-1)||'Bild',thumb:srcOf(v)}),mediaRecordFor:(records,id)=>records.find(r=>r.id===id)||null,mediaSelection:(v,assets=[])=>assets.find(a=>a.data.src===srcOf(v))?.id||null,selectedMedia:selectMedia,uploadedMediaId:uploaded=>uploaded.assetId,mediaUsageKeys:()=>['src','alt','width','height'],
 resolveReference:(records,value,reference)=>records.find(r=>r.address?.collection===reference?.collection&&r.address.id===value)||(referencePrefixes[reference?.collection]?records.find(r=>r.id===referencePrefixes[reference.collection]+value):undefined),referencePrefix:reference=>referencePrefixes[reference?.collection]??null,referencedRecords:(records,reference)=>records.filter(r=>r.address?.collection===reference?.collection),mediaAssetSearch:asset=>[asset.data.title,asset.data.defaultAlt,asset.data.src],mediaSearchText:r=>r.data?.defaultAlt,
 ...supported,beforeSave:reviewLocales,uniqueSection,siteChange:keyedListChange,optionalFieldAllowed:()=>true,canDelete,isPage:item=>item.type==='page',
 omitRecordField:(item,data,path)=>projectedField(item,data,path)||hiddenMediaSide(data,path)||['translationSourceHash','translationContractVersion','translationEvidence','translationReview','legacyPath','todo'].includes(path[0])||path.at(-1)==='_key'||unusedCaseBody(item?.id,data,path),inlineCodec:()=>'flyingstars/design-plain',
 // Drohnenmotive, Konfigurator-Motivlisten und Kunden: Zeilen mit Vorschau und Namen
 listItemSummary:logoRowSummary,recordIcon,tokenCatalog,resolveToken,
},widgets:{'flyingstars/image':{render:imageControl},'flyingstars/motif-picker':motifPicker},codecs:{'flyingstars/design-plain':inlineCodec},
 // AFE decision-002 B3 (contract 1.0 addition, v0.12): computed fact occurrences (data-afe-format) re-projected in the frame
 formatters:createFormatters({resolveToken})}];
