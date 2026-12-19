// AFE decision-002 B1/B3 guard for FlyingStars: every computed occurrence of a record value can be re-projected in the
// editor frame from the draft records, and the local projection equals what the site's own Astro-side function renders
// for the same data. Three parts:
//  1. Tokens: every catalog token (tokenCatalog over the real data), its owner value changed in a copy of the records,
//     resolveToken(...).previewValue === the site's own text function (businessText, projectText, contactText,
//     durationText, offerTextCore) on the same changed data, DE/EN/NL. Price tokens: offer-core reads the price model at
//     module level, so the reference loads offer-core/price-model again with the changed JSON (module hook below).
//  2. Formatters: every data-afe-format id × every fact reference in the real content, the owner value changed:
//     formatters[id](value, {records, locale, node}) === businessValue / projectValue (+ readableDate / formatNumber) on the
//     same data, and unchanged === factText (what FactList prints).
//  3. Scan: every fact reference in the real content sits in a renderer that stamps it (factStamp → data-afe-format), and no
//     renderer marks a fact owner except through factStamp. Derived from the content and SectionRenderer, not a hand list.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import {parse as parseYaml} from 'yaml';
import {resolveToken,tokenCatalog} from './design/browser-site.mjs';
import site from './design/browser-site.mjs';
const formatters=site[0].formatters;
import {FACT_FORMATS,FACT_FORMAT_IDS,isBusinessRef,isProjectRef,isFactRef} from '../src/content/fact-format.mjs';
import {businessText,businessValue} from '../src/content/business-facts.mjs';
import {projectText,projectValue,projectFactPath,readableDate} from '../src/content/project-facts.mjs';
import {contactText,projectContact} from '../src/content/contact.mjs';
import {durationText} from '../src/content/show-duration.mjs';
import {factText} from '../src/content/show-extras.mjs';
import {createTranslator} from '../src/i18n/ui.mjs';
import {formatNumber,localeFormat} from '../src/i18n/routing.mjs';

const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const LOCALES=['de','en','nl'];
const json=file=>JSON.parse(readFileSync(path.join(root,file),'utf8'));
const SITE={
 'site/business-facts':'src/content/business-facts.json','site/project-facts':'src/content/project-facts.json',
 'site/contact':'src/content/contact.json','site/price-model':'src/content/price-model.json',
 'site/show-duration':'src/content/show-duration.json','site/show-extras':'src/content/show-extras.json','site/ui':'src/i18n/ui.json',
};
const realRecords=()=>Object.entries(SITE).map(([id,file])=>({id,data:json(file)}));
const dataOf=(records,id)=>records.find(r=>r.id===id).data;

// A different, still valid value of the same kind: numbers +3, ISO dates one year earlier, texts with a suffix, per
// language objects per language, lists with one more entry.
function changed(value){
 if(typeof value==='number')return value+3;
 if(typeof value==='string')return /^\d{4}-\d{2}(-\d{2})?$/.test(value)?String(Number(value.slice(0,4))-1)+value.slice(4):value+' 7';
 if(Array.isArray(value))return [...value,'Zusatz'];
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,changed(v)]));
 return value;
}
const getAt=(data,p)=>p.reduce((v,k)=>v?.[k],data);
function setAt(data,p,value){
 const copy=structuredClone(data);
 if(!p.length)return value;
 const parent=p.slice(0,-1).reduce((v,k)=>v[k],copy);parent[p.at(-1)]=value;return copy;
}
const withOwner=(records,id,p,value)=>records.map(r=>r.id===id?{...r,data:setAt(r.data,p,value)}:r);

