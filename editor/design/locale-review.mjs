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

const LOCALE_NAMES={en:'Englisch',nl:'Niederländisch'};
const humanize=value=>String(value).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]+/g,' ').replace(/^./,c=>c.toUpperCase());
const branchOf=(node,value)=>{if(!node?.options)return node;const key=node.discriminator;return (key&&node.options.find(o=>o.properties?.[key]?.value===value?.[key]))||node.options.find(o=>o.properties&&value&&typeof value==='object'&&Object.keys(value).every(k=>k in o.properties))||node.options[0];};
// Schema descriptions double as help text ("Lucide-Name in kebab-case, z. B. …"); a long one is no label.
const shortLabel=(node,key)=>node?.label&&node.label!==key&&node.label.length<=40&&!/[.:]\s/.test(node.label)?node.label:humanize(key);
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
  }else{
   const child=node?.properties?.[key];value=value?.[key];
   if(child?.kind==='array')arrayName=key;else parts.push(shortLabel(child,key));
   node=child;
  }
 }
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
  }else{
   const child=node?.properties?.[key];value=value?.[key];
   if(child?.kind==='array')arrayName=key;else parts.push(shortLabel(child,key));
   node=child;
  }
 }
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

const GROUP_LABELS={page:'Seiten',post:'Blog',project:'Referenzen',faq:'Häufige Fragen',person:'Team',customer:'Kunden',site:'Website-Daten',package:'Pakete'};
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

function collectDraftDiffs(before,after,path=[]){
 if(same(before,after))return [];
 const out=[];
 if(Array.isArray(before)&&Array.isArray(after)){
  if(isKeyedList(before)&&isKeyedList(after)){
   const oldByKey=new Map(before.map((item,i)=>[item._key,{item,i}]));
   const newKeys=new Set(after.map(item=>item._key));
   const survivingBefore=before.filter(item=>newKeys.has(item._key)).map(item=>item._key);
   const survivingAfter=after.filter(item=>oldByKey.has(item._key)).map(item=>item._key);
   const cur=[...survivingBefore];
   for(let to=0;to<survivingAfter.length;to++){
    const key=survivingAfter[to],from=cur.indexOf(key);
    if(from!==to){
     cur.splice(to,0,cur.splice(from,1)[0]);
     const targetIndex=after.findIndex(item=>item._key===key);
     const oldIndex=oldByKey.get(key).i;
     out.push({path:[...path,targetIndex],before:`Position ${oldIndex+1}`,after:`Position ${targetIndex+1}`});
    }
   }
   before.forEach((item,i)=>{if(!newKeys.has(item._key))out.push({path:[...path,i],before:formatDraftValue(item),after:'–',useBefore:true});});
   after.forEach((item,i)=>{
    const prev=oldByKey.get(item._key);
    if(!prev)out.push({path:[...path,i],before:'–',after:formatDraftValue(item)});
    else out.push(...collectDraftDiffs(prev.item,item,[...path,i]));
   });
   return out;
  }
  if(isUniquePrimitiveList(before)&&isUniquePrimitiveList(after)&&before.length===after.length&&before.every(v=>after.includes(v))){
   const cur=[...before];
   for(let to=0;to<after.length;to++){
    const value=after[to],from=cur.indexOf(value);
    if(from!==to){
     cur.splice(to,0,cur.splice(from,1)[0]);
     out.push({path:[...path,to],labelSuffix:String(value),before:`Position ${before.indexOf(value)+1}`,after:`Position ${to+1}`});
    }
   }
   return out;
  }
  if(before.length===after.length){
   for(let i=0;i<after.length;i++)out.push(...collectDraftDiffs(before[i],after[i],[...path,i]));
   return out;
  }
  return [{path,before:formatDraftValue(before),after:formatDraftValue(after)}];
 }
 if(isPlainObject(before)&&isPlainObject(after)){
  for(const key of new Set([...Object.keys(before),...Object.keys(after)])){
   if(TECHNICAL_KEYS.has(key))continue;
   out.push(...collectDraftDiffs(before[key],after[key],[...path,key]));
  }
  return out;
 }
 return [{path,before:formatDraftValue(before),after:formatDraftValue(after)}];
}

