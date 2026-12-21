import {isDeepStrictEqual} from 'node:util';
import {assertKnownFields} from '../src/i18n/contract.mjs';
import path from 'node:path';
import {readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createExtensionRegistry,LegacySourceAdapter} from 'astro-frontend-editor/runtime/extensions';
import {mediaHooks} from './design/media.mjs';
import {templates} from './design/templates.mjs';
import {loadIconCatalog} from './design/icon-catalog.mjs';
import {customerReferences,pressReferences} from './extensions/flyingstars/web/record-kinds.mjs';
import {routeTools} from './extensions/flyingstars/web/routing.mjs';
import {localeTransactions} from './design/locale-transactions.mjs';
import {recordScope,withLogos,isLogoPath,unusedCaseBody,tokenCatalog} from './design/browser-site.mjs';
import {sectionMedia} from '../src/lib/section-media.mjs';
const hiddenMediaSide=(data,field)=>{if(field.at(-1)!=='mediaSide')return false;const section=field.slice(0,-1).reduce((parent,key)=>parent?.[key],data);return section?.type==='textMedia'&&sectionMedia(section).mode==='none';};
export {compatibility} from './extensions/flyingstars/runtime-compatibility.mjs';

// Keyed lists (every item an object with a unique _key) holding the same keys in another order.
const keyedOrder=(old,value)=>{
 if(!Array.isArray(old)||!Array.isArray(value)||old.length!==value.length||!old.length)return null;
 const keys=list=>list.map(item=>item&&typeof item==='object'&&typeof item._key==='string'?item._key:null);
 const before=keys(old),after=keys(value);
 if(before.includes(null)||after.includes(null)||new Set(before).size!==before.length)return null;
 const set=new Set(before);if(!after.every(key=>set.has(key))||before.every((key,i)=>key===after[i]))return null;
 return {before,after};
};
/** Leaf patches turning `before` into `after`. With moves=true (commit through the SourceTransaction), a reordered
 * keyed list becomes `move` operations plus the item edits, not one `set` per shifted leaf: a section swap stays one
 * operation and keeps every moved item's YAML formatting. The preview encoder only understands set/unset. */
export function changedLeaves(before,after,{moves=false}={}){
 const changed=[];
 const diff=(old,value,path=[])=>{
  if(isDeepStrictEqual(old,value))return;
  if(path.length===1&&['translationEvidence','translationReview'].includes(path[0])&&old!==undefined&&value!==undefined){changed.push({path,value:undefined},{path,value});return;}
  const order=moves&&keyedOrder(old,value);
  if(order){
   const current=[...order.before],items=new Map(old.map(item=>[item._key,item]));
   order.after.forEach((key,to)=>{const from=current.indexOf(key);if(from!==to){current.splice(to,0,current.splice(from,1)[0]);changed.push({kind:'move',path,from,to});}});
   value.forEach((item,i)=>diff(items.get(item._key),item,[...path,i]));
   return;
  }
  if(old&&value&&typeof old==='object'&&typeof value==='object'&&!(old instanceof Date)&&!(value instanceof Date)&&Array.isArray(old)===Array.isArray(value)&&(!Array.isArray(old)||old.length===value.length)){
   for(const key of new Set([...Object.keys(old),...Object.keys(value)]))diff(old[key],value[key],[...path,Array.isArray(value)?Number(key):key]);
  }else changed.push({path,value});
 };
 diff(before,after);return changed;
}

class FlyingStarsSourceAdapter extends LegacySourceAdapter {
 decode(source,text){
  this.decodedFiles??=new Map();const cached=this.decodedFiles.get(source.id);
  if(cached?.text===text&&cached.schema===source.schema)return {raw:structuredClone(cached.raw),doc:cached.doc};
  const decoded=super.decode(source,text);assertKnownFields(source.schema,decoded.raw);
  this.decodedFiles.set(source.id,{text,schema:source.schema,raw:structuredClone(decoded.raw),doc:decoded.doc});
  return decoded;
 }
 // AFE's root reconciliation reparses the whole YAML for EVERY member, even
 // unchanged evidence fields. Derive only changed leaves before invoking it.
 encode(source,raw,doc,patches=[]){
  if(!doc||!patches.some(p=>p.path.length===0))return super.encode(source,raw,doc,patches);
  const changed=changedLeaves(this.decode(source,doc.bytes).raw,raw);
  return super.encode(source,raw,doc,changed);
 }
 async commit(updated,context){
  const tx=this.registry.begin(context.parent),binaryWrites=[];
  for(const update of updated){
   if(!update.address){binaryWrites.push(update);continue;}
   const kind=update.kind||(update.bytes===null?'delete':update.before===null?'create':'set');
   if(kind!=='set'){await tx.stage({kind,address:update.address,path:[],...kind==='delete'?{}:{value:update.raw}});continue;}
   const source=this.site.sourcesFromFiles([update.file]).find(s=>s.address.collection===update.address.collection&&s.address.id===update.address.id);
   const before=this.decode(source,update.before.toString('utf8')).raw;
   const patches=changedLeaves(before,update.raw,{moves:true});
   // Keep read/conflict participation even for an explicitly saved no-op.
   if(!patches.length)patches.push({path:[],value:update.raw});
   // Every patch of every file is staged into the same batched transaction (one parse, one render per file).
   for(const patch of patches)await tx.stage({kind:patch.kind??(patch.value===undefined?'unset':'set'),address:update.address,...patch});
  }
  return tx.commit({...context,binaryWrites});
 }

}

