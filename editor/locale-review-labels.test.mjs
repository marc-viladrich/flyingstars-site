// The EN/NL review dialog names fields like the editor panels do, never by raw JSON path (sections.2.items.0.headline).
import './test/register-browser-site.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {z} from 'zod';
import {schemaDescription} from 'astro-frontend-editor/runtime/extensions';
import {NativeDraft} from 'astro-frontend-editor/web/native-draft.mjs';
import {createContentSources,sourceParsers} from '../src/i18n/content-sources.mjs';
import {fieldPolicy} from '../src/i18n/field-policy.mjs';
import {imageMetadata} from '../src/schemas/media.mjs';
import {project,adoptionEvidence} from '../src/i18n/contract.mjs';
import {stamp} from '../src/i18n/transaction.mjs';
import {fieldTrail,draftReviewRows,reviewLocales} from './design/locale-review.mjs';
import browserSite,{resolveItemLabel,recordShortLabel} from './design/browser-site.mjs';
import {sharedListSchema,logoPlacement} from '../src/schemas/shared-list.mjs';
import {createBrowserExtensionRegistry} from 'astro-frontend-editor/web/extensions.mjs';

test('Review labels follow the schema labels of the real start page',async()=>{
 const sources=await createContentSources(process.cwd()),source=sources.sourceFor('page/index');
 const data=sourceParsers.yaml(readFileSync(source.file,'utf8')),description=schemaDescription(source.schema);
 const index=data.sections.findIndex(s=>Array.isArray(s.items)&&s.items.some(i=>typeof i?.headline==='string'||typeof i?.title==='string'));
 assert.ok(index>=0);
 const item=data.sections[index].items.find(i=>typeof i?.headline==='string'||typeof i?.title==='string'),key=typeof item.headline==='string'?'headline':'title';
 const label=fieldTrail(description,data,['sections',index,'items',data.sections[index].items.indexOf(item),key]);
 assert.match(label,new RegExp(`^Abschnitt ${index+1}\\b`));
 assert.match(label,/› [^›]+ Nr\. \d+/);
 assert.doesNotMatch(label,/\bsections\b|\.\d+\./);
 assert.equal(fieldTrail(description,data,['title']).includes('title'),false,fieldTrail(description,data,['title']));
});

const t=s=>fieldPolicy(s,'translatable'),s=s=>fieldPolicy(s,'shared');
const testPageSchema=z.object({
 title:t(z.string().describe('Titel')),
 image:z.object({src:s(z.string()),alt:t(z.string().describe('Alternativtext'))}).meta(imageMetadata),
 pressItems:z.array(z.object({_key:s(z.string()),name:s(z.string().describe('Name'))})).describe('Presse'),
});
function freshPageDraft(){
 const schema=schemaDescription(testPageSchema);
 const de={title:'Start',image:{src:'/a.jpg',alt:'Altes Bild'},pressItems:[{_key:'k_heise001',name:'heise online'},{_key:'k_ndr00002',name:'NDR'}]};
 const enBase={...de,title:'Home',image:{src:'/a.jpg',alt:'Old image'}};
 const nlBase={...de,title:'Start',image:{src:'/a.jpg',alt:'Oude afbeelding'}};
 const enRes=project(schema,de,enBase,'en',{}),nlRes=project(schema,de,nlBase,'nl',{});
 const en={...stamp(enRes),translationEvidence:adoptionEvidence(enRes)};
 const nl={...stamp(nlRes),translationEvidence:adoptionEvidence(nlRes)};
 const draft=new NativeDraft();
 draft.reset([
  {id:'page/index',type:'page',title:'Startseite',route:'/',schema,data:de},
  {id:'page/en/index',type:'page',title:'Home',route:'/en/',schema,data:en},
  {id:'page/nl/index',type:'page',title:'Start',route:'/nl/',schema,data:nl},
 ]);
 return draft;
}