/** Clean diff rows computed solely from the user's unmutated draft (never from unconfirmed EN/NL proposals). */
export function draftReviewRows(draft,records,recordShortLabel){
 const touched=[...new Set([...(draft.local?.keys?.()??[]),...(draft.created?.keys?.()??[]),...(draft.deleted??[])])];
 const rows=[];
 for(const id of touched){
  const saved=draft.base?.get?.(id),current=draft.get?.(id),record=current||saved;
  if(!record)continue;
  const type=record.type||String(id).split('/')[0];
  const group=GROUP_LABELS[type]||'Inhalte';
  const short=recordShortLabel(records,record);
  if(!saved&&current){rows.push({id,group,trail:short,before:'',after:'Neu angelegt',translations:[]});continue;}
  if(saved&&!current){rows.push({id,group,trail:short,before:short,after:'Gelöscht',translations:[]});continue;}
  const diffs=collectDraftDiffs(saved.data,current.data);
  for(const diff of diffs){
   const baseData=diff.useBefore?saved.data:current.data;
   let fieldPath=shortFieldTrail(record.schema,baseData,diff.path);
   if(diff.labelSuffix)fieldPath=fieldPath.replace(/\s+\d+$/,` „${diff.labelSuffix}“`);
   rows.push({
    id:id+'\n/'+diff.path.join('/'),
    group,
    trail:[short,fieldPath].filter(Boolean).join(' › '),
    before:diff.before,
    after:diff.after,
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
  for(const row of card.rows)jobs.push({card,row});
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

export async function reviewLocales({draft,api,onInteractive,openChangeReviewDialog,autoAccept=false}){
 const proposals=localeProposals(draft);
 if(!proposals.length)return;
 const plan=partitionReview(draft,proposals);applyAutoSync(plan);
 const autoCount=new Set(plan.auto.map(entry=>entry.proposal.source.id+entry.field.address)).size;
 const toast=plan.auto.length?{toastSuffix:` · ${summaryOf(plan.auto)} auch in EN & NL übernommen`}:undefined;
 const openReview=openChangeReviewDialog||api?.openChangeReviewDialog;
 const records=draft.records();
 if(!plan.manual.length){
  if(autoAccept||typeof openReview!=='function'){applyLocaleProposals(draft,proposals);return toast;}
  const {recordShortLabel}=await import('./browser-site.mjs');
  const reviewRows=draftReviewRows(draft,records,recordShortLabel);
  if(!reviewRows.length){applyLocaleProposals(draft,proposals);return toast;}
  onInteractive?.(true);
  let result;
  try{
   result=await openReview({rows:reviewRows,source:'de',title:'Änderungen prüfen',autoCount});
  }finally{
   onInteractive?.(false);
  }
  if(!result||result.cancel)return {cancel:true};
  applyLocaleProposals(draft,proposals);
  return toast;
 }
 // Field first: one card per German field, the German change once, EN and NL directly underneath.
 const cards=new Map();
 for(const entry of plan.manual){
  const {proposal,field}=entry;if(!field?.present||typeof field.value!=='string')continue;
  const key=proposal.source.id+'\n'+field.address;
  if(!cards.has(key))cards.set(key,{source:proposal.source,field,oldDe:entry.oldDe,rows:[]});
  cards.get(key).rows.push({proposal,field,locale:proposal.locale});
 }
 if(autoAccept){
  const auto=await tryAutoTranslateCards(cards,api);
  if(auto.ok){
   for(const [row,text]of auto.values.entries())set(row.proposal.data,row.field.path,text);
   applyLocaleProposals(draft,proposals,{reviewed:true});
   return toast;
  }
 }
 if(typeof openReview==='function'){
  const {recordShortLabel}=await import('./browser-site.mjs');
  const reviewRows=[];
  for(const [key,card]of cards.entries()){
   const record=records.find(r=>r.id===card.source.id)||card.source;
   const type=record.type||String(record.id||'').split('/')[0];
   const trail=[recordShortLabel(records,record),shortFieldTrail(card.source.schema,card.source.data,card.field.path)].filter(Boolean).join(' › ');
   const unchangedDe=isUnchangedDeCard(card);
   reviewRows.push({
    id:key,
    group:GROUP_LABELS[type]||'Inhalte',
    trail,
    before:typeof card.oldDe==='string'?card.oldDe:'',
    after:card.field.value,
    // Never pass unchanged DE cards for auto-translation overwrite; existing EN/NL translations stay intact and get confirmed.
    translations:unchangedDe?[]:card.rows.map(({proposal,field,locale})=>({
     locale,
     before:field.path.reduce((v,k)=>v?.[k],proposal.data)??'',
     markdown:true,
     _proposal:proposal,
     _path:field.path,
    })),
   });
  }
  if(!reviewRows.length)reviewRows.push(...draftReviewRows(draft,records,recordShortLabel));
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
  for(const row of result.rows||reviewRows){
   for(const tr of row.translations||[]){
    if(tr._proposal&&tr._path)set(tr._proposal.data,tr._path,typeof tr.text==='string'?tr.text:tr.before);
   }
  }
  applyLocaleProposals(draft,proposals,{reviewed:true});
  return toast;
 }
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