// Price reference: offer-core.mjs → price-model.mjs → price-model.json are module-level data. A resolve hook loads them
// again for a changed model (query ?pm=<base64url JSON> propagates to the site modules; the JSON comes as a data: URL).
registerHooks({resolve(specifier,context,next){
 const parent=context.parentURL||'';const at=parent.indexOf('?pm=');const q=at<0?'':parent.slice(at);
 if(q&&specifier==='./price-model.json')return {url:'data:application/json;base64,'+Buffer.from(q.slice(4),'base64url').toString('base64'),shortCircuit:true,importAttributes:context.importAttributes};
 const result=next(specifier,context);
 if(q&&result.url.startsWith('file:')&&/\/src\/(content|lib|i18n)\/[^?]+\.mjs$/.test(result.url))return {...result,url:result.url+q};
 return result;
}});
const priceModules=new Map();
async function offerCoreFor(model){
 const key=Buffer.from(JSON.stringify(model)).toString('base64url');
 if(!priceModules.has(key))priceModules.set(key,await import(pathToFileURL(path.join(root,'src/content/offer-core.mjs')).href+'?pm='+key));
 return priceModules.get(key).offerTextCore;
}

/** What the site itself renders for one token on the given records. */
async function siteText(token,records,locale){
 const raw=`{{${token}}}`,namespace=token.split('.')[0];
 if(namespace==='facts')return businessText(raw,locale,dataOf(records,'site/business-facts'));
 if(namespace==='project')return projectText(raw,locale,dataOf(records,'site/project-facts'));
 if(namespace==='contact')return contactText(raw,projectContact(dataOf(records,'site/contact')));
 if(namespace==='duration')return durationText(raw,dataOf(records,'site/show-duration'));
 const offerTextCore=await offerCoreFor(dataOf(records,'site/price-model'));
 return offerTextCore(raw,locale,dataOf(records,'site/show-extras'),{t:createTranslator(locale)});
}

test('Every catalog token re-projects its changed owner value exactly like the site renders it (DE/EN/NL)',async()=>{
 const records=realRecords();
 let checked=0;const namespaces=new Set();
 for(const locale of LOCALES){
  const catalog=tokenCatalog(records,locale);
  assert.ok(catalog.length>60,`catalog unexpectedly small (${catalog.length})`);
  for(const entry of catalog){
   assert.ok(entry.ownerId&&Array.isArray(entry.ownerPath),`${entry.token}: owner missing`);
   // Unchanged data: resolver and site agree.
   assert.equal(String(entry.previewValue),String(await siteText(entry.token,records,locale)),`${locale} ${entry.token} (unchanged)`);
   const owner=dataOf(records,entry.ownerId),before=getAt(owner,entry.ownerPath);
   assert.notEqual(before,undefined,`${entry.token}: owner path ${entry.ownerPath.join('.')} does not exist in ${entry.ownerId}`);
   const draft=withOwner(records,entry.ownerId,entry.ownerPath,changed(before));
   const local=resolveToken(entry.token,draft,locale)?.previewValue;
   const site=await siteText(entry.token,draft,locale);
   assert.equal(String(local),String(site),`${locale} ${entry.token}: owner ${entry.ownerId}#${entry.ownerPath.join('.')} changed`);
   // The owner path really drives the value (a token whose owner does not change it could never be re-projected).
   if(!['offer.film.included'].includes(entry.token))assert.notEqual(String(site),String(entry.previewValue),`${locale} ${entry.token}: changing its owner path does not change it`);
   namespaces.add(entry.token.split('.')[0]);checked++;
  }
 }
 assert.deepEqual([...namespaces].sort(),['contact','duration','facts','offer','price','project']);
 assert.ok(checked>200,`only ${checked} token checks`);
});

