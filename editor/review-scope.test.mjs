import './test/register-browser-site.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {schemaDescription} from 'astro-frontend-editor/runtime/extensions';
import {NativeDraft} from 'astro-frontend-editor/web/native-draft.mjs';
import {createContentSources} from '../src/i18n/content-sources.mjs';
import {readContractRecords} from '../src/i18n/read-contracts.mjs';
import {transactionScope} from '../src/i18n/review-scope.mjs';
import {planReview,prepareSave,localeProposals,reviewLocales} from './design/locale-review.mjs';

test('value changes preserve meaning, structural and unit changes require full validation',()=>{
 const id='site/business-facts';
 const snapshot=(value,unit)=>new Map([[id,{data:{year:{value,unit}}}]]);
 const before=snapshot(2021,'Jahr');
 assert.deepEqual([...transactionScope([id],{before,after:snapshot(2019,'Jahr')})],[id]);
 assert.equal(transactionScope([id],{before,after:snapshot(2019,'Monat')}),null);
 assert.equal(transactionScope([id],{before,after:new Map()}),null);
 assert.equal(transactionScope([id],{structural:true}),null);
});

test('real homepage review counts and per-field approval scope',async t=>{
 const site=await createContentSources(process.cwd()), schemas=new Map();
 const records=readContractRecords(process.cwd(),site).filter(r=>!/^page\//.test(r.id)||r.id.endsWith('/index')).map(r=>{
  const {schema}=site.sourceFor(r.id);
  if(!schemas.has(schema))schemas.set(schema,JSON.parse(JSON.stringify(schemaDescription(schema))));
  return {...r,type:r.id.split('/')[0],title:r.id,schema:schemas.get(schema)};
 });
 for(const [name,count] of [['year',1],['logos',1],['both',2],['side',4],['headline',4]])await t.test(name,async()=>{
  const draft=new NativeDraft();draft.reset(records);
  const page='page/index', sections=draft.get(page).data.sections;
  const set=(id,field,value)=>draft.set(page,['sections',sections.findIndex(s=>s.id===id),...field],value);
  if(name!=='logos')draft.set('site/business-facts',['foundedYear','value'],2019);
  if(name!=='year')set('kundinnen',['customerList','override'],draft.get('shared-list/customer-logos').data.items.slice(1));
  if(count===4){
   set('projekte',['skyFigure'],'bokkenrijders');
   if(name==='side')set('warum-drohnen',['mediaSide'],'left');
   else set('warum-drohnen',['headline'],'Neue Überschrift');
  }
  if(name==='year')assert.deepEqual(localeProposals(draft),[]);
  const dirty=[...draft.local.keys()], review=await planReview({draft});
  assert.deepEqual([...draft.local.keys()],dirty);
  assert.deepEqual(review.diagnostics,[]);
  assert.equal(review.rows.length,count);
  let dialog;
  const decision=await reviewLocales({draft,openChangeReviewDialog:async opts=>{dialog=opts;return {cancel:true};}});
  assert.equal(decision.cancel,true);
  assert.equal(dialog.rows.length,count);
  assert.ok(dialog.rows.every(r=>r.before!==r.after));
  assert.deepEqual([...draft.local.keys()],dirty);
  const translations=review.rows.flatMap(row=>row.translations??[]);
  assert.equal(translations.length,name==='headline'?2:0);
  assert.ok(translations.every(tr=>tr.address.endsWith('headline')));
  if(name==='headline'){
   set('warum-drohnen',['headline'],'Noch eine Überschrift');
   assert.throws(()=>prepareSave({draft,review}),/veraltet/);
  }else{
   prepareSave({draft,review});
   if(name==='year')assert.deepEqual([...draft.local.keys()],['site/business-facts']);
   else for(const locale of ['en','nl'])assert.deepEqual(draft.get('page/'+locale+'/index').data.sections[1].customerList,draft.get(page).data.sections[1].customerList);
  }
 });
});

test('migration rejects target edits, unreviewed fields, orphan or missing proof',async()=>{
 const {z}=await import('zod');
 const {fieldPolicy}=await import('../src/i18n/field-policy.mjs');
 const {project,adoptionEvidence}=await import('../src/i18n/contract.mjs');
 const {stamp,evidenceDelta}=await import('../src/i18n/transaction.mjs');
 const schema=z.object({title:fieldPolicy(z.string(),'translatable')});
 const result=project(schema,{title:'Titel'},{title:'Title'},'en');
 const saved={...stamp(result),translationEvidence:adoptionEvidence(result)};
 assert.equal(evidenceDelta(result,saved).size,0);
 for(const tamper of [
  data=>data.title='Other',
  data=>data.translationEvidence.fields[0].status='unreviewed',
  data=>data.translationEvidence.fields.push({...data.translationEvidence.fields[0],address:'/extra'}),
  data=>data.translationEvidence.fields.pop(),
  data=>delete data.translationEvidence,
 ]){
  const copy=structuredClone(saved);tamper(copy);assert.throws(()=>evidenceDelta(result,copy));
 }
});
test('a numeric fact edit verifies its owner without reading any page family on either server pass',async()=>{
 const {localeTransactions}=await import('./design/locale-transactions.mjs');
 const {createHash}=await import('node:crypto');
 const {readFileSync}=await import('node:fs');
 const id='site/business-facts',file='src/content/business-facts.json', bytes=readFileSync(file);
 const source={id,data:JSON.parse(bytes),revision:createHash('sha256').update(bytes).digest('hex')};
 const state={records:[source,{id:'page/index',data:{title:'No target in scope'}}]};
 const nextRecords=structuredClone(state.records);nextRecords[0].data.foundedYear.value++;
 const server=localeTransactions(process.cwd(),key=>{assert.equal(key,id);return {file};});
 const seen=new Set([id]);
 assert.deepEqual(server.prepareTransaction({state,nextRecords,seen}),[]);
 server.validateTransaction({nextRecords,seen});
});

test('removing an optional text confirms only its matching structural row',async()=>{
 const {z}=await import('zod');
 const {fieldPolicy}=await import('../src/i18n/field-policy.mjs');
 const {project,adoptionEvidence}=await import('../src/i18n/contract.mjs');
 const {stamp}=await import('../src/i18n/transaction.mjs');
 const schema=schemaDescription(z.object({title:fieldPolicy(z.string(),'translatable'),lead:fieldPolicy(z.string().optional(),'translatable')}));
 const data={title:'Start',lead:'Hallo'},draft=new NativeDraft();
 const page={id:'page/index',title:'Startseite',type:'page',schema,data};
 draft.reset([page,...['en','nl'].map(locale=>{
  const result=project(schema,data,{title:'Home',lead:locale==='en'?'Hi':'Hoi'},locale);
  return {...page,id:'page/'+locale+'/index',data:{...stamp(result),translationEvidence:adoptionEvidence(result)}};
 })]);
 draft.set(page.id,[],{title:data.title});
 const review=await planReview({draft});
 assert.equal(review.rows.length,1);assert.deepEqual(review.diagnostics,[]);
 assert.throws(()=>prepareSave({draft,review,decisions:{rows:[]}}),/veraltet/);
 prepareSave({draft,review});
 for(const locale of ['en','nl']){
  const target=draft.get('page/'+locale+'/index').data;
  assert.equal(target.lead,undefined);
  assert.deepEqual(target.translationReview.map(r=>r.address),['/lead']);
 }
});