// Logos & Marken in der Mediathek (editor/design/browser-site.mjs withLogos): der Server kennt zusätzlich die Dateien
// unter public/brand/logos/, die noch kein Datensatz verwendet.
const LOGO_DIR='public/brand/logos';
export function logoFiles(root){
 try{return readdirSync(path.join(root,LOGO_DIR)).map(file=>'/brand/logos/'+file).filter(isLogoPath).sort();}
 catch(error){if(error.code==='ENOENT')return [];throw error;}
}
// Neue SVG-Logos (Marc, 17.12.2026: „… oder ein neues SVG hochladen“): AFE bereinigt SVG beim Hochladen (normalizeUpload →
// sanitizeSvg, nur statisches Vokabular, keine Skripte, Links oder Stile). Ein SVG-Logo liegt danach wie jedes Logo unter
// public/brand/logos/<sha256>.svg, damit Laufband, Presse und die einfarbigen Fassungen (src/lib/mono-logo.mjs) es finden.
// Freigeschaltet wird das erst, wenn der Mediathek-Datensatz (src/i18n/content-sources.mjs) diesen Pfad annimmt; vorher
// lehnt der Server SVG wie bisher mit 415 ab, statt ein Hochladen zuzulassen, das beim Speichern scheitert.
const SVG_LOGO=/^public\/brand\/logos\/([a-f0-9]{64})\.svg$/;
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export function logoMediaHooks(base,{svg=false}={}){
 if(!svg)return {};
 return {
  mediaPolicy:()=>{const policy=base.mediaPolicy();return {...policy,mime:/^image\/(png|jpeg|webp|svg\+xml)$/,
   write:(asset,id)=>{
    if(asset.mime!=='image/svg+xml')return policy.write(asset,id);
    const file=asset.src.split('/').at(-1);
    return {id:'media/'+id,data:{title:asset.title,src:'/brand/logos/'+file,defaultAlt:'',width:asset.width,height:asset.height,mime:asset.mime},file:'public/brand/logos/'+file};
   }};},
  validateBinaryWrite(write){
   const match=SVG_LOGO.exec(write.file);
   if(!match)return base.validateBinaryWrite(write);
   if(match[1]!==sha256(write.bytes))throw Error('Ungültiges Medienobjekt.');
  },
 };
}

