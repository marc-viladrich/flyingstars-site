import {policyTree} from './field-policy.mjs';
import {fingerprint,project,reviewRequired,canonical,selected,CONTRACT_VERSION,ADDRESSING} from './contract.mjs';
export const metadataKeys=new Set(['translationSourceHash','translationContractVersion','translationEvidence','translationReview']);
export const contentData=data=>Object.fromEntries(Object.entries(data).filter(([key])=>!metadataKeys.has(key)));
export const baseId=id=>id.replace(/\/(en|nl)\//,'/');
export const localeOf=id=>/\/(en|nl)\//.exec(id)?.[1];
export const isSource=id=>/^(page|post|project|faq)\/[^/]+$/.test(id);
// WordPress originals are editorially independent, even when two languages cover the same topic.
export const requiresTranslation=record=>isSource(record.id)&&!record.data.legacyPath;
export function dependenciesFromRecords(records){
 const get=id=>records.find(r=>r.id===id)?.data;
 // Only IDs matter for presentation lists. Do not copy logo bytes, titles or order into translation dependencies.
 const ids=prefix=>Object.fromEntries(records.filter(r=>r.id.startsWith(prefix+'/')).map(r=>[r.id.slice(prefix.length+1),true]));
 const owners=(prefix)=>Object.fromEntries(records.filter(r=>r.id.startsWith(prefix+'/')&&!localeOf(r.id)).map(r=>[r.id.slice(prefix.length+1),{file:r.file??`src/content/${prefix==='person'?'people':'projects'}/${r.id.slice(prefix.length+1)}.${prefix==='person'?'json':'md'}`,data:contentData(r.data)}]));
 return {contact:get('site/contact'),showExtras:get('site/show-extras'),showDuration:get('site/show-duration'),projectFacts:get('site/project-facts'),businessFacts:get('site/business-facts'),ui:get('site/ui'),customers:ids('customer'),press:ids('press'),'shared-lists':ids('shared-list'),people:owners('person'),projects:owners('project')};
}
const hasText=node=>node.mode==='translatable'||Object.values(node.properties??{}).some(hasText)||node.options?.some(hasText)||(node.element&&hasText(node.element));
const branch=(node,value)=>selected(node,value);
/** A proposal may seed NEW text with DE, but only explicit approval can commit it.
 * Existing translations are matched exclusively by key. The strict project() validates the result. */
export function seedTranslation(schema,source,target){
 const walk=(n,de,tr)=>{
  if(de==null)return de;n=branch(n,de);
  if(n.kind==='object')return Object.fromEntries(Object.entries(n.properties).filter(([k])=>Object.hasOwn(de,k)).map(([k,c])=>[k,walk(c,de[k],tr?.[k])]));
  if(n.kind==='array')return de.map((v,i)=>walk(n.element,v,hasText(n.element)?tr?.find(item=>item._key===v._key):tr?.[i]));
  if(n.kind==='tuple')return de.map((v,i)=>walk(n.items[i],v,tr?.[i]));
  return n.mode==='translatable'&&tr!==undefined?structuredClone(tr):structuredClone(de);
 };
 return walk(policyTree(schema),contentData(source),contentData(target));
}
export const stamp=result=>({...result.projection,translationContractVersion:CONTRACT_VERSION,translationSourceHash:result.sourceFingerprint});
export const approvalFor=(result,addresses)=>result.fields.filter(f=>addresses.includes(f.address)).map(f=>({address:f.address,sourceFingerprint:f.sourceFingerprint,targetFingerprint:f.targetFingerprint}));
/** Deleted fields are removed only during an explicit coordinated structural transaction. */
export const survivingEvidence=(result,evidence)=>({...evidence,fields:evidence.fields.filter(f=>result.fields.some(now=>now.address===f.address))});
// Reconstruct the exact retired v2 payload using the same inputs as the new
// policy. Only the union with the validated render dependencies differs.
function legacyResult(result) {
  const fields = result.fields.map(field => {
    const unique = new Map([...field.dependencies,...result.renderDependencies].map(dep => [canonical(dep),dep]));
    const dependencies = [...unique].sort(([a],[b]) => a.localeCompare(b,'en')).map(([,dep]) => dep);
    const {address,present,optional,nullable,value} = field;
    return {...field,sourceFingerprint:fingerprint({address,present,optional,nullable,value,dependencies})};
  });
  const {version,addressing} = result;
  return {...result,fields,sourceFingerprint:fingerprint({version,addressing,fields:fields.map(({address,sourceFingerprint})=>({address,sourceFingerprint}))})};
}

export function evidenceDelta(result,target) {
  const saved = target.translationEvidence;
  if (result.sharedDifferences.length || !same(contentData(target),result.projection) ||
      target.translationContractVersion !== CONTRACT_VERSION || !saved || target.translationSourceHash !== saved.sourceFingerprint)
    throw Error('Projection or stamp mismatch: '+result.sharedDifferences.map(f=>f.address).join(', '));
  const previous = saved.sourceFingerprint === result.sourceFingerprint ? result : legacyResult(result);
  const needed = reviewRequired(previous,saved);
  if (needed.length || previous.sourceFingerprint !== saved.sourceFingerprint)
    throw Error('Unverified translation: '+(needed.join(', ') || 'source stamp'));
  const replacements = new Map();
  if (previous !== result) {
    replacements.set(previous.sourceFingerprint,result.sourceFingerprint);
    for (const [i,field] of result.fields.entries()) {
      const old = previous.fields[i];
      if (field.sourceFingerprint !== old.sourceFingerprint) replacements.set(old.sourceFingerprint,field.sourceFingerprint);
    }
  }
  return replacements;
}

// Project frontmatter is outside the page/post migration. Upgrade verified v2
// evidence in memory from the saved inputs only, and persist on the next save.
export function currentEvidence(schema,source,target,locale,dependencies) {
 const result=project(schema,source,target,locale,dependencies);
 const delta=evidenceDelta(result,target);
 const evidence=target.translationEvidence;
 if(!delta.size)return evidence;
 return {...evidence,sourceFingerprint:result.sourceFingerprint,fields:evidence.fields.map(field=>({
  ...field,sourceFingerprint:delta.get(field.sourceFingerprint)??field.sourceFingerprint,
 }))};
}
export function prepareLocale(schema,source,target,locale,dependencies,prior){
 const result=project(schema,source,seedTranslation(schema,source,target),locale,dependencies);
 if(!prior&&result.sourceFingerprint!==target.translationSourceHash&&result.renderDependencies.some(dep=>dep.token?.startsWith('project.'))){
  const legacy=legacyResult(result);
  if(legacy.sourceFingerprint===target.translationSourceHash&&!reviewRequired(legacy,target.translationEvidence).length)
   prior=currentEvidence(schema,source,target,locale,dependencies);
 }
 const evidence=survivingEvidence(result,prior??target.translationEvidence);
 return {result,needed:reviewRequired(result,evidence)};
}
export function verifyCurrent(schema,source,target,locale,dependencies,{allowUnreviewed=false}={}){
 const result=project(schema,source,target,locale,dependencies);
 if(target.translationSourceHash!==result.sourceFingerprint && result.renderDependencies.some(dep=>dep.token?.startsWith('project.'))){
  evidenceDelta(result,target);
  return result;
 }
 if(target.translationContractVersion!==CONTRACT_VERSION||target.translationSourceHash!==result.sourceFingerprint||result.sharedDifferences.length||!same(contentData(target),result.projection)||(!allowUnreviewed&&(target.translationEvidence?.sourceFingerprint!==result.sourceFingerprint||reviewRequired(result,target.translationEvidence).length)))throw Error('Missing or stale '+locale+' translation contract');
 return result;
}
export const same=(a,b)=>canonical(a)===canonical(b);

/** Browser read-only controls are derived from policy. Server authority still verifies the entire candidate. */
export function sharedPaths(schema,data){
 const result=[];
 const walk=(n,v,path=[])=>{if(!hasText(n)){if(path.length&&!metadataKeys.has(path[0]))result.push(path);return;}if(v==null)return;n=branch(n,v);if(n.kind==='object')for(const[k,c]of Object.entries(n.properties))walk(c,v?.[k],[...path,k]);if(n.kind==='array')for(const[item,i]of(v??[]).map((v,i)=>[v,i]))walk(n.element,item,[...path,i]);};walk(policyTree(schema),data);return result;
}
