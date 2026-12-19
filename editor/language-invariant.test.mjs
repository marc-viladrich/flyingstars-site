// Language-invariant values ("150+" → "160+") follow German into EN and NL without the review dialog, both in the
// browser plan and under server authority; everything else (units, decimals, words, localized targets) stays manual.
import './test/register-browser-site.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NativeDraft} from 'astro-frontend-editor/web/native-draft.mjs';
import {root,site,records} from './test/design-data.mjs';
import {isLanguageInvariant,canAutoSyncInvariant,resolveAddressValue} from '../src/i18n/language-invariant.mjs';
import {fingerprint} from '../src/i18n/contract.mjs';
import {verifyCurrent,dependenciesFromRecords,contentData} from '../src/i18n/transaction.mjs';
import {localeProposals,applyLocaleProposals,partitionReview,applyAutoSync,inlineWordDiff,tokenProblems,shortFieldTrail} from './design/locale-review.mjs';
import {localeTransactions,transactionScope} from './design/locale-transactions.mjs';
import {recordShortLabel} from './design/browser-site.mjs';
import {changedLeaves} from './flyingstars-adapter.mjs';

const tx=localeTransactions(root,site.sourceFor);
const draftOf=(list=records)=>{const d=new NativeDraft();d.reset(list);return d;};
const byId=id=>records.find(r=>r.id===id);
const pathTo=(data,predicate)=>{const walk=(value,path)=>{if(predicate(value,path))return path;if(value&&typeof value==='object')for(const [key,child]of Object.entries(value)){const found=walk(child,[...path,Array.isArray(value)?Number(key):key]);if(found)return found;}return null;};return walk(data,[]);};
const valuePath=(id,value,key)=>pathTo(byId(id).data,(v,path)=>v===value&&(!key||path.at(-1)===key));
/** Plans like reviewLocales (without the dialog), then lets the server prepare the transaction. */
function plan(edits,{list=records}={}){
 const draft=draftOf(list);for(const [id,path,value]of edits)draft.set(id,path,value);
 const proposals=localeProposals(draft),split=partitionReview(draft,proposals);applyAutoSync(split);
 return {draft,proposals,...split};
}
function serverSave(draft,before=records){
 const nextRecords=draft.records(),seen=new Set([...draft.local.keys()]);
 return {nextRecords,proposals:tx.prepareTransaction({state:{records:before},nextRecords,seen})};
}
const assertCommitted=(nextRecords,proposals)=>{
 const final=nextRecords.map(r=>{const p=proposals.find(p=>p.id===r.id);return p?{...r,data:p.data}:r;}),deps=dependenciesFromRecords(final);
 for(const p of proposals){const source=final.find(r=>r.id===p.id.replace(/\/(en|nl)\//,'/'));verifyCurrent(site.sourceFor(source.id).schema,source.data,p.data,p.id.split('/')[1],deps);}
};

test('isLanguageInvariant: strict allowlist',()=>{
 for(const value of ['','  ','150+','160+','200','100–1000+','2026','100%','100 %','24/7','51.51° N · 7.10° E','2026-03','2026-03-14','+49 211 1234567','☎︎ +49 211 1234567','info@flyingstars.art','https://flyingstars.art/','{{contact.phone.international}}','{{duration.outdoor.min}}–{{duration.outdoor.max}}'])assert.equal(isLanguageInvariant(value),true,value);
 for(const value of ['3,5','1.000','48 h','150+ Shows','über 160','100 000','Basis 51.51° N · 7.10° E','{{a}} Min',undefined,null,150])assert.equal(isLanguageInvariant(value),false,String(value));
});

test('canAutoSyncInvariant: target must still be the old German value and dependencies unchanged',()=>{
 assert.equal(canAutoSyncInvariant({oldDe:'150+',newDe:'160+',oldTarget:'150+',dependenciesUnchanged:true}),true);
 assert.equal(canAutoSyncInvariant({oldDe:'150+',newDe:'160+',oldTarget:undefined,dependenciesUnchanged:true}),true);
 assert.equal(canAutoSyncInvariant({oldDe:'150+',newDe:'über 160',oldTarget:'150+',dependenciesUnchanged:true}),false);
 assert.equal(canAutoSyncInvariant({oldDe:'1.000',newDe:'2.000',oldTarget:'1.000',dependenciesUnchanged:true}),false);
 assert.equal(canAutoSyncInvariant({oldDe:'150+',newDe:'160+',oldTarget:'150 plus',dependenciesUnchanged:true}),false);
 assert.equal(canAutoSyncInvariant({oldDe:'150+',newDe:'160+',oldTarget:'150+',dependenciesUnchanged:false}),false);
});

test('resolveAddressValue follows _key segments across reorders',()=>{
 const data={sections:[{_key:'k_aaaaaaaa',stats:[{_key:'k_bbbbbbbb',value:'150+'}]},{_key:'k_cccccccc','a/b':{'c~d':1}}]};
 assert.equal(resolveAddressValue(data,'/sections/@k_aaaaaaaa/stats/@k_bbbbbbbb/value'),'150+');
 assert.equal(resolveAddressValue({sections:[...data.sections].reverse()},'/sections/@k_aaaaaaaa/stats/@k_bbbbbbbb/value'),'150+');
 assert.equal(resolveAddressValue(data,'/sections/@k_cccccccc/a~1b/c~0d'),1);
 assert.equal(resolveAddressValue(data,'/sections/@k_missing00/stats'),undefined);
 assert.equal(resolveAddressValue(undefined,'/title'),undefined);
});

for(const [name,id,from,to,key]of [['0 → 100–1500+','page/nachhaltigkeit','0','100–1500+','value'],['51.51° N · 7.10° E → 51.52° N · 7.10° E','page/index','51.51° N · 7.10° E','51.52° N · 7.10° E','value'],['2025 → 2026','page/ueber-uns','2025','2026','when']]){
 test(`Auto-sync ${name}: no review needed, the server accepts it and keeps the evidence status`,()=>{
  const path=valuePath(id,from,key);assert.ok(path,`${from} in ${id}`);
  const {draft,proposals,auto,manual}=plan([[id,path,to]]);
  assert.deepEqual(manual.map(m=>m.proposal.id+m.address),[]);
  assert.deepEqual(auto.map(a=>a.proposal.locale).sort(),['en','nl']);
  applyLocaleProposals(draft,proposals);
  for(const locale of ['en','nl']){const target=draft.get(id.replace('/',`/${locale}/`));assert.equal(path.reduce((v,k)=>v?.[k],target.data),to);assert.equal(target.data.translationReview,undefined);}
  const {nextRecords,proposals:saved}=serverSave(draft);assert.equal(saved.length,2);
  for(const p of saved){const address=auto[0].field.address,field=p.data.translationEvidence.fields.find(f=>f.address===address),before=byId(p.id).data.translationEvidence.fields.find(f=>f.address===address);
   assert.equal(field.status,before.status==='adopted-existing'?'adopted-existing':'reviewed');assert.notEqual(field.sourceFingerprint,before.sourceFingerprint);}
  assertCommitted(nextRecords,saved);
 });
}

for(const [name,id,from,to,key]of [['10 × 10 m → 12 × 12 m','page/drohnenshow-indoor','10 × 10 m','12 × 12 m','value'],['< 2 Wochen → < 3 Wochen','page/drohnenshow-indoor','< 2 Wochen','< 3 Wochen','value'],['51.51° N · 7.10° E → Basis 51.51° N · 7.10° E','page/index','51.51° N · 7.10° E','Basis 51.51° N · 7.10° E','value'],['0 → 1.000','page/nachhaltigkeit','0','1.000','value']]){
 test(`Manual review stays for ${name}, and the server refuses it without approval`,()=>{
  const path=valuePath(id,from,key);assert.ok(path,`${from} in ${id}`);
  const {draft,proposals,auto,manual}=plan([[id,path,to]]);
  assert.equal(auto.length,0);assert.deepEqual(manual.map(m=>m.proposal.locale).sort(),['en','nl']);
  // Even a client that copies German into the targets cannot skip the review.
  for(const p of proposals)p.data=structuredClone(p.data),path.reduce((v,k,i)=>i===path.length-1?(v[k]=to):v[k],p.data);
  applyLocaleProposals(draft,proposals);
  assert.throws(()=>serverSave(draft),e=>e.status===409&&/Textprüfung/.test(e.message));
 });
}

test('A localized (divergent) target is never overwritten silently; a forged sync of it fails with 409',()=>{
 const path=valuePath('page/index','51.51° N · 7.10° E','value'),list=structuredClone(records),en=list.find(r=>r.id==='page/en/index');
 // Saved state: EN was localized on purpose to "51.51° N, 7.10° E" and reviewed so.
 path.reduce((v,k,i)=>i===path.length-1?(v[k]='51.51° N, 7.10° E'):v[k],en.data);
 const {draft,auto,manual}=plan([['page/index',path,'51.52° N · 7.10° E']],{list}),address=manual[0]?.address;
 assert.deepEqual(manual.map(m=>m.proposal.locale),['en']);assert.deepEqual(auto.map(a=>a.proposal.locale),['nl']);
 const field=en.data.translationEvidence.fields.find(f=>f.address===address);field.targetFingerprint=fingerprint({present:true,value:'51.51° N, 7.10° E'});
 // Forged: the client writes the German value into EN without an approval.
 const forged=draftOf(list);forged.set('page/index',path,'51.52° N · 7.10° E');for(const locale of ['en','nl'])forged.set(`page/${locale}/index`,path,'51.52° N · 7.10° E');
 assert.throws(()=>serverSave(forged,list),e=>e.status===409&&e.message.includes('page/en/index'));
 assert.equal(path.reduce((v,k)=>v?.[k],draft.get('page/en/index').data),'51.51° N, 7.10° E');
});

test('Forged target value or unreviewed evidence never auto-syncs on the server',()=>{
 const path=valuePath('page/index','51.51° N · 7.10° E','value');
 const forged=draftOf();forged.set('page/index',path,'51.52° N · 7.10° E');forged.set('page/en/index',path,'51.53° N · 7.10° E');forged.set('page/nl/index',path,'51.52° N · 7.10° E');
 assert.throws(()=>serverSave(forged),e=>e.status===409&&e.message.includes('page/en/index'));
 const list=structuredClone(records),en=list.find(r=>r.id==='page/en/index'),{manual}=plan([['page/index',path,'51.52° N · 7.10° E']],{list:(()=>{const address=en.data.translationEvidence.fields.find(f=>resolveAddressValue(en.data,f.address)==='51.51° N · 7.10° E').address;en.data.translationEvidence.fields.find(f=>f.address===address).status='unreviewed';return list;})()});
 assert.deepEqual(manual.map(m=>m.proposal.locale),['en']);
});

test('Mixed edit: only the real text reaches the dialog, the number follows German',()=>{
 const path=valuePath('page/index','51.51° N · 7.10° E','value'),{auto,manual}=plan([['page/index',path,'51.52° N · 7.10° E'],['page/index',['title'],'Neuer Titel ({{facts.showsFloor.plus}})']]);
 assert.equal(auto.length,2);assert.ok(manual.every(m=>m.address==='/title'));
 const {draft,proposals}=plan([['page/index',path,'51.52° N · 7.10° E'],['page/index',['title'],'Neuer Titel ({{facts.showsFloor.plus}})']]);
 applyLocaleProposals(draft,proposals,{reviewed:true});
 for(const locale of ['en','nl'])assert.deepEqual(draft.get(`page/${locale}/index`).data.translationReview.map(r=>r.address),['/title']);
 assertCommitted(...Object.values(serverSave(draft)));
});

test('Review proposals reuse their projection and keep it independent of review inputs',()=>{
 const d=draftOf();d.set('page/index',['title'],'Neuer Titel ({{facts.showsFloor.plus}})');const [p]=localeProposals(d),before=p.result.projection.title;
 p.data.title='Edited in the dialog ({{facts.showsFloor.plus}})';assert.equal(p.result.projection.title,before);
});

test('A project edit projects only the records that reference it',()=>{
 const slug=records.filter(r=>/^project\/[^/]+$/.test(r.id)).map(r=>r.id.slice(8)).find(slug=>records.some(r=>/^page\/[^/]+$/.test(r.id)&&JSON.stringify(r.data).includes(`"${slug}"`)));
 assert.ok(slug);
 const d=draftOf();d.set('project/'+slug,['title'],'Geänderter Projekttitel');
 const ids=new Set(localeProposals(d).map(p=>p.id.replace(/\/(en|nl)\//,'/')));
 assert.ok(ids.has('project/'+slug));
 for(const id of ids)assert.ok(id==='project/'+slug||JSON.stringify(byId(id).data).includes(`"${slug}"`),id);
 const all=records.filter(r=>/^(page|post|project|faq)\/[^/]+$/.test(r.id)&&!r.data.legacyPath).length;assert.ok(ids.size<all,`${ids.size} < ${all}`);
 assert.equal(transactionScope(['project/'+slug]),null,'without a reference lookup a project edit stays site-wide');
 const scope=transactionScope(['project/'+slug],{referencing:()=>['page/index']});assert.ok(scope.has('page/nl/index')&&scope.has('project/en/'+slug));
 assert.equal(transactionScope(['site/contact'],{referencing:()=>[]}),null);
});

test('Live preview projections: unchanged families skip, shared changes are written without new stamps',async()=>{
 const {readFileSync}=await import('node:fs'),{codecs}=await import('astro-frontend-editor/runtime/extensions');
 const file='src/content/pages/index.yaml',raw=readFileSync(root+file,'utf8');
 const previous=process.env.AFE_PREVIEW;
 try{
  delete process.env.AFE_PREVIEW;
  assert.deepEqual(tx.previewFiles({files:new Map([[file,codecs.yaml.update(raw,['title'],'Nur Deutsch geändert ({{facts.showsFloor.plus}})')]])}),[]);
  assert.deepEqual(tx.previewFiles({files:new Map([[file,codecs.yaml.update(raw,['sections',0,'cta','href'],'/kontakt/?live')]]),route:'/'}),[]);
  const live=tx.previewFiles({files:new Map([[file,codecs.yaml.update(raw,['sections',0,'cta','href'],'/kontakt/?live')]])});
  assert.deepEqual(live.map(([f])=>f).sort(),['src/content/pages/en/index.yaml','src/content/pages/nl/index.yaml']);
  for(const [name,text]of live){const data=codecs.yaml.parse(text),saved=codecs.yaml.parse(readFileSync(root+name,'utf8'));assert.equal(data.sections[0].cta.href,'/kontakt/?live');assert.equal(data.translationSourceHash,saved.translationSourceHash);}
  process.env.AFE_PREVIEW='static';
  const built=tx.previewFiles({files:new Map([[file,codecs.yaml.update(raw,['title'],'Nur Deutsch geändert ({{facts.showsFloor.plus}})')]])});
  assert.equal(built.length,2);for(const [name,text]of built)assert.notEqual(codecs.yaml.parse(text).translationSourceHash,codecs.yaml.parse(readFileSync(root+name,'utf8')).translationSourceHash);
 }finally{if(previous===undefined)delete process.env.AFE_PREVIEW;else process.env.AFE_PREVIEW=previous;}
});

test('Review dialog helpers: word diff, placeholders, short names',()=>{
 assert.deepEqual(inlineWordDiff('Über 150+ Shows weltweit','Über 160+ Shows weltweit'),[{type:'same',text:'Über '},{type:'del',text:'150+'},{type:'ins',text:'160+'},{type:'same',text:' Shows weltweit'}]);
 assert.deepEqual(inlineWordDiff('a {{x}} b','a {{y}} b').filter(p=>p.type!=='same').map(p=>p.text),['{{x}}','{{y}}']);
 assert.deepEqual(tokenProblems('Ruf an: {{contact.phone.international}}','Call us'),{missing:['contact.phone.international'],extra:[]});
 assert.deepEqual(tokenProblems('{{project.a.date}}','{{project.a.date.long}}'),{missing:[],extra:[]});
 const list=records.map(r=>({...r}));
 assert.equal(recordShortLabel(list,byId('page/index')),'Startseite');
 assert.equal(recordShortLabel(list,byId('page/en/index')),'Home');
 for(const r of list.filter(r=>/^(page|project|post)\//.test(r.id)))assert.ok(recordShortLabel(list,r).length<=48,r.id+': '+recordShortLabel(list,r));
 const index=byId('page/index'),path=valuePath('page/index','51.51° N · 7.10° E','value');
 assert.match(shortFieldTrail(index.schema,index.data,path),/^Startseiten-Hero › [^›]+ „Basis“ › \S+$/);
});

test('Commit stages a section reorder as moves instead of one set per shifted leaf',()=>{
 const before={sections:[{_key:'k_aaaaaaaa',headline:'A'},{_key:'k_bbbbbbbb',headline:'B'},{_key:'k_cccccccc',headline:'C'}]};
 const after={sections:[before.sections[2],before.sections[0],{...before.sections[1],headline:'B2'}]};
 assert.deepEqual(changedLeaves(before,after,{moves:true}),[{kind:'move',path:['sections'],from:2,to:0},{path:['sections',2,'headline'],value:'B2'}]);
 assert.ok(changedLeaves(before,after).every(p=>!p.kind));
});
