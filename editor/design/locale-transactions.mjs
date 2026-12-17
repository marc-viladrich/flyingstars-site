import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {codecs} from 'astro-frontend-editor/runtime/extensions';
import {project,reviewRequired,parseContent} from '../../src/i18n/contract.mjs';
import {metadataKeys,contentData,dependenciesFromRecords,requiresTranslation,isSource,baseId,localeOf,seedTranslation,stamp,survivingEvidence,verifyCurrent,same} from '../../src/i18n/transaction.mjs';
const failure=message=>Object.assign(new Error(message),{status:409});
// Records whose data enters other records' projections (dependenciesFromRecords: contact, extras, duration, facts,
// ui, people, project sources). Site/package documents count conservatively. Changing one re-verifies everything.
export const isDependencyOwner=id=>/^(site|package|person)\//.test(id)||/^project\/[^/]+$/.test(id);
// A translated record never stands alone: DE source plus its EN and NL files.
const familyOf=id=>{const base=baseId(id);return isSource(base)?[base,base.replace('/','/en/'),base.replace('/','/nl/')]:[id];};
/** null = whole site (an owner changed, or records were created/deleted); otherwise the ids to verify. */
export function transactionScope(touched,{structural=false}={}){
 const ids=[...touched];
 if(structural||ids.some(id=>!id||isDependencyOwner(id)))return null;
 return new Set(ids.flatMap(familyOf));
}
const inScope=(scope,id)=>!scope||scope.has(id)||isDependencyOwner(id);
export function localeTransactions(root,sourceFor) {
 // Cache only successful checks of exact content + owner snapshots. Changed bytes
 // still pass the independent revision guard on every save, including cache hits.
 const verified=new Map();
 const verify=(source,target,locale,deps,depsKey)=>{
  const id=target.id,key=depsKey+'\n'+JSON.stringify([source.data,target.data]);
  if(verified.get(id)===key)return;
  verifyCurrent(sourceFor(source.id).schema,source.data,target.data,locale,deps);
  verified.set(id,key);
 };
 const fileId=file=>file==='src/i18n/ui.json'?'site/ui':file==='src/content/contact.json'?'site/contact':file==='src/content/show-extras.json'?'site/show-extras':file==='src/content/show-duration.json'?'site/show-duration':file==='src/content/project-facts.json'?'site/project-facts':file==='src/content/business-facts.json'?'site/business-facts':/^src\/content\/(pages|posts|projects|faq|people)\/(.+)\.(yaml|md|json)$/.test(file)?file.replace(/^src\/content\/(pages|posts|projects|faq|people)\/(.+)\.(yaml|md|json)$/,(_,kind,slug)=>({pages:'page',posts:'post',projects:'project',faq:'faq',people:'person'}[kind])+'/'+slug):null;
 const fileRecords=(files,scope=null)=>{
  const paths=readdirSync(path.join(root,'src/content'),{recursive:true}).map(f=>'src/content/'+f);paths.push('src/i18n/ui.json');
  return paths.flatMap(file=>{const id=fileId(file);if(!id||!inScope(scope,id))return [];
   const source=sourceFor(id);if(!source)return [];const raw=files.has(file)?files.get(file):readFileSync(path.join(root,file),'utf8');return raw===null?[]:[{id,file,data:parseContent(source.schema,codecs[source.format].parse(raw))}];
  });
 };
 return {
  validateWrite(source,before,after){
   if(before?.legacyPath!==after?.legacyPath)throw failure('Historische Blog-URLs werden im Migrationsinventar gepflegt.');
   if(source.id==='site/ui')for(const [key,value]of Object.entries(after)){const tokens=text=>[...text.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort().join(',');if(tokens(value.de)!==tokens(value.en)||tokens(value.de)!==tokens(value.nl))throw failure('Platzhalter stimmen nicht überein: '+key);}
   const walk=value=>{if(typeof value==='string'&&/^(?:javascript|data|vbscript):/i.test(value.trim()))throw failure('Ausführbare URLs sind nicht erlaubt.');if(value&&typeof value==='object')Object.values(value).forEach(walk);};walk(after);
  },
  previewFiles({files}){
   // Project only the families of the changed files, unless a shared owner (contact, facts, ui, people …) changed.
   // Content files without a family id (occasions, price model …) count as owners; media binaries are no records.
   const changed=[...files.keys()].filter(file=>file.startsWith('src/content/')||file==='src/i18n/ui.json');
   const scope=transactionScope(changed.map(file=>fileId(file)??'site/'+file),{structural:changed.some(file=>files.get(file)===null)});
   const records=fileRecords(files,scope),byId=new Map(records.map(r=>[r.id,r])),deps=dependenciesFromRecords(records),extra=[];
   for(const source of records.filter(requiresTranslation))for(const locale of ['en','nl']){
    if(scope&&!scope.has(source.id))continue;
    const id=source.id.replace('/',`/${locale}/`),target=byId.get(id);if(!target)throw failure('Sprachfassung fehlt: '+id);
    const schema=sourceFor(source.id).schema,result=project(schema,source.data,seedTranslation(schema,source.data,target.data),locale,deps);
    const data={...stamp(result),translationEvidence:target.data.translationEvidence},descriptor=sourceFor(id),current=files.get(target.file)??readFileSync(path.join(root,target.file),'utf8');
    extra.push([target.file,codecs[descriptor.format].update(current,[],data)]);
   }
   return extra;
  },
  prepareTransaction({state,nextRecords,seen}) {
   const before=state.records??state,dependencies=dependenciesFromRecords(nextRecords),depsKey=JSON.stringify(dependencies),proposals=[];
   const beforeById=new Map(before.map(r=>[r.id,r])),nextById=new Map(nextRecords.map(r=>[r.id,r]));
   // An edit re-verifies only its own language family; an owner change (or create/delete) re-verifies the site.
   const scope=transactionScope(seen,{structural:before.length!==nextRecords.length||nextRecords.some(r=>!beforeById.has(r.id))});
   // Every projection reads these owner snapshots. A working-copy change to any read owner is a conflict.
   for(const record of before){if(!inScope(scope,record.id))continue;const source=sourceFor(record.id);if(!source)continue;const bytes=readFileSync(path.join(root,source.file));if(createHash('sha256').update(bytes).digest('hex')!==record.revision)throw failure('Eine gelesene Quelldatei wurde außerhalb des Editors geändert: '+source.file);}
   for(const id of seen){const old=beforeById.get(id),now=nextById.get(id);if(!old||!now||!localeOf(id)&&!isSource(id))continue;
    for(const key of metadataKeys)if(key!=='translationReview'&&!same(old.data[key],now.data[key]))throw failure('Übersetzungsnachweise werden vom Vertrag verwaltet: '+key);
    if(isSource(id)&&now.data.translationReview)throw failure('Sprachprüfung gehört zur Zielsprache.');
   }
   for(const source of nextRecords.filter(requiresTranslation)){
    if(scope&&!scope.has(source.id))continue;
    const targets=['en','nl'].map(locale=>source.id.replace('/',`/${locale}/`));
    if(!seen.has(source.id)&&!targets.some(id=>seen.has(id))){for(const id of targets){const target=nextById.get(id);if(!target)throw failure('Sprachfassung fehlt: '+id);verify(source,target,localeOf(id),dependencies,depsKey);}continue;}
    if(seen.has(source.id)&&!targets.every(id=>seen.has(id)))throw failure(`Bitte beide Sprachfassungen gemeinsam prüfen und mitspeichern: ${targets.join(', ')}.`);
    for(const id of targets){
     const locale=localeOf(id),target=nextById.get(id),old=beforeById.get(id);if(!target||!old)throw failure('Sprachfassung fehlt: '+id);
     const result=project(sourceFor(source.id).schema,source.data,target.data,locale,dependencies);
     if(result.sharedDifferences.length||!same(contentData(target.data),result.projection))throw failure('Gemeinsame Werte müssen aus DE projiziert werden: '+id+' '+result.sharedDifferences.map(f=>f.address).join(', '));
     const previous=seen.has(source.id)?survivingEvidence(result,old.data.translationEvidence):old.data.translationEvidence;
     const needed=reviewRequired(result,previous),approvals=target.data.translationReview??[];
     const byAddress=new Map();for(const approval of approvals){if(byAddress.has(approval.address))throw failure('Doppelte Sprachprüfung.');byAddress.set(approval.address,approval);}
     const fields=result.fields.map(field=>{
      const prior=previous.fields.find(f=>f.address===field.address);
      if(!needed.includes(field.address))return prior;
      if(!seen.has(id))throw failure('Textprüfung nötig: '+id+' '+field.address);
      const approval=byAddress.get(field.address);byAddress.delete(field.address);
      // Saving a direct target correction confirms only an already current SOURCE field.
      const direct=!seen.has(source.id)&&prior?.sourceFingerprint===field.sourceFingerprint&&prior.targetFingerprint!==field.targetFingerprint;
      if(approval&&(approval.sourceFingerprint!==field.sourceFingerprint||approval.targetFingerprint!==field.targetFingerprint))throw failure('Ungültiger Textprüfungsstand: '+id+' '+field.address);
      if(!direct&&!approval)throw failure('Explizite Textprüfung nötig: '+id+' '+field.address);
      return {address:field.address,sourceFingerprint:field.sourceFingerprint,targetFingerprint:field.targetFingerprint,status:'reviewed'};
     });
     if(byAddress.size)throw failure('Verwaiste oder unnötige Sprachprüfung: '+id);
     if(seen.has(id))proposals.push({id,data:{...stamp(result),translationEvidence:{...previous,sourceFingerprint:result.sourceFingerprint,fields}}});
     else verifyCurrent(sourceFor(source.id).schema,source.data,target.data,locale,dependencies);
    }
   }
   return proposals;
  },
  validateTransaction({nextRecords,seen}){
   const deps=dependenciesFromRecords(nextRecords),depsKey=JSON.stringify(deps),byId=new Map(nextRecords.map(r=>[r.id,r]));
   const scope=seen?transactionScope(seen):null;
   for(const source of nextRecords.filter(requiresTranslation)){if(scope&&!scope.has(source.id))continue;for(const locale of ['en','nl']){const target=byId.get(source.id.replace('/',`/${locale}/`));if(!target)throw failure('Sprachfassung fehlt: '+source.id.replace('/',`/${locale}/`));verify(source,target,locale,deps,depsKey);}}
  },
 };
}
