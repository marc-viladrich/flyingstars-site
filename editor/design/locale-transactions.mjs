import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {codecs} from 'astro-frontend-editor/runtime/extensions';
import {project,reviewRequired,parseContent} from '../../src/i18n/contract.mjs';
import {metadataKeys,currentEvidence,contentData,dependenciesFromRecords,requiresTranslation,isSource,baseId,localeOf,seedTranslation,stamp,survivingEvidence,verifyCurrent,same} from '../../src/i18n/transaction.mjs';
import {resolveAddressValue,invariantEvidence} from '../../src/i18n/language-invariant.mjs';
const failure=message=>Object.assign(new Error(message),{status:409});
import {transactionScope,mentions,isDependencyOwner} from '../../src/i18n/review-scope.mjs';
export {transactionScope,mentions,isDependencyOwner};
// An owner-only update needs no translation inputs. A language family reads
// the referenced records, so keep those under the same revision guard.
const includesRecord=scope=>{
 const readsOwners=scope===null||[...scope].some(isSource);
 return id=>!scope||scope.has(id)||(readsOwners&&isDependencyOwner(id));
};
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
 const fileId=file=>file==='src/i18n/ui.json'?'site/ui':file==='src/content/contact.json'?'site/contact':file==='src/content/show-extras.json'?'site/show-extras':file==='src/content/show-duration.json'?'site/show-duration':file==='src/content/project-facts.json'?'site/project-facts':file==='src/content/business-facts.json'?'site/business-facts':/^src\/content\/(pages|posts|projects|faq|people|customers|press|shared-lists)\/(.+)\.(yaml|md|json)$/.test(file)?file.replace(/^src\/content\/(pages|posts|projects|faq|people|customers|press|shared-lists)\/(.+)\.(yaml|md|json)$/,(_,kind,slug)=>({pages:'page',posts:'post',projects:'project',faq:'faq',people:'person',customers:'customer',press:'press','shared-lists':'shared-list'}[kind])+'/'+slug):null;
 return {
  validateWrite(source,before,after){
   if(before?.legacyPath!==after?.legacyPath)throw failure('Historische Blog-URLs werden im Migrationsinventar gepflegt.');
   if(source.id==='site/ui')for(const [key,value]of Object.entries(after)){const tokens=text=>[...text.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort().join(',');if(tokens(value.de)!==tokens(value.en)||tokens(value.de)!==tokens(value.nl))throw failure('Platzhalter stimmen nicht überein: '+key);}
   const walk=value=>{if(typeof value==='string'&&/^(?:javascript|data|vbscript):/i.test(value.trim()))throw failure('Ausführbare URLs sind nicht erlaubt.');if(value&&typeof value==='object')Object.values(value).forEach(walk);};walk(after);
  },
  previewFiles({files,route,driver,readFile,listFiles,readView=readFile&&listFiles?{readFile,listFiles}:undefined}){
   const readBase=file=>readView
    ? (readView instanceof Map?readView.get(file):readView.readFile(file))
    : readFileSync(path.join(root,file),'utf8');
   const read=file=>files.has(file)?files.get(file):readBase(file);
   const paths=()=>[...new Set([...(readView
    ? (readView instanceof Map?readView.keys():readView.listFiles())
    : [...readdirSync(path.join(root,'src/content'),{recursive:true}).map(f=>'src/content/'+f),'src/i18n/ui.json']),...files.keys()])].filter(fileId);
   // Project only the families of the changed files, unless a shared owner (contact, facts, ui, people …) changed.
   // Content files without a family id (occasions, price model …) count as owners; media binaries are no records.
   const changed=[...files.keys()].filter(file=>file.startsWith('src/content/')||file==='src/i18n/ui.json');
   const ids=changed.map(file=>fileId(file)??'site/'+file);
   // A project edit: its family plus the records whose file text names the slug (cheap superset, no parsing).
   const referencing=slug=>paths().filter(file=>read(file)?.toString().includes(slug)).map(fileId);
   const before=new Map(),after=new Map();
   for(const file of changed){
    const id=fileId(file);
    if(!readFile&&(id==='site/business-facts'||id==='site/ui')&&read(file)!=null){
     const old=readBase(file);
     if(old!=null)before.set(id,{data:JSON.parse(old.toString())});
     after.set(id,{data:JSON.parse(read(file).toString())});
    }
   }
   const scope=transactionScope(ids,{before,after,structural:changed.some(file=>files.get(file)===null),referencing});
   // The live driver renders with `astro dev` in editor mode, where src/i18n/static-paths.ts skips the evidence
   // check: no fingerprints are needed, and an EN/NL file whose content does not change is not rewritten at all
   // (a German text edit then touches no EN/NL file, so Astro reloads one entry instead of three). The static driver
   // runs `astro build`, which verifies stamps: it keeps the full stamped projection of every family member.
   const live=driver?driver==='live':process.env.AFE_PREVIEW!=='static';
   // Forward-compatible: when the package names the previewed route, a live preview of a DE page needs no EN/NL file.
   const routeLocale=typeof route==='string'?(/^\/(en|nl)(?:\/|$)/.exec(route)?.[1]??'de'):null;
   const locales=live&&routeLocale?['en','nl'].filter(locale=>locale===routeLocale):['en','nl'];
   if(!locales.length)return [];
   const inScope=includesRecord(scope);
   const records=paths().flatMap(file=>{
    const id=fileId(file);
    if(!inScope(id))return [];
    const source=sourceFor(id),raw=read(file);
    return !source||raw==null?[]:[{id,file,data:parseContent(source.schema,codecs[source.format].parse(raw.toString()))}];
   }),byId=new Map(records.map(r=>[r.id,r])),deps=dependenciesFromRecords(records),extra=[];
   for(const source of records.filter(requiresTranslation))for(const locale of locales){
    if(scope&&!scope.has(source.id))continue;
    const id=source.id.replace('/',`/${locale}/`),target=byId.get(id);if(!target)throw failure('Sprachfassung fehlt: '+id);
    const schema=sourceFor(source.id).schema,result=project(schema,source.data,seedTranslation(schema,source.data,target.data),locale,deps,{fingerprints:!live});
    if(live&&same(contentData(target.data),result.projection))continue;
    const data=live?{...result.projection,translationContractVersion:target.data.translationContractVersion,translationSourceHash:target.data.translationSourceHash,translationEvidence:target.data.translationEvidence}
     :{...stamp(result),translationEvidence:target.data.translationEvidence};
    const descriptor=sourceFor(id),current=read(target.file).toString();
    extra.push([target.file,codecs[descriptor.format].update(current,[],data)]);
   }
   return extra;
  },
  prepareTransaction({state,nextRecords,seen}) {
   const before=state.records??state,dependencies=dependenciesFromRecords(nextRecords),depsKey=JSON.stringify(dependencies),proposals=[];
   const beforeById=new Map(before.map(r=>[r.id,r])),nextById=new Map(nextRecords.map(r=>[r.id,r]));
   // An edit re-verifies only its own language family; an owner change (or create/delete) re-verifies the site.
   const referencing=slug=>nextRecords.filter(r=>mentions(r.data,slug)).map(r=>r.id);
   const scope=transactionScope(seen,{before:beforeById,after:nextById,structural:before.length!==nextRecords.length||nextRecords.some(r=>!beforeById.has(r.id)),referencing});
   // Every projection reads these owner snapshots. A working-copy change to any read owner is a conflict.
   const inScope=includesRecord(scope);
   for(const record of before){if(!inScope(record.id))continue;const source=sourceFor(record.id);if(!source)continue;const bytes=readFileSync(path.join(root,source.file));if(createHash('sha256').update(bytes).digest('hex')!==record.revision)throw failure('Eine gelesene Quelldatei wurde außerhalb des Editors geändert: '+source.file);}
   for(const id of seen){
    const old=beforeById.get(id),now=nextById.get(id);
    if(now&&localeOf(id)&&!now.data.legacyPath){
     const owner=nextById.get(baseId(id));
     if(!owner||!requiresTranslation(owner))throw failure('Ausgangsfassung fehlt: '+baseId(id));
    }
    if(!old||!now||!localeOf(id)&&!isSource(id))continue;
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
     const priorEvidence=source.id.startsWith('project/')?currentEvidence(sourceFor(source.id).schema,beforeById.get(source.id).data,old.data,locale,dependenciesFromRecords(before)):old.data.translationEvidence;
     const previous=seen.has(source.id)?survivingEvidence(result,priorEvidence):priorEvidence;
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
      if(!direct&&!approval){
       // A language-invariant value ("150+" → "160+") follows German without a review, proven from the saved
       // evidence (src/i18n/language-invariant.mjs). A target that differs from the new German value, a target
       // that was localized on purpose, or changed dependencies still need the explicit review.
       if(seen.has(source.id)&&field.target===field.value&&invariantEvidence({field,prior,oldDe:resolveAddressValue(beforeById.get(source.id)?.data,field.address),oldTarget:resolveAddressValue(old.data,field.address)}))
        return {address:field.address,sourceFingerprint:field.sourceFingerprint,targetFingerprint:field.targetFingerprint,status:prior.status==='adopted-existing'?'adopted-existing':'reviewed'};
       throw failure('Explizite Textprüfung nötig: '+id+' '+field.address);
      }
      return {address:field.address,sourceFingerprint:field.sourceFingerprint,targetFingerprint:field.targetFingerprint,status:'reviewed'};
     });
     if(byAddress.size)throw failure('Verwaiste oder unnötige Sprachprüfung: '+id);
     if(seen.has(id))proposals.push({id,data:{...stamp(result),translationEvidence:{...previous,sourceFingerprint:result.sourceFingerprint,fields}}});
     else verifyCurrent(sourceFor(source.id).schema,source.data,target.data,locale,dependencies);
    }
   }
   return proposals;
  },
  validateTransaction({state,nextRecords,seen}){
   const deps=dependenciesFromRecords(nextRecords),depsKey=JSON.stringify(deps),byId=new Map(nextRecords.map(r=>[r.id,r]));
   const before=new Map((state?.records??state??[]).map(r=>[r.id,r]));
   // AFE 0.10 supplies only the candidate here. Its write transaction has
   // already checked the owner's bytes against the saved revision.
   if(!state)for(const id of seen??[]){
    if(id!=='site/business-facts'&&id!=='site/ui')continue;
    const source=sourceFor(id);
    if(source?.file)before.set(id,{data:JSON.parse(readFileSync(path.join(root,source.file),'utf8'))});
   }
   const scope=seen?transactionScope(seen,{before,after:byId,referencing:slug=>nextRecords.filter(r=>mentions(r.data,slug)).map(r=>r.id)}):null;
   for(const source of nextRecords.filter(requiresTranslation)){if(scope&&!scope.has(source.id))continue;for(const locale of ['en','nl']){const target=byId.get(source.id.replace('/',`/${locale}/`));if(!target)throw failure('Sprachfassung fehlt: '+source.id.replace('/',`/${locale}/`));verify(source,target,locale,deps,depsKey);}}
  },
 };
}