test('reviewLocales: pure reorder shows 1 DE row, leaves draft unmutated on cancel, and applies EN/NL only on confirm',async()=>{
 const draft=freshPageDraft();
 draft.set('page/index',['pressItems'],[{_key:'k_ndr00002',name:'NDR'},{_key:'k_heise001',name:'heise online'}]);
 assert.deepEqual([...draft.local.keys()],['page/index']);

 let captured=null;
 const cancelled=await reviewLocales({
  draft,
  openChangeReviewDialog:async(opts)=>{
   captured=opts;
   // Draft MUST NOT contain EN/NL mutations while dialog is open!
   assert.deepEqual([...draft.local.keys()],['page/index']);
   return {cancel:true};
  },
 });
 assert.deepEqual(cancelled,{cancel:true});
 assert.equal(captured.rows.length,1);
 assert.match(captured.rows[0].trail,/NDR/);
 assert.equal(captured.rows[0].before,'Position 2');
 assert.equal(captured.rows[0].after,'Position 1');
 assert.deepEqual(captured.rows[0].translations,[]);
 // Cancel leaves zero EN/NL records dirty!
 assert.deepEqual([...draft.local.keys()],['page/index']);

 const confirmed=await reviewLocales({
  draft,
  openChangeReviewDialog:async()=>({cancel:false}),
 });
 assert.equal(confirmed?.cancel,undefined);
 assert.deepEqual([...draft.local.keys()].sort(),['page/en/index','page/index','page/nl/index']);
 assert.equal(draft.get('page/en/index').data.pressItems[0].name,'NDR');
 assert.equal(draft.get('page/nl/index').data.pressItems[0].name,'NDR');
});

test('reviewLocales: unchanged DE card (image src changed, DE alt unchanged) never sends translations for MT overwrite',async()=>{
 const draft=freshPageDraft();
 draft.set('page/index',['image','src'],'/b.jpg');
 let captured=null;
 const res=await reviewLocales({
  draft,
  openChangeReviewDialog:async(opts)=>{captured=opts;return {cancel:false,rows:opts.rows};},
 });
 assert.equal(res?.cancel,undefined);
 assert.equal(captured.rows.length,1);
 assert.equal(captured.rows[0].before,'/a.jpg');
 assert.equal(captured.rows[0].after,'/b.jpg');
 assert.deepEqual(captured.rows[0].translations,[]);
 // Existing human EN/NL alt texts stay intact and receive translationReview approval.
 assert.equal(draft.get('page/en/index').data.image.alt,'Old image');
 assert.equal(draft.get('page/nl/index').data.image.alt,'Oude afbeelding');
 assert.deepEqual(draft.get('page/en/index').data.translationReview.map(r=>r.address),['/image/alt']);
});

test('reviewLocales: autoAccept applies valid proposals without dialog and falls back cleanly on MT failure',async()=>{
 // 1. Pure reorder with autoAccept: applies without opening dialog.
 const d1=freshPageDraft();
 d1.set('page/index',['pressItems'],[{_key:'k_ndr00002',name:'NDR'},{_key:'k_heise001',name:'heise online'}]);
 let dialogOpened=false;
 await reviewLocales({draft:d1,autoAccept:true,openChangeReviewDialog:async()=>{dialogOpened=true;return {cancel:false};}});
 assert.equal(dialogOpened,false);
 assert.deepEqual([...d1.local.keys()].sort(),['page/en/index','page/index','page/nl/index']);

 // 2. Text change with autoAccept + working MT: applies translated EN/NL without opening dialog.
 const d2=freshPageDraft();
 d2.set('page/index',['title'],'Neuer Titel');
 const mockApi=async(url,body)=>url==='/editor/api/translation'?{available:true}:{results:body.items.map(it=>({id:it.id,locale:it.locale,text:it.locale==='en'?'New Title':'Nieuwe Titel'}))};
 await reviewLocales({draft:d2,api:mockApi,autoAccept:true,openChangeReviewDialog:async()=>{dialogOpened=true;return {cancel:false};}});
 assert.equal(dialogOpened,false);
 assert.equal(d2.get('page/en/index').data.title,'New Title');
 assert.equal(d2.get('page/nl/index').data.title,'Nieuwe Titel');

 // 3. Text change with autoAccept + failed MT: falls back to dialog and leaves draft untouched on cancel.
 const d3=freshPageDraft();
 d3.set('page/index',['title'],'Noch ein Titel');
 const failingApi=async()=>({available:false});
 const cancelled=await reviewLocales({draft:d3,api:failingApi,autoAccept:true,openChangeReviewDialog:async()=>{dialogOpened=true;return {cancel:true};}});
 assert.equal(dialogOpened,true);
 assert.deepEqual(cancelled,{cancel:true});
 assert.deepEqual([...d3.local.keys()],['page/index']);
});

