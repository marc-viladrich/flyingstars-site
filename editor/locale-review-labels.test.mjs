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
import {fieldTrail,reviewLocales} from './design/locale-review.mjs';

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
 assert.equal(captured.rows[0].before,'Altes Bild');
 assert.equal(captured.rows[0].after,'Altes Bild');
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