// --- real content -----------------------------------------------------------------------------------------------------
const files=dir=>readdirSync(path.join(root,dir),{recursive:true}).map(String).filter(f=>/\.(ya?ml|json|md)$/.test(f)).map(f=>path.join(dir,f));
function parse(file){
 const text=readFileSync(path.join(root,file),'utf8');
 if(file.endsWith('.json'))return JSON.parse(text);
 if(file.endsWith('.md')){const front=/^---\n([\s\S]*?)\n---/.exec(text)?.[1];return front?parseYaml(front):undefined;}
 return parseYaml(text);
}
/** Every fact reference in the content: {file, path, ref}. */
function contentRefs(){
 const out=[];
 const walk=(value,p,file)=>{
  if(isFactRef(value)){out.push({file,path:p,ref:value});return;}
  if(value&&typeof value==='object')for(const [k,v] of Object.entries(value))walk(v,[...p,Array.isArray(value)?Number(k):k],file);
 };
 for(const file of [...files('src/content/pages'),...files('src/content/projects'),...files('src/content/posts'),...files('src/content/shared-lists'),'src/content/safety-concept.json','src/content/occasions.json','src/content/show-packages.json'])walk(parse(file),[],file);
 return out;
}
const fakeNode=ref=>({getAttribute:name=>name==='data-afe-source'?JSON.stringify(ref):null});
/** The site's own rendering of a reference in a format, on the given fact data. */
function siteFormat(id,ref,locale,{businessFacts,projectFacts}){
 if(id===FACT_FORMATS.business)return String(businessValue(ref,locale,businessFacts));
 if(id===FACT_FORMATS.project)return String(projectValue(ref,locale,projectFacts));
 if(id===FACT_FORMATS.credit)return String(projectValue(readableDate(ref,projectFacts),locale,projectFacts));
 if(id===FACT_FORMATS.number)return formatNumber(projectValue(ref,locale,projectFacts),localeFormat(locale));
 throw Error(id);
}
const formatsFor=ref=>isBusinessRef(ref)?[FACT_FORMATS.business]
 :[FACT_FORMATS.project,FACT_FORMATS.credit,...(['drones','shows','totalDrones'].includes(ref.field)?[FACT_FORMATS.number]:[])];

test('Every data-afe-format id re-projects every content reference exactly like the site (DE/EN/NL)',()=>{
 const records=realRecords(),refs=contentRefs();
 assert.ok(refs.some(r=>isBusinessRef(r.ref))&&refs.some(r=>isProjectRef(r.ref)),'content scan found no references');
 assert.deepEqual(Object.keys(formatters).sort(),[...FACT_FORMAT_IDS].sort(),'one frame formatter per format id');
 const used=new Set();let checked=0;
 for(const {file,path:p,ref} of refs)for(const id of formatsFor(ref))for(const locale of LOCALES){
  const where=`${file}#${p.join('.')} ${id} ${locale}`;
  const ownerId=isBusinessRef(ref)?'site/business-facts':'site/project-facts';
  const ownerPath=isBusinessRef(ref)?[ref.fact,'value']:projectFactPath(ref);
  const facts=r=>({businessFacts:dataOf(r,'site/business-facts'),projectFacts:dataOf(r,'site/project-facts')});
  // Unchanged: formatter = site function = what the renderer prints through factText.
  const shown=siteFormat(id,ref,locale,facts(records));
  assert.equal(formatters[id](getAt(dataOf(records,ownerId),ownerPath),{records,locale,node:fakeNode(ref)}),shown,where);
  // What FactList prints (factText). A raw project date without display is a Date there; the case study always passes it
  // through readableDate (format credit), so factText is compared for business references and credits.
  if(id===FACT_FORMATS.business)assert.equal(String(factText(ref,locale)),shown,where+' vs factText');
  if(id===FACT_FORMATS.credit)assert.equal(String(factText(readableDate(ref),locale)),shown,where+' vs factText(readableDate)');
  // Changed owner value: the frame receives the new value and the draft records.
  const value=changed(getAt(dataOf(records,ownerId),ownerPath));
  const draft=withOwner(records,ownerId,ownerPath,value);
  const expected=siteFormat(id,ref,locale,facts(draft));
  assert.equal(formatters[id](value,{records:draft,locale,node:fakeNode(ref)}),expected,where+' changed');
  // Records alone (value not passed) and value alone (records still old) give the same answer.
  assert.equal(formatters[id](undefined,{records:draft,locale,node:fakeNode(ref)}),expected,where+' records only');
  assert.equal(formatters[id](value,{records,locale,node:fakeNode(ref)}),expected,where+' value only');
  used.add(id);checked++;
 }
 assert.deepEqual([...used].sort(),[...FACT_FORMAT_IDS].sort(),'every format id is exercised');
 assert.ok(checked>100,`only ${checked} formatter checks`);
});