test('resolveItemLabel & listItemSummary resolve customer/press display names for shared-list/* and logoBar with clean fallback',()=>{
 const pressLogos={id:'shared-list/press-logos',type:'shared-list',title:'Presse-Logos (Standard)',data:{title:'Presse-Logos (Standard)',itemCollection:'press',items:['zdf','heise','ndr']}};
 const customerLogos={id:'shared-list/customer-logos',type:'shared-list',title:'Kunden-Logos (Standard)',data:{title:'Kunden-Logos (Standard)',itemCollection:'customers',items:['eon','siemens']}};
 const page={id:'page/index',type:'page',title:'Startseite',data:{sections:[{type:'showreelHero'},{type:'logoBar',customerList:{list:'customer-logos',override:['eon']},pressList:{list:'press-logos',override:['heise','ndr']},customers:['eon']}]}};
 const records=[
  pressLogos,customerLogos,page,
  {id:'press/heise',type:'press',data:{name:'heise online',cleared:true,logo:'/brand/logos/presse-heise.svg'}},
  {id:'press/ndr',type:'press',data:{name:'NDR',cleared:true,logo:'/brand/logos/presse-ndr.svg'}},
  {id:'customer/eon',type:'customer',data:{name:'E.ON',logo:{src:'/brand/logos/kunde-eon-weiss.svg'}}},
 ];
 assert.equal(resolveItemLabel('shared-list/press-logos',['items'],'heise',records),'heise online');
 assert.equal(resolveItemLabel('shared-list/press-logos',['items',2],'ndr',records),'NDR');
 assert.equal(resolveItemLabel('shared-list/customer-logos',['items',0],'eon',records),'E.ON');
 assert.equal(resolveItemLabel('page/index',['sections',1,'pressList','override'],'heise',records),'heise online');
 assert.equal(resolveItemLabel('page/index',['sections',1,'pressList','override',1],'ndr',records),'NDR');
 assert.equal(resolveItemLabel('page/index',['sections',1,'customerList','override',0],'eon',records),'E.ON');
 assert.equal(resolveItemLabel('page/index',['sections',1,'customers',0],'eon',records),'E.ON');
 // Clean fallback when target record is missing or path is not a reference list.
 assert.equal(resolveItemLabel('shared-list/press-logos',['items'],'missing-id',records),'missing-id');
 assert.equal(resolveItemLabel('page/index',['sections',0,'items',0],'heise',records),'heise');

 // Valid browser extension hook registration (no unknown hook names) & listItemSummary works for both list and item paths.
 const registry=createBrowserExtensionRegistry(browserSite);
 const helpers={record:id=>records.find(r=>r.id===id)||null,records};
 assert.deepEqual(registry.first('listItemSummary',pressLogos,['items',1],'heise',1,helpers),{title:'heise online',display:'logo',thumb:'/brand/logos/presse-heise.svg'});
 assert.deepEqual(registry.first('listItemSummary',pressLogos,['items'],'ndr',2,helpers),{title:'NDR',display:'logo',thumb:'/brand/logos/presse-ndr.svg'});
 assert.deepEqual(registry.first('listItemSummary',page,['sections',1,'customerList','override'],'eon',0,helpers),{title:'E.ON',display:'logo',thumb:'/brand/logos/kunde-eon-weiss.svg'});
});

