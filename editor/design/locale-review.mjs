import {project} from '../../src/i18n/contract.mjs';
import {seedTranslation,dependenciesFromRecords,requiresTranslation,isSource,prepareLocale,contentData,stamp,approvalFor,same as sameContent} from '../../src/i18n/transaction.mjs';
import {resolveAddressValue,invariantEvidence} from '../../src/i18n/language-invariant.mjs';
import {renewKeys} from '../../src/i18n/keys.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const locales=['en','nl'];
export const sourceId=id=>id.replace(/^(page|post|project|faq)\/(?:en|nl)\//,'$1/');
export function uniqueSection(section,existing){
 renewKeys(section);
 if(section.id){const stem=section.id.replace(/-kopie(?:-\d+)?$/,'');let id=stem+'-kopie',n=2;while(existing.some(s=>s.id===id))id=stem+'-kopie-'+n++;section.id=id;}return section;
}
// Localized entries match exclusively by their persisted internal key.
export function matchEntries(before,after){
 const old=Array.isArray(before)?before:[];
 const keyed=after.some(v=>v&&typeof v==='object'&&'_key' in v)||old.some(v=>v&&typeof v==='object'&&'_key' in v);
 if(keyed){
  for(const list of [old,after]){const keys=new Set();for(const value of list){if(!value?._key||keys.has(value._key))throw Error('Missing or duplicate _key');keys.add(value._key);}}
  return after.map(value=>old.findIndex(v=>v._key===value._key));
 }
 // Shared-only primitive lists carry no localized identity.
 return after.map(value=>old.findIndex(v=>same(v,value)));
}
export const synchronize=(before,after,target,schema)=>seedTranslation(schema,after,target);
const set=(object,path,value)=>{let node=object;for(const key of path.slice(0,-1))node=node[key];node[path.at(-1)]=value;};
const PROJECT_SOURCE=/^project\/([^/]+)$/;
/** Conservative reference test: any string value equal to the slug (project references are plain ids or {id}). */
const mentions=(value,slug)=>typeof value==='string'?value===slug:!!value&&typeof value==='object'&&!(value instanceof Date)&&Object.values(value).some(child=>mentions(child,slug));
/** Review planning has no side effects. Cancel, suggestions and preview cannot approve fields. */
export function localeProposals(draft){
 const records=draft.records(),dependencies=dependenciesFromRecords(records),proposals=[];
 // Only the language families of local edits need a projection, unless a shared owner (contact, facts, ui, people)
 // changed or records were created/deleted: then every translated record may be affected. A DE project record enters
 // only the projections that reference it (contract referenceDependency): its own family plus the records naming it.
 const touched=[...draft.local.keys(),...(draft.created?.keys?.()??[])],structural=!!(draft.created?.size||draft.deleted?.size);
 const everything=structural||touched.some(id=>/^(site|package|person)\//.test(id));
 const families=new Set(touched.map(sourceId));
 const slugs=touched.map(id=>PROJECT_SOURCE.exec(id)?.[1]).filter(Boolean);
 for(const source of records.filter(requiresTranslation)){
  if(!everything&&!families.has(source.id)&&!slugs.some(slug=>mentions(source.data,slug)))continue;
  for(const locale of locales){
   const id=source.id.replace('/',`/${locale}/`),target=draft.get(id);if(!target)throw Error('Sprachfassung fehlt: '+id);
   const {result,needed}=prepareLocale(source.schema,source.data,target.data,locale,dependencies);
   // A deep copy: review inputs edit proposal.data, never the projection the result (and its fingerprints) describe.
   const projected=structuredClone({...stamp(result),translationSourceHash:target.data.translationSourceHash,translationContractVersion:target.data.translationContractVersion,translationEvidence:target.data.translationEvidence});
   // Stamps remain server-owned; only content and an explicit approval command enter the request.
   if(draft.local.has(source.id)||draft.local.has(id)||needed.length||!same(contentData(target.data),result.projection))proposals.push({id,data:projected,result,needed,source,schema:source.schema,locale});
  }
 }
 return proposals;
}
export function applyLocaleProposals(draft,proposals,{reviewed=false}={}){
 let dependencies;
 draft.group(()=>{for(const proposal of proposals){
  // localeProposals already projected exactly this content: reuse it unless a review input or an automatic
  // language-invariant value changed the target since.
  const unchanged=proposal.result&&sameContent(contentData(proposal.data),proposal.result.projection);
  const result=unchanged?proposal.result:project(proposal.schema,proposal.source.data,proposal.data,proposal.locale,dependencies??=dependenciesFromRecords(draft.records())),data={...proposal.data};
  // Automatically synced invariant values carry no approval: the server proves them itself (locale-transactions.mjs).
  const approve=proposal.manual??proposal.needed;
  if(reviewed&&approve.length)data.translationReview=approvalFor(result,approve);
  if(draft.local.has(proposal.source.id)&&same(draft.base.get(proposal.id).data,data)){
   // A source text may be confirmed without changing the target words. The explicit command touches it.
   data.translationReview=[];
  }
  draft.set(proposal.id,[],data);
 }});
}

/** Needed fields split into language-invariant values that simply follow German ("150+" → "160+", a year, GPS
 * coordinates) and fields a human reviews. Same rule and evidence proof as the server (language-invariant.mjs); a
 * target the user already edited in this draft, or one that was localized before, always stays manual. */
export function partitionReview(draft,proposals){
 const auto=[],manual=[];
 for(const proposal of proposals){
  const baseSource=draft.base?.get?.(proposal.source.id)?.data,baseTarget=draft.base?.get?.(proposal.id)?.data;
  const priors=new Map((baseTarget?.translationEvidence?.fields??[]).map(field=>[field.address,field]));
  for(const address of proposal.needed){
   const field=proposal.result.fields.find(f=>f.address===address);
   const oldDe=resolveAddressValue(baseSource,address),oldTarget=resolveAddressValue(baseTarget,address);
   const current=field?.path.reduce((v,k)=>v?.[k],proposal.data);
   if(field&&baseSource&&baseTarget&&current===oldTarget&&invariantEvidence({field,prior:priors.get(address),oldDe,oldTarget}))auto.push({proposal,field,oldDe});
   else manual.push({proposal,field,address,oldDe});
  }
 }
 return {auto,manual};
}
/** Writes the automatic values into the proposals and records which fields still need an approval. */
export function applyAutoSync({auto,manual}){
 for(const {proposal,field}of auto)set(proposal.data,field.path,field.value);
 const proposals=new Set([...auto,...manual].map(entry=>entry.proposal));
 for(const proposal of proposals)proposal.manual=manual.filter(entry=>entry.proposal===proposal).map(entry=>entry.address);
}

const getPath=(object,path)=>path.reduce((node,key)=>node?.[key],object);
const targetKey=target=>target?JSON.stringify([target.recordId,target.path]):'';
const localeOfId=id=>/^(?:page|post|project|faq)\/(en|nl)\//.exec(String(id??''))?.[1]??null;
const hasDraftChanges=draft=>Boolean((draft?.local?.size??0)+(draft?.created?.size??0)+(draft?.deleted?.size??0));
const REFERENCE_PREFIXES={customers:'customer/',press:'press/'};
const findRecordIn=(records,id)=>{
 if(!id||!records)return null;
 if(records instanceof Map)return records.get(id)??null;
 if(Array.isArray(records))return records.find(r=>r?.id===id)??null;
 if(typeof records.record==='function')return records.record(id)??null;
 if(Array.isArray(records.records))return records.records.find(r=>r?.id===id)??null;
 if(typeof records.get==='function')return records.get(id)??null;
 return null;
};
const fallbackResolveItemLabel=(recordId,path,itemId,records)=>{
 if(typeof itemId!=='string'||!itemId)return typeof itemId==='string'?itemId:'';
 if(!Array.isArray(path)||!path.length)return itemId;
 const record=typeof recordId==='object'&&recordId!==null?recordId:findRecordIn(records,recordId);
 const listPath=typeof path.at(-1)==='number'?path.slice(0,-1):path;
 const field=listPath.at(-1);
 let collection=null;
 if(field==='items'&&listPath.length===1){
  const col=record?.data?.itemCollection;
  if(['customers','press'].includes(col))collection=col;
 }else{
  const section=listPath[0]==='sections'&&Number.isInteger(listPath[1])?record?.data?.sections?.[listPath[1]]:null;
  if(!section?.type||section.type==='logoBar'){
   if(field==='customers')collection='customers';
   else if(field==='override')collection={customerList:'customers',pressList:'press'}[listPath.at(-2)]??null;
  }
 }
 if(!collection)return itemId;
 const target=findRecordIn(records,REFERENCE_PREFIXES[collection]+itemId);
 const display=target?.data?.name;
 return typeof display==='string'&&display.trim()?display.trim():itemId;
};
/** Resolves a contract address ("/sections/@k8x…/headline") against a specific record's data into a typed path array. */
function resolveAddressPath(data,address){
 if(typeof address!=='string'||!address.startsWith('/'))return null;
 if(address==='/')return [];
 let node=data;
 const out=[];
 for(const raw of address.slice(1).split('/')){
  const part=raw.replaceAll('~1','/').replaceAll('~0','~');
  if(node===null||typeof node!=='object')return null;
  if(Array.isArray(node)){
   const index=part.startsWith('@')?node.findIndex(item=>item?._key===part.slice(1)):Number(part);
   if(!Number.isInteger(index)||index<0||index>=node.length)return null;
   out.push(index);
   node=node[index];
  }else{
   if(!Object.hasOwn(node,part))return null;
   out.push(part);
   node=node[part];
  }
 }
 return out;
}
/** Maps a typed path in a DE source record to the corresponding typed path in a target locale record,
 * matching keyed list entries by persisted _key instead of blindly copying DE indices. */
function mapSourcePathToLocale(sourceData,localeData,path){
 if(!Array.isArray(path))return null;
 if(!path.length)return [];
 let src=sourceData,loc=localeData;
 const out=[];
 for(const key of path){
  if(typeof key==='number'){
   if(!Array.isArray(src)||!Array.isArray(loc))return null;
   const srcItem=src[key];
   let locIndex=key;
   if(isPlainObject(srcItem)&&typeof srcItem._key==='string'){
    locIndex=loc.findIndex(item=>isPlainObject(item)&&item._key===srcItem._key);
    if(locIndex<0)return null;
   }else if(locIndex<0||locIndex>=loc.length){
    return null;
   }
   out.push(locIndex);
   src=srcItem;
   loc=loc[locIndex];
  }else{
   if(src!=null&&typeof src==='object'&&!Object.hasOwn(src,key)&&(loc==null||typeof loc!=='object'||!Object.hasOwn(loc,key)))return null;
   out.push(key);
   src=src!=null&&typeof src==='object'?src[key]:undefined;
   loc=loc!=null&&typeof loc==='object'?loc[key]:undefined;
  }
 }
 return out;
}
function hasIndependentLocaleEdit(draft,localeId,path,address=null){
 if(!draft?.local?.has?.(localeId))return false;
 const baseData=draft.base?.get?.(localeId)?.data;
 const currentData=draft.get?.(localeId)?.data;
 if(!baseData||!currentData)return true;
 if(address){
  const oldVal=resolveAddressValue(baseData,address);
  const curVal=resolveAddressValue(currentData,address);
  if(oldVal!==undefined||curVal!==undefined)return !same(oldVal,curVal);
 }
 if(!path||!path.length)return !same(contentData(baseData),contentData(currentData));
 return !same(getPath(baseData,path),getPath(currentData,path));
}
function outermostStructuralListPath(baseData,currentData,path){
 if(!Array.isArray(path)||!path.length||baseData==null||currentData==null)return null;
 let b=baseData,c=currentData;
 for(let i=0;i<path.length;i++){
  const key=path[i];
  if(typeof key==='number'){
   if(!Array.isArray(b)||!Array.isArray(c))return path.slice(0,i);
   if(b.length!==c.length)return path.slice(0,i);
   if(isKeyedList(b)&&isKeyedList(c)&&!b.every((item,idx)=>item._key===c[idx]?._key))return path.slice(0,i);
   if(isUniquePrimitiveList(b)&&isUniquePrimitiveList(c)&&!b.every((item,idx)=>item===c[idx]))return path.slice(0,i);
  }
  b=b?.[key];
  c=c?.[key];
 }
 return null;
}
function isIndependentLocaleManualEntry(draft,entry){
 const {proposal,field,address}=entry;
 if(!field?.present||typeof field.value!=='string')return false;
 if(!draft?.local?.has?.(proposal.id))return false;
 const baseTarget=draft.base?.get?.(proposal.id)?.data;
 const currentTarget=draft.get?.(proposal.id)?.data;
 if(!baseTarget||!currentTarget)return false;
 const prior=(baseTarget.translationEvidence?.fields??[]).find(f=>f.address===address);
 if(!prior||prior.status==='unreviewed')return false;
 if(prior.sourceFingerprint!==field.sourceFingerprint)return false;
 if(prior.targetFingerprint===field.targetFingerprint)return false;
 const oldTarget=resolveAddressValue(baseTarget,address);
 const currentVal=resolveAddressValue(currentTarget,address);
 return !same(oldTarget,currentVal);
}

const LOCALE_NAMES={en:'Englisch',nl:'Niederländisch'};
const humanize=value=>String(value).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]+/g,' ').replace(/^./,c=>c.toUpperCase());
const branchOf=(node,value)=>{if(!node?.options)return node;const key=node.discriminator;return (key&&node.options.find(o=>o.properties?.[key]?.value===value?.[key]))||node.options.find(o=>o.properties&&value&&typeof value==='object'&&Object.keys(value).every(k=>k in o.properties))||node.options[0];};
// Schema descriptions double as help text ("Lucide-Name in kebab-case, z. B. …"); a long one is no label.
const shortLabel=(node,key)=>{const raw=node?.['x-afe']?.label||node?.label;return raw&&raw!==key&&raw.length<=40&&!/[.:]\s/.test(raw)?raw:humanize(key);};
const itemName=value=>['headline','title','question','name','label'].map(k=>value?.[k]).find(v=>typeof v==='string'&&v.trim())?.replace(/[*_`]/g,'').replace(/\s*\n\s*/g,' ').trim();
const nameOf=value=>{const text=itemName(value);return text?` „${text.length>40?text.slice(0,39)+'…':text}“`:'';};
/** "Abschnitt 6 „Ablauf“ › Items Nr. 1 „Planung“ › Title" instead of sections.5.items.0.title. Labels come from the
 * schema, item names from the content itself. */
export function fieldTrail(description,data,path){
 const parts=[];let node=description,value=data,arrayName=null;
 for(const key of path){
  node=branchOf(node,value);
  if(typeof key==='number'){
   const list=node;value=value?.[key];node=list?.element??list?.items?.[key];
   parts.push((arrayName==='sections'&&parts.length===0?'Abschnitt ':shortLabel(list,arrayName??'Eintrag')+' Nr. ')+(key+1)+nameOf(value));
   arrayName=null;
  }else{
   const child=node?.properties?.[key];value=value?.[key];
   if(child?.kind==='array')arrayName=key;else{parts.push(shortLabel(child,key));arrayName=null;}
   node=child;
  }
 }
 if(arrayName!==null)parts.push(shortLabel(node,arrayName));
 return parts.join(' › ');
}
/** The compact trail of the review cards: "Startseiten-Hero › Kennzahlen „Shows“ › Wert". A section is named by its
 * type, a list item by its own name (its number only when it has none). */
export function shortFieldTrail(description,data,path){
 const parts=[];let node=description,value=data,arrayName=null;
 for(const key of path){
  node=branchOf(node,value);
  if(typeof key==='number'){
   const list=node;value=value?.[key];node=list?.element??list?.items?.[key];
   const branch=branchOf(node,value),name=itemName(value),short=name&&name.length>32?name.slice(0,31)+'…':name;
   if(arrayName==='sections'&&parts.length===0)parts.push(branch?.label?branch.label.replace(/\s*\([^)]*\)/g,'').trim():'Abschnitt '+(key+1));
   else parts.push(shortLabel(list,arrayName??'Eintrag')+(short?` „${short}“`:' '+(key+1)));
   arrayName=null;
  }else{
   const child=node?.properties?.[key];value=value?.[key];
   if(child?.kind==='array')arrayName=key;else{parts.push(shortLabel(child,key));arrayName=null;}
   node=child;
  }
 }
 if(arrayName!==null)parts.push(shortLabel(node,arrayName));
 return parts.join(' › ');
}

const TOKEN_SPLIT=/(\{\{[^{}]+\}\}|\s+)/;
/** Word-level diff of two German values (LCS over words, whitespace and {{tokens}}): [{type:'same'|'del'|'ins',text}]. */
export function inlineWordDiff(before,after){
 const a=String(before??'').split(TOKEN_SPLIT).filter(Boolean),b=String(after??'').split(TOKEN_SPLIT).filter(Boolean);
 if(a.length*b.length>250000)return [...a.length?[{type:'del',text:a.join('')}]:[],...b.length?[{type:'ins',text:b.join('')}]:[]];
 const n=a.length,m=b.length,lcs=Array.from({length:n+1},()=>new Uint16Array(m+1));
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)lcs[i][j]=a[i]===b[j]?lcs[i+1][j+1]+1:Math.max(lcs[i+1][j],lcs[i][j+1]);
 const out=[],push=(type,text)=>{const last=out.at(-1);if(last?.type===type)last.text+=text;else out.push({type,text});};
 let i=0,j=0;
 while(i<n||j<m){
  if(i<n&&j<m&&a[i]===b[j]){push('same',a[i]);i++;j++;}
  else if(i<n&&(j===m||lcs[i+1][j]>=lcs[i][j+1]))push('del',a[i++]);
  else push('ins',b[j++]);
 }
 return out;
}
const tokenIdentity=token=>token.startsWith('project.')?token.split('.').slice(0,3).join('.'):token;
const tokenSet=text=>new Set([...String(text??'').matchAll(/\{\{([^{}]+)\}\}/g)].map(match=>tokenIdentity(match[1])));
/** Placeholders a target must keep (same identities as the contract's token check). */
export function tokenProblems(source,target){
 const want=tokenSet(source),have=tokenSet(target);
 return {missing:[...want].filter(token=>!have.has(token)),extra:[...have].filter(token=>!want.has(token))};
}

const el=(tag,props={},...children)=>{const node=document.createElement(tag);for(const [key,value]of Object.entries(props))if(key==='class')node.className=value;else if(key==='text')node.textContent=value;else if(key==='html')node.innerHTML=value;else node.setAttribute(key,value);node.append(...children.filter(child=>child!=null&&child!==false));return node;};
/** Text with {{tokens}} as code chips. */
const withTokens=text=>String(text).split(/(\{\{[^{}]+\}\})/).filter(Boolean).map(part=>/^\{\{[^{}]+\}\}$/.test(part)?el('code',{class:'lr-token',text:part}):document.createTextNode(part));
// Zero-specificity defaults: the editor stylesheet (.dlg.locale-review, .lr-*) wins wherever it defines a rule.
const FALLBACK_CSS=`:where(.dlg.locale-review){width:min(760px,calc(100vw - 32px))}
:where(.locale-review .lr-list){display:grid;gap:12px}
:where(.locale-review .lr-card){display:grid;gap:8px;padding:12px 14px;border:1px solid var(--ui-line);border-radius:10px}
:where(.locale-review .lr-card-head){font-size:.8125rem;color:var(--ui-muted)}
:where(.locale-review .lr-source){display:flex;gap:8px;align-items:baseline;line-height:1.5;overflow-wrap:anywhere}
:where(.locale-review .lr-del){color:var(--ui-danger);text-decoration:line-through;background:var(--ui-danger-tint);padding:0 3px;border-radius:4px}
:where(.locale-review .lr-ins){text-decoration:none;background:var(--ui-warning-tint);padding:0 3px;border-radius:4px}
:where(.locale-review .lr-del + .lr-ins){margin-inline-start:4px}
:where(.locale-review .lr-token){font-size:.85em;padding:0 3px;border-radius:4px;background:var(--ui-field,rgba(127,127,127,.15))}
:where(.locale-review .lr-pill){font-size:.75rem;padding:1px 8px;border-radius:99px;border:1px solid var(--ui-line);color:var(--ui-muted);white-space:nowrap}
:where(.locale-review .lr-row){display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:start;padding:6px 0 6px 10px;border-left:3px solid var(--ui-warning)}
:where(.locale-review .lr-row.is-reviewed,.locale-review .lr-row.is-edited){border-left-color:var(--ui-success)}
:where(.locale-review .lr-locale){display:flex;gap:6px;align-items:center;font-size:.75rem;font-weight:600;padding-top:6px}
:where(.locale-review .lr-locale svg,.locale-review .lr-source svg){width:18px;height:13.5px;border-radius:2px}
:where(.locale-review .lr-row textarea){width:100%;resize:none;overflow:hidden;min-height:0}
:where(.locale-review .lr-actions){grid-column:2;display:flex;flex-wrap:wrap;gap:6px}
:where(.locale-review .lr-actions button){font-size:.75rem;padding:2px 8px;display:inline-flex;gap:4px;align-items:center}
:where(.locale-review .lr-actions svg){width:14px;height:14px}
:where(.locale-review .lr-warning){grid-column:2;color:var(--ui-danger);font-size:.8125rem;display:flex;gap:8px;align-items:center}
:where(.locale-review .lr-auto-note){font-size:.8125rem;color:var(--ui-success)}`;

const summaryOf=auto=>{const values=[...new Set(auto.map(entry=>entry.field.value))];return values.length===1?`„${values[0]}“`:`${new Set(auto.map(entry=>entry.proposal.source.id+entry.field.address)).size} sprachneutrale Werte`;};

const GROUP_LABELS={page:'Seiten',post:'Blog',project:'Referenzen',faq:'Häufige Fragen',person:'Team',customer:'Kunden',press:'Pressemedien','shared-list':'Gemeinsame Listen',site:'Website-Daten',package:'Pakete'};
const TECHNICAL_KEYS=new Set(['_key','translationSourceHash','translationContractVersion','translationEvidence','translationReview','legacyPath']);
const formatDraftValue=value=>{
 if(value==null)return '–';
 if(typeof value==='boolean')return value?'Ja':'Nein';
 if(Array.isArray(value))return value.length+(value.length===1?' Eintrag':' Einträge');
 if(typeof value==='object')return itemName(value)||value.src||'Eintrag';
 return String(value);
};
const isPlainObject=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&!(value instanceof Date);
const isKeyedList=list=>Array.isArray(list)&&list.length>0&&list.every(item=>isPlainObject(item)&&typeof item._key==='string');
const isUniquePrimitiveList=list=>Array.isArray(list)&&list.length>0&&list.every(item=>typeof item==='string'||typeof item==='number')&&new Set(list).size===list.length;
const isPrimitiveList=list=>Array.isArray(list)&&list.every(item=>typeof item==='string'||typeof item==='number');

function collectDraftDiffs(before,after,path=[],ctx={}){
 if(same(before,after))return [];
 const {record=null,records=[],resolveItemLabel=fallbackResolveItemLabel,structuralPath=null}=ctx;
 const out=[];
 if(Array.isArray(before)&&Array.isArray(after)){
  const listTargetPath=structuralPath??[...path];
  if(isKeyedList(before)&&isKeyedList(after)){
   const oldByKey=new Map(before.map((item,i)=>[item._key,{item,i}]));
   const newKeys=new Set(after.map(item=>item._key));
   const survivingBefore=before.filter(item=>newKeys.has(item._key)).map(item=>item._key);
   const survivingAfter=after.filter(item=>oldByKey.has(item._key)).map(item=>item._key);
   const structurallyChanged=before.length!==after.length||survivingBefore.length!==before.length||survivingBefore.some((key,i)=>key!==survivingAfter[i]);
   const cur=[...survivingBefore];
   for(let to=0;to<survivingAfter.length;to++){
    const key=survivingAfter[to],from=cur.indexOf(key);
    if(from!==to){
     cur.splice(to,0,cur.splice(from,1)[0]);
     const targetIndex=after.findIndex(item=>item._key===key);
     const oldIndex=oldByKey.get(key).i;
     out.push({path:[...path,targetIndex],targetPath:listTargetPath,kind:'moved',before:`Position ${oldIndex+1}`,after:`Position ${targetIndex+1}`});
    }
   }
   before.forEach((item,i)=>{if(!newKeys.has(item._key))out.push({path:[...path,i],targetPath:listTargetPath,kind:'removed',before:formatDraftValue(item),after:'–',useBefore:true});});
   const childCtx=structurallyChanged?{...ctx,structuralPath:listTargetPath}:ctx;
   after.forEach((item,i)=>{
    const prev=oldByKey.get(item._key);
    if(!prev)out.push({path:[...path,i],targetPath:listTargetPath,kind:'added',before:'–',after:formatDraftValue(item)});
    else out.push(...collectDraftDiffs(prev.item,item,[...path,i],childCtx));
   });
   return out;
  }
  if(isUniquePrimitiveList(before)&&isUniquePrimitiveList(after)){
   const labelFor=value=>typeof value==='string'?resolveItemLabel(record,path,value,records):String(value);
   if(before.length===after.length&&before.every(v=>after.includes(v))){
    const differing=[];
    for(let i=0;i<before.length;i++)if(before[i]!==after[i])differing.push(i);
    if(differing.length===2){
     const [i,j]=differing;
     const firstName=labelFor(before[i]),secondName=labelFor(before[j]);
     const summaryText=`${firstName} und ${secondName} getauscht`;
     return [{path:[...path],targetPath:listTargetPath,kind:'moved',before:'',after:summaryText,summaryText,swapped:[firstName,secondName],swapPositions:[i+1,j+1]}];
    }
    let singleMoved=null;
    for(const value of before){
     const from=before.indexOf(value),to=after.indexOf(value);
     if(from===to)continue;
     const bRest=before.filter(v=>v!==value),aRest=after.filter(v=>v!==value);
     if(bRest.every((v,idx)=>v===aRest[idx])){singleMoved={value,from,to};break;}
    }
    if(singleMoved){
     const movedName=labelFor(singleMoved.value);
     const summaryText=`${movedName} verschoben (Position ${singleMoved.from+1} → ${singleMoved.to+1})`;
     return [{path:[...path],targetPath:listTargetPath,kind:'moved',before:'',after:summaryText,summaryText}];
    }
    const summaryText='Reihenfolge geändert';
    return [{path:[...path],targetPath:listTargetPath,kind:'moved',before:'',after:summaryText,summaryText}];
   }
   const added=after.filter(v=>!before.includes(v));
   const removed=before.filter(v=>!after.includes(v));
   if(added.length===1&&removed.length===0&&before.every((v,idx)=>v===after.filter(x=>x!==added[0])[idx])){
    const name=labelFor(added[0]);
    return [{path:[...path],targetPath:listTargetPath,kind:'added',before:'–',after:name,summaryText:`Hinzugefügt: ${name}`}];
   }
   if(removed.length===1&&added.length===0&&after.every((v,idx)=>v===before.filter(x=>x!==removed[0])[idx])){
    const name=labelFor(removed[0]);
    return [{path:[...path],targetPath:listTargetPath,kind:'removed',before:name,after:'–',summaryText:`Entfernt: ${name}`}];
   }
   return [{path:[...path],targetPath:listTargetPath,kind:'changed',before:formatDraftValue(before),after:formatDraftValue(after)}];
  }
  if(isPrimitiveList(before)&&isPrimitiveList(after)){
   return [{path:[...path],targetPath:listTargetPath,kind:'changed',before:formatDraftValue(before),after:formatDraftValue(after)}];
  }
  if(before.length===after.length){
   for(let i=0;i<after.length;i++)out.push(...collectDraftDiffs(before[i],after[i],[...path,i],ctx));
   return out;
  }
  return [{path:[...path],targetPath:listTargetPath,kind:'changed',before:formatDraftValue(before),after:formatDraftValue(after)}];
 }
 if(isPlainObject(before)&&isPlainObject(after)){
  for(const key of new Set([...Object.keys(before),...Object.keys(after)])){
   if(TECHNICAL_KEYS.has(key))continue;
   out.push(...collectDraftDiffs(before[key],after[key],[...path,key],ctx));
  }
  return out;
 }
 return [{path:[...path],targetPath:structuralPath??[...path],kind:before===undefined?'added':after===undefined?'removed':'changed',before:formatDraftValue(before),after:formatDraftValue(after)}];
}

function relatedTargetsForSourcePath(draft,sourceRecord,targetPath){
 const relatedTargets=[],protectedTargets=[];
 if(!sourceRecord||!requiresTranslation(sourceRecord))return {relatedTargets,protectedTargets};
 for(const locale of locales){
  const localeId=sourceRecord.id.replace('/',`/${locale}/`);
  const localeRecord=draft.get?.(localeId)||draft.base?.get?.(localeId);
  if(!localeRecord)continue;
  const locPath=!targetPath.length?[]:mapSourcePathToLocale(sourceRecord.data,localeRecord.data,targetPath);
  if(!locPath)continue;
  if(hasIndependentLocaleEdit(draft,localeId,locPath)){
   protectedTargets.push({recordId:localeId,path:locPath,locale,manual:true});
  }else{
   relatedTargets.push({recordId:localeId,path:locPath,locale,derived:true});
  }
 }
 return {relatedTargets,protectedTargets};
}

/** Clean diff rows computed solely from the user's unmutated draft (never from unconfirmed EN/NL proposals). */
export function draftReviewRows(draft,records,recordShortLabel=(_recs,r)=>r?.title||r?.id||'',options={}){
 const resolveItemLabel=options?.resolveItemLabel||fallbackResolveItemLabel;
 const touched=[...new Set([...(draft.local?.keys?.()??[]),...(draft.created?.keys?.()??[]),...(draft.deleted??[])])];
 const rows=[];
 for(const id of touched){
  const saved=draft.base?.get?.(id),current=draft.get?.(id),record=current||saved;
  if(!record)continue;
  const type=record.type||String(id).split('/')[0];
  const group=GROUP_LABELS[type]||'Inhalte';
  const recLocale=localeOfId(id);
  const short=recordShortLabel(records,record);
  const displayShort=recLocale?`${short} · ${recLocale.toUpperCase()}`:short;
  if(!saved&&current){
   const {relatedTargets,protectedTargets}=relatedTargetsForSourcePath(draft,current,[]);
   rows.push({
    id,group,trail:displayShort,before:'',after:'Neu angelegt',kind:'added',
    target:{recordId:id,path:[]},relatedTargets,
    ...(protectedTargets.length?{protectedTargets}:{}),
    ...(recLocale?{locale:recLocale,independentLocaleEdit:true}:{}),
    resettable:true,translations:[],
   });
   continue;
  }
  if(saved&&!current){
   const {relatedTargets,protectedTargets}=relatedTargetsForSourcePath(draft,saved,[]);
   rows.push({
    id,group,trail:displayShort,before:displayShort,after:'Gelöscht',kind:'removed',
    target:{recordId:id,path:[]},relatedTargets,
    ...(protectedTargets.length?{protectedTargets}:{}),
    ...(recLocale?{locale:recLocale,independentLocaleEdit:true}:{}),
    resettable:true,translations:[],
   });
   continue;
  }
  const diffs=collectDraftDiffs(saved.data,current.data,[],{record:current,records,resolveItemLabel});
  for(const diff of diffs){
   const baseData=diff.useBefore?saved.data:current.data;
   const targetPath=diff.targetPath??diff.path;
   let fieldPath=shortFieldTrail(record.schema,baseData,diff.path);
   if(diff.labelSuffix)fieldPath=fieldPath.replace(/\s+\d+$/,` „${diff.labelSuffix}“`);
   const {relatedTargets,protectedTargets}=relatedTargetsForSourcePath(draft,current,targetPath);
   rows.push({
    id:id+'\n/'+diff.path.join('/'),
    group,
    trail:[displayShort,fieldPath].filter(Boolean).join(' › '),
    before:diff.before,
    after:diff.after,
    ...(diff.summaryText?{summaryText:diff.summaryText}:{}),
    ...(diff.swapped?{swapped:diff.swapped,swapPositions:diff.swapPositions}:{}),
    kind:diff.kind||'changed',
    target:{recordId:id,path:[...targetPath]},
    relatedTargets,
    ...(protectedTargets.length?{protectedTargets}:{}),
    ...(recLocale?{locale:recLocale,independentLocaleEdit:true}:{}),
    resettable:true,
    translations:[],
   });
  }
 }
 return rows;
}

const isUnchangedDeCard=card=>typeof card.oldDe==='string'&&card.oldDe===card.field.value&&card.rows.every(({proposal,field})=>{
 const current=field.path.reduce((v,k)=>v?.[k],proposal.data);
 return typeof current==='string'&&(current.trim().length>0||!card.field.value.trim());
});

async function tryAutoTranslateCards(cards,api){
 const jobs=[];
 for(const card of cards.values()){
  if(isUnchangedDeCard(card))continue;
  for(const row of card.rows){
   if(row.manualEdit)continue;
   jobs.push({card,row});
  }
 }
 if(!jobs.length)return {ok:true,values:new Map()};
 if(typeof api!=='function')return {ok:false};
 const status=await api('/editor/api/translation').catch(()=>({available:false}));
 if(!status?.available)return {ok:false};
 const values=new Map();
 for(let i=0;i<jobs.length;i+=32){
  const chunk=jobs.slice(i,i+32);
  const items=chunk.map(({card,row},k)=>({id:String(i+k),locale:row.locale,text:card.field.value,markdown:true}));
  const answer=await api('/editor/api/translate-batch',{source:'de',items}).catch(()=>null);
  if(!answer?.results)return {ok:false};
  for(let k=0;k<chunk.length;k++){
   const {card,row}=chunk[k],result=answer.results.find(r=>r.id===items[k].id&&r.locale===row.locale);
   if(!result?.text||(!result.text.trim()&&card.field.value.trim()))return {ok:false};
   const {missing,extra}=tokenProblems(card.field.value,result.text);
   if(missing.length||extra.length)return {ok:false};
   values.set(row,result.text);
  }
 }
 return {ok:true,values};
}

function resolveCardTarget(draft,card){
 const baseSource=draft.base?.get?.(card.source.id)?.data;
 const currentSource=card.source.data;
 const fieldPath=[...card.field.path];
 const deChanged=!same(card.oldDe,card.field.value);
 if(deChanged){
  const structuralAncestor=outermostStructuralListPath(baseSource,currentSource,fieldPath);
  return {target:{recordId:card.source.id,path:structuralAncestor??fieldPath},resettable:true,usesMediaDep:false};
 }
 // Unchanged DE field (e.g. image src changed → image alt review): target the actually mutated media dependency path if present.
 for(const dep of card.field.dependencies||[]){
  if(dep?.owner!=='media-content'||typeof dep.address!=='string')continue;
  const depPath=resolveAddressPath(currentSource,dep.address);
  if(!depPath)continue;
  if(!same(getPath(baseSource,depPath),getPath(currentSource,depPath))){
   const structuralAncestor=outermostStructuralListPath(baseSource,currentSource,depPath);
   return {target:{recordId:card.source.id,path:structuralAncestor??depPath},resettable:true,usesMediaDep:true};
  }
 }
 // Pure external-dependency review proposal with no local draft mutation on this record: never a resettable focus.
 return {target:{recordId:card.source.id,path:fieldPath},resettable:false,usesMediaDep:false};
}

export async function reviewLocales({draft,api,onInteractive,openChangeReviewDialog,autoAccept=false}){
 const proposals=localeProposals(draft);
 const openReview=openChangeReviewDialog||api?.openChangeReviewDialog;
 const records=draft.records();
 const toastFor=currentPlan=>currentPlan?.auto?.length?{toastSuffix:` · ${summaryOf(currentPlan.auto)} auch in EN & NL übernommen`}:undefined;

 if(!proposals.length){
  if(autoAccept||typeof openReview!=='function')return;
  const {recordShortLabel,resolveItemLabel}=await import('./browser-site.mjs');
  const reviewRows=draftReviewRows(draft,records,recordShortLabel,{resolveItemLabel});
  if(!reviewRows.length)return;
  onInteractive?.(true);
  let result;
  try{
   result=await openReview({rows:reviewRows,source:'de',title:'Änderungen prüfen',autoCount:0});
  }finally{
   onInteractive?.(false);
  }
  if(!result||result.cancel)return {cancel:true};
  if(!hasDraftChanges(draft))return {cancel:true};
  const freshProposals=localeProposals(draft);
  if(freshProposals.length){
   const freshPlan=partitionReview(draft,freshProposals);
   applyAutoSync(freshPlan);
   applyLocaleProposals(draft,freshProposals,{reviewed:freshPlan.manual.length>0});
   return toastFor(freshPlan);
  }
  return;
 }

 const plan=partitionReview(draft,proposals);applyAutoSync(plan);
 const autoCount=new Set(plan.auto.map(entry=>entry.proposal.source.id+entry.field.address)).size;
 if(!plan.manual.length){
  if(autoAccept||typeof openReview!=='function'){applyLocaleProposals(draft,proposals);return toastFor(plan);}
  const {recordShortLabel,resolveItemLabel}=await import('./browser-site.mjs');
  const reviewRows=draftReviewRows(draft,records,recordShortLabel,{resolveItemLabel,proposals});
  if(!reviewRows.length){applyLocaleProposals(draft,proposals);return toastFor(plan);}
  onInteractive?.(true);
  let result;
  try{
   result=await openReview({rows:reviewRows,source:'de',title:'Änderungen prüfen',autoCount});
  }finally{
   onInteractive?.(false);
  }
  if(!result||result.cancel)return {cancel:true};
  if(!hasDraftChanges(draft))return {cancel:true};
  // Always recompute freshly after dialog confirmation so rows reset inside the dialog are never projected.
  const freshProposals=localeProposals(draft);
  if(!freshProposals.length)return;
  const freshPlan=partitionReview(draft,freshProposals);
  applyAutoSync(freshPlan);
  applyLocaleProposals(draft,freshProposals,{reviewed:freshPlan.manual.length>0});
  return toastFor(freshPlan);
 }

 // Split manual review entries into DE-driven translation cards and independent manual EN/NL edits.
 const cards=new Map();
 const independentEntries=[];
 for(const entry of plan.manual){
  const {proposal,field}=entry;if(!field?.present||typeof field.value!=='string')continue;
  if(isIndependentLocaleManualEntry(draft,entry)){
   independentEntries.push(entry);
   continue;
  }
  const key=proposal.source.id+'\n'+field.address;
  const baseTarget=draft.base?.get?.(proposal.id)?.data;
  const currentTarget=draft.get?.(proposal.id)?.data;
  const baseTargetVal=resolveAddressValue(baseTarget,field.address);
  const currentTargetVal=resolveAddressValue(currentTarget,field.address)??getPath(proposal.data,field.path);
  const manualEdit=hasIndependentLocaleEdit(draft,proposal.id,field.path,field.address);
  if(!cards.has(key))cards.set(key,{source:proposal.source,field,oldDe:entry.oldDe,rows:[]});
  cards.get(key).rows.push({proposal,field,locale:proposal.locale,manualEdit,baseTargetVal,currentTargetVal});
 }
 if(autoAccept){
  const auto=await tryAutoTranslateCards(cards,api);
  if(auto.ok){
   for(const [row,text]of auto.values.entries())set(row.proposal.data,row.field.path,text);
   applyLocaleProposals(draft,proposals,{reviewed:true});
   return toastFor(plan);
  }
 }
 if(typeof openReview==='function'){
  const {recordShortLabel,resolveItemLabel}=await import('./browser-site.mjs');
  const reviewRows=[];
  const coveredTargets=new Set();
  const rowSnapshots=new Map();

  for(const [key,card]of cards.entries()){
   const record=records.find(r=>r.id===card.source.id)||card.source;
   const type=record.type||String(record.id||'').split('/')[0];
   const trail=[recordShortLabel(records,record),shortFieldTrail(card.source.schema,card.source.data,card.field.path)].filter(Boolean).join(' › ');
   const unchangedDe=isUnchangedDeCard(card);
   const {target,resettable,usesMediaDep}=resolveCardTarget(draft,card);
   const relatedTargets=[],protectedTargets=[];
   for(const row of card.rows){
    const {proposal,field,locale}=row;
    const currentLocData=draft.get?.(proposal.id)?.data;
    const locPath=usesMediaDep||!same(target.path,card.field.path)
     ?(mapSourcePathToLocale(card.source.data,currentLocData,target.path)??[...target.path])
     :(resolveAddressPath(currentLocData,field.address)??[...field.path]);
    const isProtected=usesMediaDep||!same(target.path,card.field.path)
     ?hasIndependentLocaleEdit(draft,proposal.id,locPath)
     :row.manualEdit;
    const descriptor={recordId:proposal.id,path:locPath,locale,address:field.address};
    if(isProtected){
     protectedTargets.push({...descriptor,manual:true});
     coveredTargets.add(targetKey(descriptor));
    }else{
     relatedTargets.push({...descriptor,derived:true});
    }
   }
   coveredTargets.add(targetKey(target));
   coveredTargets.add(targetKey({recordId:card.source.id,path:card.field.path}));
   const rowObj={
    id:key,
    group:GROUP_LABELS[type]||'Inhalte',
    trail,
    before:typeof card.oldDe==='string'?card.oldDe:'',
    after:card.field.value,
    kind:card.oldDe===undefined?'added':'changed',
    address:card.field.address,
    ...(usesMediaDep?{fieldPath:[...card.field.path]}:{}),
    target,
    relatedTargets,
    ...(protectedTargets.length?{protectedTargets}:{}),
    resettable,
    // Never pass unchanged DE cards for auto-translation overwrite; existing EN/NL translations stay intact and get confirmed.
    translations:unchangedDe?[]:card.rows.map(({proposal,field,locale,manualEdit,baseTargetVal,currentTargetVal})=>({
     locale,
     recordId:proposal.id,
     sourceId:proposal.source.id,
     address:field.address,
     sourceFingerprint:field.sourceFingerprint,
     before:manualEdit?(baseTargetVal??''):(currentTargetVal??''),
     ...(manualEdit?{text:currentTargetVal??''}:{}),
     markdown:true,
     _proposal:proposal,
     _path:[...field.path],
    })),
   };
   rowSnapshots.set(key,{kind:'card',sourceId:card.source.id,address:card.field.address,sourceFingerprint:card.field.sourceFingerprint});
   reviewRows.push(rowObj);
  }

  for(const entry of independentEntries){
   const {proposal,field,address}=entry;
   const localeRecord=draft.get?.(proposal.id)||records.find(r=>r.id===proposal.id)||proposal.source;
   const baseTarget=draft.base?.get?.(proposal.id)?.data;
   const oldTarget=resolveAddressValue(baseTarget,address);
   const currentTarget=resolveAddressValue(localeRecord.data,address);
   const locPath=resolveAddressPath(localeRecord.data,address)??[...field.path];
   const type=localeRecord.type||String(proposal.id).split('/')[0];
   const short=recordShortLabel(records,localeRecord);
   const fieldTrailText=shortFieldTrail(localeRecord.schema,localeRecord.data,locPath);
   const id=`${proposal.id}\n${address}`;
   const target={recordId:proposal.id,path:locPath};
   coveredTargets.add(targetKey(target));
   rowSnapshots.set(id,{kind:'independent',recordId:proposal.id,address,sourceFingerprint:field.sourceFingerprint,targetFingerprint:field.targetFingerprint});
   reviewRows.push({
    id,
    group:GROUP_LABELS[type]||'Inhalte',
    locale:proposal.locale,
    independentLocaleEdit:true,
    trail:[`${short} · ${proposal.locale.toUpperCase()}`,fieldTrailText].filter(Boolean).join(' › '),
    before:typeof oldTarget==='string'?oldTarget:'',
    after:typeof currentTarget==='string'?currentTarget:'',
    kind:'changed',
    address,
    target,
    relatedTargets:[],
    resettable:true,
    translations:[],
   });
  }

  for(const extra of draftReviewRows(draft,records,recordShortLabel,{resolveItemLabel,proposals})){
   if(!coveredTargets.has(targetKey(extra.target)))reviewRows.push(extra);
  }

  const validate=(text,row)=>{
   const {missing,extra}=tokenProblems(row.after,text);
   if(missing.length)return 'Platzhalter fehlt: '+missing.map(t=>`{{${t}}}`).join(', ');
   if(extra.length)return 'Unbekannter Platzhalter: '+extra.map(t=>`{{${t}}}`).join(', ');
   return null;
  };
  onInteractive?.(true);
  let result;
  try{
   result=await openReview({rows:reviewRows,source:'de',title:'Änderungen & Übersetzungen prüfen',autoCount,validate});
  }finally{
   onInteractive?.(false);
  }
  if(!result||result.cancel)return {cancel:true};
  if(!hasDraftChanges(draft))return {cancel:true};

  // Preserve confirmed manual/suggested translations keyed by (recordId, address) with sourceFingerprint check.
  const confirmedRows=result.rows||reviewRows;
  const confirmedTranslations=new Map();
  const confirmedCards=new Map();
  const confirmedIndependent=new Map();
  for(const row of confirmedRows){
   const snap=rowSnapshots.get(row.id);
   if(snap?.kind==='card')confirmedCards.set(`${snap.sourceId}\n${snap.address}`,snap.sourceFingerprint);
   else if(snap?.kind==='independent')confirmedIndependent.set(`${snap.recordId}\n${snap.address}`,snap.targetFingerprint);
   for(const tr of row.translations||[]){
    const recId=tr.recordId||tr._proposal?.id;
    const addr=tr.address||row.address;
    const text=typeof tr.text==='string'?tr.text:tr.before;
    if(recId&&addr&&typeof text==='string'){
     confirmedTranslations.set(`${recId}\n${addr}`,{text,sourceFingerprint:tr.sourceFingerprint??snap?.sourceFingerprint});
    }
   }
  }

  // Always recompute proposals and partition freshly from the current draft so reset rows never get re-projected!
  const freshProposals=localeProposals(draft);
  if(!freshProposals.length)return;
  const freshPlan=partitionReview(draft,freshProposals);
  applyAutoSync(freshPlan);
  const approvedManual=new Map();
  for(const entry of freshPlan.manual){
   const trKey=`${entry.proposal.id}\n${entry.address}`;
   const cardKey=`${entry.proposal.source.id}\n${entry.address}`;
   const confirmedTr=confirmedTranslations.get(trKey);
   const confirmedCardFp=confirmedCards.get(cardKey);
   const confirmedIndFp=confirmedIndependent.get(trKey);
   const matchesTr=!!confirmedTr&&(!confirmedTr.sourceFingerprint||confirmedTr.sourceFingerprint===entry.field.sourceFingerprint);
   const matchesCard=!!confirmedCardFp&&confirmedCardFp===entry.field.sourceFingerprint;
   const matchesInd=!!confirmedIndFp&&confirmedIndFp===entry.field.targetFingerprint;
   const isDirectManual=isIndependentLocaleManualEntry(draft,entry);
   if(matchesTr){
    set(entry.proposal.data,entry.field.path,confirmedTr.text);
   }
   if(matchesTr||matchesCard||matchesInd||isDirectManual){
    if(!approvedManual.has(entry.proposal))approvedManual.set(entry.proposal,[]);
    approvedManual.get(entry.proposal).push(entry.address);
   }
  }
  for(const proposal of freshProposals){
   if(proposal.manual)proposal.manual=approvedManual.get(proposal)??[];
  }
  applyLocaleProposals(draft,freshProposals,{reviewed:freshPlan.manual.length>0});
  return toastFor(freshPlan);
 }
 if(!cards.size){applyLocaleProposals(draft,proposals,{reviewed:true});return toastFor(plan);}
 const [status,{flags},{ui},{recordShortLabel}]=await Promise.all([
  api?api('/editor/api/translation').catch(()=>({available:false})):{available:false},
  import('/editor/flags.mjs').catch(()=>({flags:{}})),import('/editor/ui-icons.mjs').catch(()=>({ui:{}})),import('./browser-site.mjs'),
 ]);
 const accepted=await new Promise(resolve=>{
  const title='Übersetzungen prüfen';
  const dialog=el('dialog',{class:'editor-ui dlg locale-review','aria-labelledby':'lr-title'}),form=el('form',{method:'dialog'});form.style.cssText='display:contents';
  const intro=el('p',{class:'note',text:`${cards.size===1?'Ein Feld hängt':'Es hängen '+cards.size+' Felder'} an Deiner Änderung. „Geprüft speichern“ bestätigt genau ${cards.size===1?'diesen Stand':'diese Stände'}.`});
  const list=el('div',{class:'lr-list'}),body=el('div',{class:'dlg-body'},el('style',{text:FALLBACK_CSS}),intro);
  if(autoCount)body.append(el('p',{class:'lr-auto-note',role:'status',text:`✓ ${autoCount===1?'1 sprachneutraler Wert':autoCount+' sprachneutrale Werte'} automatisch übernommen`}));
  body.append(list);
  const icon=name=>ui[name]?el('span',{class:'lr-icon',html:ui[name]}):null;
  const button=(label,iconName,extra={})=>el('button',{type:'button',class:'secondary',...extra},icon(iconName),el('span',{text:label}));
  const inputs=[],checks=[];
  for(const card of cards.values()){
   const record=records.find(r=>r.id===card.source.id)||card.source;
   const trail=[recordShortLabel(records,record),shortFieldTrail(card.source.schema,card.source.data,card.field.path)].filter(Boolean).join(' › ');
   const changed=typeof card.oldDe==='string'&&card.oldDe!==card.field.value;
   const german=el('span',{class:'lr-text',lang:'de'});
   if(changed)for(const part of inlineWordDiff(card.oldDe,card.field.value))german.append(part.type==='same'?el('span',{},...withTokens(part.text)):el(part.type==='del'?'del':'ins',{class:part.type==='del'?'lr-del':'lr-ins'},...withTokens(part.text)));
   else german.append(...withTokens(card.field.value));
   const source=el('div',{class:'lr-source'},flags.de?el('span',{class:'lr-flag',html:flags.de,'data-afe-tooltip':'Deutsch','aria-label':'Deutsch'}):el('span',{class:'lr-flag',text:'DE'}),german,
    card.oldDe===undefined?el('span',{class:'lr-pill',text:'Neu'}):!changed?el('span',{class:'lr-pill',text:'Bild / Referenz geändert'}):null);
   const element=el('section',{class:'lr-card','aria-label':trail},el('div',{class:'lr-card-head',text:trail}),source);
   for(const row of card.rows){
    const {proposal,field,locale}=row,name=LOCALE_NAMES[locale]||locale.toUpperCase();
    const initial=field.path.reduce((v,k)=>v?.[k],proposal.data)??'';
    const input=el('textarea',{class:'autogrow',rows:'1',lang:locale,'aria-label':`${trail} (${name})`});input.value=initial;
    const line=el('div',{class:'lr-row is-pending'});
    const fit=()=>{input.style.height='auto';input.style.height=input.scrollHeight+'px';};
    const adopt=button('Übernehmen','copy',{'data-afe-tooltip':'Deutschen Text übernehmen'}),keep=button('Gleich lassen','check',{'data-afe-tooltip':'Übersetzung ist geprüft'}),reset=button('Zurücksetzen','rotate-ccw');reset.hidden=true;
    const suggest=status?.available?button('Vorschlag','sparkles',{'data-afe-tooltip':'Übersetzung vorschlagen'}):null;
    const warning=el('div',{class:'lr-warning',role:'alert'});warning.hidden=true;
    let reviewed=false;
    const sync=()=>{
     set(proposal.data,field.path,input.value);
     const edited=input.value!==initial;reset.hidden=!edited;
     line.classList.toggle('is-edited',edited);line.classList.toggle('is-reviewed',!edited&&reviewed);line.classList.toggle('is-pending',!edited&&!reviewed);
     const {missing,extra}=tokenProblems(field.value,input.value);warning.replaceChildren();warning.hidden=!missing.length&&!extra.length;
     if(missing.length){const insert=el('button',{type:'button',class:'secondary',text:'+ Einfügen'});insert.onclick=()=>{input.value=(input.value.trimEnd()+' '+missing.map(t=>`{{${t}}}`).join(' ')).trim();sync();fit();input.focus();};warning.append(el('span',{text:'Platzhalter fehlt: '}),...missing.map(t=>el('code',{class:'lr-token',text:`{{${t}}}`})),insert);}
     else if(extra.length)warning.append(el('span',{text:'Unbekannter Platzhalter: '}),...extra.map(t=>el('code',{class:'lr-token',text:`{{${t}}}`})));
     input.setAttribute('aria-invalid',String(!warning.hidden));
    };
    input.addEventListener('input',()=>{sync();fit();});
    adopt.onclick=()=>{input.value=field.value;sync();fit();input.focus();};
    keep.onclick=()=>{reviewed=true;sync();};
    reset.onclick=()=>{input.value=initial;sync();fit();input.focus();};
    if(suggest)suggest.onclick=async()=>{suggest.disabled=true;try{const result=await api('/editor/api/translate',{text:field.value,locale,markdown:true});input.value=result.text;sync();fit();input.focus();}catch(error){warning.hidden=false;warning.replaceChildren(el('span',{text:error.message}));}finally{suggest.disabled=false;}};
    line.append(el('span',{class:'lr-locale','data-afe-tooltip':name,'aria-label':name},flags[locale]?el('span',{class:'lr-flag',html:flags[locale]}):null,el('span',{text:locale.toUpperCase()})),input,
     el('div',{class:'lr-actions'},adopt,keep,reset,suggest),warning);
    element.append(line);inputs.push({input,fit});checks.push({input,warning,sync});
   }
   list.append(element);
  }
  const cancel=el('button',{type:'button',class:'secondary',text:'Zurück zum Bearbeiten'});cancel.onclick=()=>dialog.close();
  const save=el('button',{type:'submit',class:'primary',text:'Geprüft speichern','data-afe-tooltip':'Geprüft speichern','data-afe-shortcut':'⌘↵'});
  form.append(el('div',{class:'dlg-head'},el('h2',{id:'lr-title',text:title})),body,el('div',{class:'dlg-foot'},cancel,save));dialog.append(form);
  let accepted=false;
  form.onsubmit=event=>{
   checks.forEach(check=>check.sync());
   const broken=checks.find(check=>!check.warning.hidden&&check.input.getAttribute('aria-invalid')==='true');
   if(broken){event.preventDefault();broken.input.focus();return;}
   accepted=true;
  };
  dialog.addEventListener('keydown',event=>{if(event.key==='Enter'&&(event.metaKey||event.ctrlKey)){event.preventDefault();form.requestSubmit(save);}});
  dialog.onclose=()=>{onInteractive?.(false);dialog.remove();resolve(accepted);};
  document.body.append(dialog);onInteractive?.(true);dialog.showModal();
  inputs.forEach(({fit})=>fit());checks.forEach(check=>check.sync());inputs[0]?.input.focus();
 });
 if(!accepted)return {cancel:true};
 applyLocaleProposals(draft,proposals,{reviewed:true});
 return toast;
}

/** The package routes inspector list insertion/duplication through siteChange. */
export function keyedListChange(id,path,value,{draft}){
 if(!isSource(id)||!value||typeof value!=='object')return false;
 const current=path.reduce((v,k)=>v?.[k],draft.get(id).data),next=structuredClone(value);let keyed=false;
 const prepare=(before,after)=>{
  if(Array.isArray(after)){
   const old=new Map((Array.isArray(before)?before:[]).filter(v=>v?._key).map(v=>[v._key,v])),seen=new Set();
   for(const item of after){
    if(item&&typeof item==='object'&&'_key' in item){keyed=true;const original=old.get(item._key);if(!original||seen.has(item._key)){renewKeys(item);}else prepare(original,item);seen.add(item._key);}
    else prepare(undefined,item);
   }
  }else if(after&&typeof after==='object')for(const [key,child]of Object.entries(after))prepare(before?.[key],child);
 };prepare(current,next);if(!keyed)return false;draft.set(id,path,next);return true;
}