test('A stamped own value (case study credit text, key figure) re-projects from the draft value; tokens stay deferred',()=>{
 const node={getAttribute:()=>null};
 for(const locale of LOCALES){
  assert.equal(formatters[FACT_FORMATS.number](1234,{locale,node}),formatNumber(1234,localeFormat(locale)));
  assert.equal(formatters[FACT_FORMATS.credit]('Stadt Essen',{locale,node}),String(factText(readableDate('Stadt Essen'),locale)));
  assert.equal(formatters[FACT_FORMATS.credit]('{{facts.nope}} Shows',{locale,node}),null,'an unresolvable token waits for the server render');
  assert.equal(formatters[FACT_FORMATS.business](5,{locale,node}),null,'a business format without reference is deferred, never guessed');
 }
});

test('Case study credit texts with tokens re-project like CaseStudy.astro renders them (DE/EN/NL)',()=>{
 const records=realRecords(),node={getAttribute:()=>null};let checked=0;
 for(const file of files('src/content/projects')){
  const credits=parse(file)?.showcase?.credits??[];
  for(const {value} of credits){
   if(typeof value!=='string'||!value.includes('{{'))continue;
   for(const locale of LOCALES){
    assert.equal(formatters[FACT_FORMATS.credit](value,{records,locale,node}),String(factText(readableDate(value),locale)),`${file} ${value} ${locale}`);
    // Changed project facts: every referenced project's date one year earlier.
    let facts=dataOf(records,'site/project-facts');
    for(const [,slug] of value.matchAll(/\{\{project\.([a-z0-9-]+)\./g))facts=setAt(facts,[slug,'date'],changed(facts[slug].date));
    const draft=records.map(r=>r.id==='site/project-facts'?{...r,data:facts}:r);
    if(/^(?:[^{]|\{\{project\.)*$/.test(value))assert.equal(formatters[FACT_FORMATS.credit](value,{records:draft,locale,node}),projectText(readableDate(value,facts),locale,facts),`${file} ${value} ${locale} changed`);
    checked++;
   }
  }
 }
 assert.ok(checked>=9,`only ${checked} credit token checks`);
});

// --- scan -------------------------------------------------------------------------------------------------------------
const SRC=path.join(root,'src');
const read=file=>readFileSync(file,'utf8');
/** Components a renderer imports and renders itself (`<Name`), one level deep. */
function directChildren(file){
 const source=read(file),out=[];
 for(const m of source.matchAll(/import\s+(\w+)\s+from\s+'(\.[^']+\.astro)'/g))if(new RegExp('<'+m[1]+'[\\s/>]').test(source))out.push(path.resolve(path.dirname(file),m[2]));
 return out;
}
/** Section type → component file, read from SectionRenderer.astro (imports + map). */
function sectionComponents(){
 const file=path.join(SRC,'components/SectionRenderer.astro'),source=read(file);
 const imports={};
 for(const m of source.matchAll(/import\s+(\w+)\s+from\s+'(\.[^']+)'/g))imports[m[1]]=path.resolve(path.dirname(file),m[2]);
 const landing=path.join(SRC,'components/landing/index.ts');
 for(const m of read(landing).matchAll(/default as (\w+) \} from '(\.[^']+)'/g))imports[m[1]]=path.resolve(path.dirname(landing),m[2]);
 const map=/const map = \{([^}]+)\}/.exec(source)[1];
 return Object.fromEntries([...map.matchAll(/(\w+):\s*(\w+)/g)].map(([,type,name])=>[type,imports[name]]));
}
const stamps=file=>/factStamp\(/.test(read(file));

test('Every fact reference in the content is printed by a renderer that stamps data-afe-format (scan)',()=>{
 const components=sectionComponents();
 assert.ok(Object.keys(components).length>30,'SectionRenderer map not parsed');
 const caseStudy=path.join(SRC,'components/projects/CaseStudy.astro');
 const missing=[],deferred=new Set(),covered=new Set();
 for(const {file,path:p,ref} of contentRefs()){
  const where=`${file}#${p.join('.')}`;
  let renderer,key;
  if(p[0]==='sections'){const section=getAt(parse(file),p.slice(0,2));renderer=components[section?.type];key=p[2];}
  else if(file.includes('/projects/')&&p[0]==='showcase'){renderer=caseStudy;key=p[1];}
  else{
   // Project facts outside the showcase (client, date, location, drones) are resolved by projectView before any renderer
   // sees them (cards, teasers, meta): there is no field marker on these occurrences, so nothing to re-project locally.
   if(file.includes('/projects/')&&['client','date','location','drones'].includes(p[0])){deferred.add(`project.${p[0]}`);continue;}
   missing.push(`${where}: no renderer known for this reference`);continue;
  }
  if(!renderer){missing.push(`${where}: section type without component`);continue;}
  // The renderer stamps this very key (factStamp(…key…)), or renders the key through a direct child component that stamps
  // (FactList, ProcessList). A stamp elsewhere in the same file does not count.
  const own=read(renderer),child=directChildren(renderer).find(stamps);
  if(!new RegExp('factStamp\\([^)]*\\b'+key+'\\b').test(own)&&!(child&&own.includes(key)))missing.push(`${where}: ${path.relative(root,renderer)} prints ${key} without factStamp`);
  else covered.add(path.relative(root,renderer));
 }
 assert.deepEqual(missing,[]);
 assert.ok(covered.size>=5,`only ${[...covered]} covered`);
 assert.deepEqual([...deferred].sort(),['project.client','project.date','project.drones','project.location']);
});

// Known panel-marked computed occurrences without a local formatter: the frame leaves them to the server render
// (decision-002 B2 "deferred", never guessed). Each entry says why; a new direct fact marker fails the scan.
const DIRECT_FACT_MARKS={
 'src/components/projects/ProjectCard.astro':'badge "2024 · 200 Drohnen" = year + drones + UI translation (projectcard.valueDrones); not a fact format',
};
test('No renderer marks a fact owner except through factStamp, and every stamp names a registered format',()=>{
 const renderers=readdirSync(SRC,{recursive:true}).map(String).filter(f=>/\.(astro|ts|mjs)$/.test(f)&&!/\.test\./.test(f)).map(f=>path.join(SRC,f));
 const offenders=[];
 for(const file of renderers){
  const source=read(file),rel=path.relative(root,file);
  if(rel==='src/components/editor-marks.ts'||!rel.endsWith('.astro'))continue;
  if(/collection:\s*['"](businessFacts|projectFacts)['"]/.test(source)&&!DIRECT_FACT_MARKS[rel])offenders.push(rel+': marks a fact owner directly');
  for(const m of source.matchAll(/data-afe-format=\{([^}]+)\}/g))if(!/stamp/i.test(m[1]))offenders.push(rel+': data-afe-format not from factStamp: '+m[1]);
  for(const m of source.matchAll(/format:\s*FACT_FORMATS\.(\w+)/g))if(!Object.hasOwn(FACT_FORMATS,m[1]))offenders.push(rel+': unknown format '+m[1]);
  if(/data-afe-format=/.test(source)&&!/data-afe-source=/.test(source))offenders.push(rel+': format without source marker');
 }
 assert.deepEqual(offenders,[]);
 // The frame extension definition registers exactly these formatters.
 const siteSource=read(path.join(root,'editor/design/browser-site.mjs'));
 assert.match(siteSource,/import \{createFormatters\} from '..\/extensions\/flyingstars\/web\/formatters\.mjs'/);
 assert.match(siteSource,/formatters:createFormatters\(\{resolveToken\}\)\}\];/);
 // Browser-served: the editor shell may only load listed files.
 const adapter=read(path.join(root,'editor/flyingstars-adapter.mjs'));
 for(const served of ['/extensions/flyingstars/web/formatters.mjs','/src/content/fact-format.mjs'])assert.ok(adapter.includes(`'${served}':`),served+' is not in browserFiles');
});