test('US-42: swapping heise and ndr in shared-list/press-logos emits 1 readable row with whole-list target',async()=>{
 const listSchema=schemaDescription(sharedListSchema);
 const draft=new NativeDraft();
 draft.reset([
  {id:'shared-list/press-logos',type:'shared-list',title:'Presse-Logos (Standard)',schema:listSchema,data:{title:'Presse-Logos (Standard)',itemCollection:'press',items:['zdf','wdr','ntv','waz','heise','ndr','tagesspiegel']}},
  {id:'press/heise',type:'press',title:'heise online',data:{name:'heise online',logo:'/brand/logos/presse-heise.svg'}},
  {id:'press/ndr',type:'press',title:'NDR',data:{name:'NDR',logo:'/brand/logos/presse-ndr.svg'}},
  {id:'press/zdf',type:'press',title:'ZDF',data:{name:'ZDF',logo:'/brand/logos/presse-zdf.svg'}},
 ]);
 draft.set('shared-list/press-logos',['items'],['zdf','wdr','ntv','waz','ndr','heise','tagesspiegel']);

 // 1. Direct draftReviewRows check
 const directRows=draftReviewRows(draft,draft.records(),recordShortLabel,{resolveItemLabel});
 assert.equal(directRows.length,1);
 assert.match(directRows[0].summaryText,/heise online/);
 assert.match(directRows[0].summaryText,/NDR/);
 assert.equal(directRows[0].summaryText,'heise online und NDR getauscht');
 assert.equal(directRows[0].after,'heise online und NDR getauscht');
 assert.equal(directRows[0].before,'');
 assert.deepEqual(directRows[0].target,{recordId:'shared-list/press-logos',path:['items']});
 assert.deepEqual(directRows[0].relatedTargets,[]);

 // 2. Full reviewLocales check (never emits 2 raw heise/ndr rows, leaves draft unmutated)
 let captured=null;
 const cancelled=await reviewLocales({
  draft,
  openChangeReviewDialog:async(opts)=>{
   captured=opts;
   return {cancel:true};
  },
 });
 assert.deepEqual(cancelled,{cancel:true});
 assert.equal(captured.rows.length,1);
 assert.equal(captured.rows[0].summaryText,'heise online und NDR getauscht');
 assert.deepEqual(captured.rows[0].target,{recordId:'shared-list/press-logos',path:['items']});
 assert.deepEqual(captured.rows[0].relatedTargets,[]);
 assert.equal(captured.rows[0].group,'Gemeinsame Listen');
 assert.match(captured.rows[0].trail,/Presse-Logos \(Standard\) › Einträge/);

 // 3. Multi-item reorder (>2 positions changed) still emits 1 whole-list row ('Reihenfolge geändert')
 draft.set('shared-list/press-logos',['items'],['tagesspiegel','ndr','heise','waz','ntv','wdr','zdf']);
 const multiRows=draftReviewRows(draft,draft.records(),recordShortLabel,{resolveItemLabel});
 assert.equal(multiRows.length,1);
 assert.equal(multiRows[0].summaryText,'Reihenfolge geändert');
 assert.deepEqual(multiRows[0].target,{recordId:'shared-list/press-logos',path:['items']});
});

test('US-42: logoBar pressList.override swap emits 1 readable row with typed whole-list target and derived EN/NL relatedTargets',async()=>{
 const logoPageSchema=z.object({
  title:t(z.string().describe('Titel')),
  sections:z.array(z.object({
   _key:s(z.string()),
   type:s(z.literal('logoBar')),
   pressList:logoPlacement('press-logos','press','Presse-Logos'),
  })),
 });
 const schema=schemaDescription(logoPageSchema);
 const de={title:'Start',sections:[{_key:'k_logo0001',type:'logoBar',pressList:{list:'press-logos',override:['zdf','heise','ndr']}}]};
 const enBase={...de,title:'Home'};
 const nlBase={...de,title:'Start'};
 const enRes=project(schema,de,enBase,'en',{}),nlRes=project(schema,de,nlBase,'nl',{});
 const draft=new NativeDraft();
 draft.reset([
  {id:'page/index',type:'page',title:'Startseite',route:'/',schema,data:de},
  {id:'page/en/index',type:'page',title:'Home',route:'/en/',schema,data:{...stamp(enRes),translationEvidence:adoptionEvidence(enRes)}},
  {id:'page/nl/index',type:'page',title:'Start',route:'/nl/',schema,data:{...stamp(nlRes),translationEvidence:adoptionEvidence(nlRes)}},
  {id:'press/zdf',type:'press',title:'ZDF',data:{name:'ZDF',logo:'/brand/logos/presse-zdf.svg'}},
  {id:'press/heise',type:'press',title:'heise online',data:{name:'heise online',logo:'/brand/logos/presse-heise.svg'}},
  {id:'press/ndr',type:'press',title:'NDR',data:{name:'NDR',logo:'/brand/logos/presse-ndr.svg'}},
 ]);
 draft.set('page/index',['sections',0,'pressList','override'],['zdf','ndr','heise']);

 let captured=null;
 await reviewLocales({
  draft,
  openChangeReviewDialog:async(opts)=>{captured=opts;return {cancel:true};},
 });
 assert.equal(captured.rows.length,1);
 assert.equal(captured.rows[0].summaryText,'heise online und NDR getauscht');
 assert.deepEqual(captured.rows[0].target,{recordId:'page/index',path:['sections',0,'pressList','override']});
 assert.equal(typeof captured.rows[0].target.path[1],'number');
 assert.deepEqual(captured.rows[0].relatedTargets,[
  {recordId:'page/en/index',path:['sections',0,'pressList','override'],locale:'en',derived:true},
  {recordId:'page/nl/index',path:['sections',0,'pressList','override'],locale:'nl',derived:true},
 ]);
});