/** The visitor schema is authoritative. Old package/site/translation records are deliberately not registered. */
export async function createFlyingStarsAdapter(root) {
 // One registry for build, CLIs and editor (src/i18n/content-sources.mjs); the editor adds only presentation.
 const {createContentSources}=await import(pathToFileURL(path.join(root,'src/i18n/content-sources.mjs')).href);
 const {types,recordId,sourceFor,sourcesFromFiles}=await createContentSources(root);
 const {sectionSchema}=await import(pathToFileURL(path.join(root,'src/schemas/content-schema.mjs')));
 const sharedTitles={'shared-list/customer-logos':'Kunden-Logos (Standard)','shared-list/press-logos':'Presse-Logos (Standard)','site/motifs':'Drohnenmotive','site/configurator-playlists':'Konfigurator-Motivlisten','site/occasions':'Anlässe','site/safety-concept':'Sicherheitskonzept Outdoor','site/sustainability-pillars':'Nachhaltigkeitspunkte'};
 const {contentRoute}=await import(pathToFileURL(path.join(root,'src/i18n/public-routes.mjs')));
 const recordRoute=record=>{const source=sourceFor(record.id);return source?contentRoute(source.address.collection,source.address.id,record.data):null;};
 const {LEGACY_MEDIA_ORIGIN,LEGACY_MEDIA_HOSTS}=await import(pathToFileURL(path.join(root,'src/site-policy.mjs')));
 const site={label:'FlyingStars',types,sourceFor,sourcesFromFiles,recordId,recordRoute,sectionSchema,sectionPolicy:{},
  editorialHref:/^(?:(?:https?:|mailto:|tel:)\/?.*|\/(?!\/)[^\s]*|#[^\s]*|\{\{contact\.phone\.href\}\})$/,
  createSourceAdapter:options=>new FlyingStarsSourceAdapter(options),previewPrefix:routeTools.previewPrefix,
  contentRoot:'src',contentCollections:types.map(t=>`src/content/${t.directory}/`),assetRoot:'public/assets',
  mediaOrigin:LEGACY_MEDIA_ORIGIN,mediaHosts:LEGACY_MEDIA_HOSTS,
  requiredOutput:['index.html','drohnenshow-preise/index.html','en/index.html','nl/index.html'],
  login:{layout:'split',logo:{src:'editor/login/logo.svg',srcDark:'editor/login/logo-dark.svg',alt:'FlyingStars'},image:{src:'editor/login/show.jpg',alt:''},imageFocus:'50% 45%',accent:'#f5a73c'},
  // Warm obsidian like the site (src/styles/global.css: ground 15 13 12, text 246 241 232, amber 245 167 60). AFE 0.7 theme.mjs
  // knows exactly these tokens; every text/surface pair was checked to WCAG AA (at least 4.5:1).
  theme:{mode:'dark',dark:{canvas:'#080706',surface:'#0f0d0c',raised:'#161311',panel:'#161311',field:'#1d1916',ink:'#f6f1e8',muted:'#b5a898',
   accent:'#f5a73c',accentHover:'#f7b95c',onAccent:'#0f0d0c',line:'#2d2621',lineStrong:'#4a3f36',toastSurface:'#1d1916',toastInk:'#f6f1e8',
   danger:'#e05252',onDanger:'#0f0d0c',disabledSurface:'#1b1714',disabledInk:'#a89c8b',statusSurface:'#1d1916',statusInk:'#f6f1e8'}},
  browserFiles:{'/src/lib/section-media.mjs':'src/lib/section-media.mjs','/node_modules/astro-frontend-editor/web/extensions.mjs':'node_modules/astro-frontend-editor/web/extensions.mjs','/src/i18n/review-scope.mjs':'src/i18n/review-scope.mjs','/src/content/offer-core.mjs':'src/content/offer-core.mjs','/src/lib/price-core.mjs':'src/lib/price-core.mjs','/src/content/price-model.mjs':'src/content/price-model.mjs','/src/content/price-model.json':'src/content/price-model.json','/src/i18n/contract.mjs':'src/i18n/contract.mjs','/src/i18n/contract-dependencies.mjs':'src/i18n/contract-dependencies.mjs','/src/i18n/transaction.mjs':'src/i18n/transaction.mjs','/src/i18n/field-policy.mjs':'src/i18n/field-policy.mjs','/src/i18n/sha256.mjs':'src/i18n/sha256.mjs','/src/i18n/language-invariant.mjs':'src/i18n/language-invariant.mjs','/src/i18n/keys.mjs':'src/i18n/keys.mjs','/src/i18n/ui.json':'src/i18n/ui.json','/src/i18n/ui-core.mjs':'src/i18n/ui-core.mjs','/src/i18n/routing.mjs':'src/i18n/routing.mjs','/src/i18n/url-slugs.mjs':'src/i18n/url-slugs.mjs','/src/content/project-facts.mjs':'src/content/project-facts.mjs','/src/content/project-facts.json':'src/content/project-facts.json','/src/content/contact.mjs':'src/content/contact.mjs','/src/content/contact.json':'src/content/contact.json','/src/content/show-duration.mjs':'src/content/show-duration.mjs','/src/content/show-duration.json':'src/content/show-duration.json','/src/content/show-extras.mjs':'src/content/show-extras.mjs','/src/content/show-extras.json':'src/content/show-extras.json','/src/content/business-facts.mjs':'src/content/business-facts.mjs','/src/content/business-facts.json':'src/content/business-facts.json','/src/lib/price.mjs':'src/lib/price.mjs','/src/i18n/routing.mjs':'src/i18n/routing.mjs','/browser-site.mjs':'editor/browser-site.mjs','/design/browser-site.mjs':'editor/design/browser-site.mjs','/design/locale-review.mjs':'editor/design/locale-review.mjs','/design/inline.mjs':'editor/design/inline.mjs','/design/media-browser.mjs':'editor/design/media-browser.mjs','/extensions/flyingstars/web/media-usage.mjs':'editor/extensions/flyingstars/web/media-usage.mjs','/extensions/flyingstars/web/record-kinds.mjs':'editor/extensions/flyingstars/web/record-kinds.mjs','/extensions/flyingstars/web/routing.mjs':'editor/extensions/flyingstars/web/routing.mjs','/extensions/flyingstars/web/preview.mjs':'editor/extensions/flyingstars/web/preview.mjs','/extensions/flyingstars/web/motif-picker.mjs':'editor/extensions/flyingstars/web/motif-picker.mjs','/extensions/flyingstars/web/formatters.mjs':'editor/extensions/flyingstars/web/formatters.mjs','/src/content/fact-format.mjs':'src/content/fact-format.mjs'},
 };
 // SVG-Logos erst, wenn der Mediathek-Datensatz sie annimmt (logoMediaHooks)
 const mediaSchema=types.find(type=>type.prefix==='media')?.schema;
 const svgLogos=!!mediaSchema?.safeParse({title:'Logo',src:`/brand/logos/${'0'.repeat(64)}.svg`,defaultAlt:'',width:1,height:1,mime:'image/svg+xml'}).success;
 const supportsServerHook=hookName=>{
  try{createExtensionRegistry([{name:'probe/hook',contractVersion:'1.0',hooks:{[hookName]:()=>null}}]);return true;}
  catch{return false;}
 };
 site.extensions=createExtensionRegistry([{name:'flyingstars/design',contractVersion:'1.0',hooks:{
  templates,...mediaHooks,...logoMediaHooks(mediaHooks,{svg:svgLogos}),
  references:(records,target)=>target.id.startsWith('media/')?mediaHooks.references(records,target):target.id.startsWith('customer/')?customerReferences(records,target):target.id.startsWith('press/')?pressReferences(records,target):[],
  mediaLibrary:records=>withLogos(mediaHooks.mediaLibrary(records),records,logoFiles(root)),
  ...(supportsServerHook('iconCatalog')?{iconCatalog:()=>loadIconCatalog(root)}:{}),
  ...(supportsServerHook('tokenCatalog')?{tokenCatalog:(records,locale)=>tokenCatalog(records,locale)}:{}),
  resolveReference:(records,value,reference)=>records.find(r=>r.address?.collection===reference?.collection&&r.address.id===value),
  title:(source,data)=>sharedTitles[source.id]??(source.id==='site/project-facts'?'Projekt-Eckdaten':source.id==='site/business-facts'?'Geschäftsfakten':source.id==='site/show-extras'?'Extras und Sonderangebote':source.id==='site/price-model'?'Preismodell':source.id==='site/preview-policy'?'Vorschaupolicy · nicht freigegebene Preise':source.id==='site/show-duration'?'Showzeiten':source.id==='site/contact'?'Kontakt & Impressum':source.id==='site/navigation'?'Navigation':source.id==='site/ui'?'Cookie-Banner, Fußzeile & Website-Texte':source.id==='package/configuration'?'Show-Pakete (alt)':data.name||data.title||data.question||source.id),
  route:recordRoute,
  // Fallstudien: der nie ausgegebene Markdown-Text unter showcase ist kein Inhalt (unusedCaseBody, browser-site.mjs)
  omitField:(source,data,field)=>['translationSourceHash','translationContractVersion','translationEvidence','legacyPath','todo'].includes(field[0])||field.at(-1)==='_key'||unusedCaseBody(source?.id,data,field)||hiddenMediaSide(data,field),
  // A shared value must match the new DE source in this transaction, not its previous EN/NL value.
  // localeTransactions checks the full projection. The browser hides shared controls via sharedPaths.
  ...localeTransactions(root,sourceFor),
  // Public builds on the host (deploy hook) keep the consent-gated tag IDs, which the package does not forward.
  // Öffentliche Builds nutzen auf dem Host den gemeinsamen Bild-Cache (FLYINGSTARS_IMAGE_CACHE_DIR, tick.sh/editor-ensure.sh).
  buildEnvironment:({editor,origin,imageCache})=>({SITE_URL:origin,...editor?{AFE_MODE:'editor'}:Object.fromEntries(['PUBLIC_GA_ID','PUBLIC_GOOGLE_ADS_ID','PUBLIC_GOOGLE_ADS_LABEL','PUBLIC_GTM_ID'].filter(name=>process.env[name]).map(name=>[name,process.env[name]])),...imageCache?{FLYINGSTARS_IMAGE_CACHE_DIR:(!editor&&process.env.FLYINGSTARS_IMAGE_CACHE_DIR)||imageCache}:{}}),
  recordGroup:id=>id.split('/')[0],
  // Same answer as the browser registration (editor/design/browser-site.mjs): site data, shared records, one page.
  ...(supportsServerHook('recordScope')?{recordScope}:{}),
  // Suggestions target the shared review dialog; the browser does not register overlay storage.
  languages:()=>({source:'de',locales:{en:'English',nl:'Nederlands'}}),
  navigation:records=>records.filter(r=>recordRoute(r)).map(r=>({value:recordRoute(r),label:r.title})),
 }}]);
 return site;
}
export {createFlyingStarsAdapter as createSite};
