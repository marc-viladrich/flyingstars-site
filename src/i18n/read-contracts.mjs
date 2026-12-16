import {parseContent} from './contract.mjs';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {sourceParsers} from './content-sources.mjs';
import {dependenciesFromRecords,requiresTranslation,verifyCurrent} from './transaction.mjs';
/** The same parsed owner snapshot feeds build, CLI and SEO checks. Never reads private state.
 * `site` needs only sourcesFromFiles/sourceFor: createContentSources(root) (public build) or the editor adapter. */
export function readContractRecords(root,site){
 const files=readdirSync(path.join(root,'src/content'),{recursive:true}).map(f=>'src/content/'+f);files.push('src/i18n/ui.json');
 return site.sourcesFromFiles(files).map(source=>({id:source.id,file:source.file,data:parseContent(source.schema,sourceParsers[source.format](readFileSync(path.join(root,source.file),'utf8')))}));
}
export function auditContracts(site,records,options={}){
 const deps=dependenciesFromRecords(records),byId=new Map(records.map(r=>[r.id,r])),results=[];
 for(const source of records.filter(requiresTranslation))for(const locale of ['en','nl']){
  const id=source.id.replace('/',`/${locale}/`),target=byId.get(id);if(!target)throw Error('Missing translation: '+id);
  const result=verifyCurrent(site.sourceFor(source.id).schema,source.data,target.data,locale,deps,options);results.push({id,result});
 }
 return results;
}