test('US-40 & US-41: manual translation rows carry explicit target + relatedTargets and re-plan freshly after in-dialog reset',async()=>{
 const richSchema=z.object({
  title:t(z.string().describe('Titel')),
  sections:z.array(z.object({
   _key:s(z.string()),
   headline:t(z.string().describe('Überschrift')),
  })),
 });
 const schema=schemaDescription(richSchema);
 const de={title:'Start',sections:[{_key:'k_sec00001',headline:'Erste Überschrift'}]};
 const enBase={title:'Home',sections:[{_key:'k_sec00001',headline:'First headline'}]};
 const nlBase={title:'Start',sections:[{_key:'k_sec00001',headline:'Eerste kop'}]};
 const enRes=project(schema,de,enBase,'en',{}),nlRes=project(schema,de,nlBase,'nl',{});
 const draft=new NativeDraft();
 draft.reset([
  {id:'page/index',type:'page',title:'Startseite',route:'/',schema,data:de},
  {id:'page/en/index',type:'page',title:'Home',route:'/en/',schema,data:{...stamp(enRes),translationEvidence:adoptionEvidence(enRes)}},
  {id:'page/nl/index',type:'page',title:'Start',route:'/nl/',schema,data:{...stamp(nlRes),translationEvidence:adoptionEvidence(nlRes)}},
 ]);
 draft.set('page/index',['title'],'Neuer Titel');
 draft.set('page/index',['sections',0,'headline'],'Geänderte Überschrift');

 let captured=null;
 const res=await reviewLocales({
  draft,
  openChangeReviewDialog:async(opts)=>{
   captured=opts;
   // Draft MUST NOT be mutated with EN/NL proposals before confirm!
   assert.deepEqual([...draft.local.keys()],['page/index']);
   // Simulate user resetting the section headline inside the dialog and confirming only title!
   draft.set('page/index',['sections',0,'headline'],'Erste Überschrift');
   const titleRow=opts.rows.find(r=>r.target.path[0]==='title');
   for(const tr of titleRow.translations)tr.text=tr.locale==='en'?'New Title':'Nieuwe Titel';
   return {cancel:false,rows:[titleRow]};
  },
 });
 assert.equal(res?.cancel,undefined);
 assert.equal(captured.rows.length,2);

 const titleRow=captured.rows.find(r=>r.target.path[0]==='title');
 const headlineRow=captured.rows.find(r=>r.target.path[0]==='sections');
 // Separate visual display id vs explicit typed target & derived relatedTargets
 assert.notEqual(titleRow.id,titleRow.target.recordId);
 assert.deepEqual(titleRow.target,{recordId:'page/index',path:['title']});
 assert.deepEqual(titleRow.relatedTargets,[
  {recordId:'page/en/index',path:['title'],locale:'en',address:'/title',derived:true},
  {recordId:'page/nl/index',path:['title'],locale:'nl',address:'/title',derived:true},
 ]);
 assert.deepEqual(headlineRow.target,{recordId:'page/index',path:['sections',0,'headline']});
 assert.equal(typeof headlineRow.target.path[1],'number');
 assert.deepEqual(headlineRow.relatedTargets,[
  {recordId:'page/en/index',path:['sections',0,'headline'],locale:'en',address:'/sections/@k_sec00001/headline',derived:true},
  {recordId:'page/nl/index',path:['sections',0,'headline'],locale:'nl',address:'/sections/@k_sec00001/headline',derived:true},
 ]);

 // After confirm: ONLY title was projected & approved; the reset headline NEVER got stale-projected!
 assert.equal(draft.get('page/en/index').data.title,'New Title');
 assert.equal(draft.get('page/nl/index').data.title,'Nieuwe Titel');
 assert.equal(draft.get('page/en/index').data.sections[0].headline,'First headline');
 assert.equal(draft.get('page/nl/index').data.sections[0].headline,'Eerste kop');
 assert.deepEqual(draft.get('page/en/index').data.translationReview.map(r=>r.address),['/title']);
 assert.deepEqual(draft.get('page/nl/index').data.translationReview.map(r=>r.address),['/title']);

 // Resetting ALL rows inside the dialog cancels cleanly without applying stale EN/NL projections!
 const dAllReset=freshPageDraft();
 dAllReset.set('page/index',['title'],'Wird zurückgesetzt');
 const allResetRes=await reviewLocales({
  draft:dAllReset,
  openChangeReviewDialog:async()=>{
   dAllReset.set('page/index',['title'],'Start');
   return {cancel:false,rows:[]};
  },
 });
 assert.deepEqual(allResetRes,{cancel:true});
 assert.deepEqual([...dAllReset.local.keys()],[]);
});

test('US-41: independent EN-only edits stay distinct and protected from DE resets',async()=>{
 // 1. Pure EN-only edit: distinct row targeting page/en/index directly, empty relatedTargets, DE & NL untouched.
 const d1=freshPageDraft();
 d1.set('page/en/index',['title'],'English Home');
 let cap1=null;
 const res1=await reviewLocales({
  draft:d1,
  openChangeReviewDialog:async(opts)=>{
   cap1=opts;
   assert.deepEqual([...d1.local.keys()],['page/en/index']);
   return {cancel:false,rows:opts.rows};
  },
 });
 assert.equal(res1?.cancel,undefined);
 assert.equal(cap1.rows.length,1);
 assert.deepEqual(cap1.rows[0].target,{recordId:'page/en/index',path:['title']});
 assert.deepEqual(cap1.rows[0].relatedTargets,[]);
 assert.equal(cap1.rows[0].independentLocaleEdit,true);
 assert.equal(cap1.rows[0].locale,'en');
 assert.equal(cap1.rows[0].before,'Home');
 assert.equal(cap1.rows[0].after,'English Home');
 assert.deepEqual(cap1.rows[0].translations,[]);
 assert.deepEqual([...d1.local.keys()],['page/en/index']);
 assert.equal(d1.get('page/en/index').data.title,'English Home');

 // 2. Mixed edits on DIFFERENT fields: DE edits title, EN independently edits image.alt.
 const d2=freshPageDraft();
 d2.set('page/index',['title'],'Start Neu');
 d2.set('page/en/index',['image','alt'],'Custom English Alt');
 let cap2=null;
 await reviewLocales({
  draft:d2,
  openChangeReviewDialog:async(opts)=>{
   cap2=opts;
   // Simulate selectively resetting DE title (reverting target + its derived relatedTargets) and confirming EN alt.
   d2.set('page/index',['title'],'Start');
   const enRow=opts.rows.find(r=>r.target.recordId==='page/en/index');
   return {cancel:false,rows:[enRow]};
  },
 });
 assert.equal(cap2.rows.length,2);
 const deRow2=cap2.rows.find(r=>r.target.recordId==='page/index');
 const enRow2=cap2.rows.find(r=>r.target.recordId==='page/en/index');
 assert.deepEqual(deRow2.target,{recordId:'page/index',path:['title']});
 assert.deepEqual(deRow2.relatedTargets,[
  {recordId:'page/en/index',path:['title'],locale:'en',address:'/title',derived:true},
  {recordId:'page/nl/index',path:['title'],locale:'nl',address:'/title',derived:true},
 ]);
 assert.deepEqual(enRow2.target,{recordId:'page/en/index',path:['image','alt']});
 assert.deepEqual(enRow2.relatedTargets,[]);
 assert.equal(enRow2.independentLocaleEdit,true);
 // After DE title reset + confirm: EN independent alt stays intact, NL is untouched!
 assert.deepEqual([...d2.local.keys()],['page/en/index']);
 assert.equal(d2.get('page/en/index').data.image.alt,'Custom English Alt');
 assert.equal(d2.get('page/en/index').data.title,'Home');

 // 3. Same-field collision: DE edits title AND EN independently edits title -> EN is excluded from relatedTargets & protected!
 const d3=freshPageDraft();
 d3.set('page/index',['title'],'Start Neu');
 d3.set('page/en/index',['title'],'My Manual English Title');
 let cap3=null;
 await reviewLocales({
  draft:d3,
  openChangeReviewDialog:async(opts)=>{cap3=opts;return {cancel:true};},
 });
 assert.equal(cap3.rows.length,1);
 assert.deepEqual(cap3.rows[0].target,{recordId:'page/index',path:['title']});
 // Only derived NL is in relatedTargets; manual EN is in protectedTargets and preserved in translations!
 assert.deepEqual(cap3.rows[0].relatedTargets,[
  {recordId:'page/nl/index',path:['title'],locale:'nl',address:'/title',derived:true},
 ]);
 assert.deepEqual(cap3.rows[0].protectedTargets,[
  {recordId:'page/en/index',path:['title'],locale:'en',address:'/title',manual:true},
 ]);
 const enTr=cap3.rows[0].translations.find(tr=>tr.locale==='en');
 assert.equal(enTr.before,'Home');
 assert.equal(enTr.text,'My Manual English Title');
});
