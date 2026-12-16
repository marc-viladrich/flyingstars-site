import {project} from '../../src/i18n/contract.mjs';
import {seedTranslation,dependenciesFromRecords,requiresTranslation,isSource,prepareLocale,contentData,stamp,approvalFor} from '../../src/i18n/transaction.mjs';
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
/** Review planning has no side effects. Cancel, suggestions and preview cannot approve fields. */
export function localeProposals(draft){
 const records=draft.records(),dependencies=dependenciesFromRecords(records),proposals=[];
 // Only the language families of local edits need a projection, unless a shared owner (contact, facts, ui, people,
 // project sources) changed or records were created/deleted: then every translated record may be affected.
 const touched=[...draft.local.keys(),...(draft.created?.keys?.()??[])],structural=!!(draft.created?.size||draft.deleted?.size);
 const everything=structural||touched.some(id=>/^(site|package|person)\//.test(id)||/^project\/[^/]+$/.test(id));
 const families=new Set(touched.map(sourceId));
 for(const source of records.filter(requiresTranslation)){
  if(!everything&&!families.has(source.id))continue;
  for(const locale of locales){
   const id=source.id.replace('/',`/${locale}/`),target=draft.get(id);if(!target)throw Error('Sprachfassung fehlt: '+id);
   const {result,needed}=prepareLocale(source.schema,source.data,target.data,locale,dependencies);
   const projected={...stamp(result),translationSourceHash:target.data.translationSourceHash,translationContractVersion:target.data.translationContractVersion,translationEvidence:target.data.translationEvidence};
   // Stamps remain server-owned; only content and an explicit approval command enter the request.
   if(draft.local.has(source.id)||draft.local.has(id)||needed.length||!same(contentData(target.data),result.projection))proposals.push({id,data:projected,result,needed,source,schema:source.schema,locale});
  }
 }
 return proposals;
}
export function applyLocaleProposals(draft,proposals,{reviewed=false}={}){
 const dependencies=dependenciesFromRecords(draft.records());
 draft.group(()=>{for(const proposal of proposals){
  const result=project(proposal.schema,proposal.source.data,proposal.data,proposal.locale,dependencies),data={...proposal.data};
  if(reviewed&&proposal.needed.length)data.translationReview=approvalFor(result,proposal.needed);
  if(draft.local.has(proposal.source.id)&&same(draft.base.get(proposal.id).data,data)){
   // A source text may be confirmed without changing the target words. The explicit command touches it.
   data.translationReview=[];
  }
  draft.set(proposal.id,[],data);
 }});
}
const LOCALE_NAMES={en:'Englisch',nl:'Niederländisch'};
const humanize=value=>String(value).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]+/g,' ').replace(/^./,c=>c.toUpperCase());
const branchOf=(node,value)=>{if(!node?.options)return node;const key=node.discriminator;return (key&&node.options.find(o=>o.properties?.[key]?.value===value?.[key]))||node.options.find(o=>o.properties&&value&&typeof value==='object'&&Object.keys(value).every(k=>k in o.properties))||node.options[0];};
// Schema descriptions double as help text ("Lucide-Name in kebab-case, z. B. …"); a long one is no label.
const shortLabel=(node,key)=>node?.label&&node.label!==key&&node.label.length<=40&&!/[.:]\s/.test(node.label)?node.label:humanize(key);
const nameOf=value=>{const text=['headline','title','question','name','label'].map(k=>value?.[k]).find(v=>typeof v==='string'&&v.trim())?.replace(/[*_`]/g,'');return text?` „${text.length>40?text.slice(0,39)+'…':text}“`:'';};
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
const el=(tag,props={},...children)=>{const node=document.createElement(tag);for(const [key,value]of Object.entries(props))if(key==='class')node.className=value;else if(key==='text')node.textContent=value;else node.setAttribute(key,value);node.append(...children);return node;};
export async function reviewLocales({draft,api}){
 const proposals=localeProposals(draft);
 if(!proposals.length)return;
 if(!proposals.some(p=>p.needed.length)){applyLocaleProposals(draft,proposals);return;}
 const status=api?await api('/editor/api/translation').catch(()=>({available:false,message:'Übersetzungsdienst nicht erreichbar. Manuelle Prüfung bleibt möglich.'})):{available:false,message:'Kein Übersetzungsdienst konfiguriert.'};
 const {translationSuggestion}=await import('/editor/translation-suggestion.mjs');
 await new Promise((resolve,reject)=>{
  // Same structure and tokens as the package dialogs (editor.css: dialog.dlg, .dlg-head/.dlg-body/.dlg-foot).
  const title='Englisch und Niederländisch prüfen';
  const dialog=el('dialog',{class:'editor-ui dlg','aria-label':title}),form=el('form',{method:'dialog'});form.style.cssText='display:contents';
  const body=el('div',{class:'dlg-body'},el('p',{class:'note',text:'Diese Texte hängen an Deiner Änderung. Erst „Geprüft speichern“ bestätigt genau diese deutschen und übersetzten Stände.'}));
  for(const proposal of proposals){
   const leaves=proposal.result.fields.filter(field=>proposal.needed.includes(field.address)&&field.present&&typeof field.value==='string');
   if(!leaves.length)continue;
   const record=draft.get(proposal.id),locale=proposal.id.split('/')[1];
   const group=el('fieldset',{class:'locale-review-record'},el('legend',{text:`${record?.title||proposal.source.title||proposal.id} · ${LOCALE_NAMES[locale]||locale.toUpperCase()}`}));
   group.style.cssText='display:grid;gap:12px;margin:0;padding:12px 16px 16px;border:1px solid var(--ui-line);border-radius:10px';
   for(const leaf of leaves){
    const label=fieldTrail(proposal.source.schema,proposal.source.data,leaf.path);
    const input=el('textarea',{class:'autogrow','aria-label':`${label} (${LOCALE_NAMES[locale]||locale})`});input.value=leaf.path.reduce((v,k)=>v?.[k],proposal.data)??'';input.rows=3;
    input.addEventListener('input',()=>set(proposal.data,leaf.path,input.value));
    const german=el('p',{class:'note'},el('strong',{text:'Deutsch: '}),document.createTextNode(leaf.value));
    const field=el('label',{},el('span',{class:'label-row'},el('span',{text:label})),german,input);field.style.cssText='display:grid;gap:6px;font-weight:500';
    group.append(field,translationSuggestion({api,text:leaf.value,locale,markdown:true,input,onAdopt:value=>set(proposal.data,leaf.path,value),...status}));
   }
   body.append(group);
  }
  const cancel=el('button',{type:'button',class:'secondary',text:'Zurück zum Bearbeiten'});cancel.onclick=()=>dialog.close();
  const save=el('button',{type:'submit',class:'primary',text:'Geprüft speichern'});
  form.append(el('div',{class:'dlg-head'},el('h2',{text:title})),body,el('div',{class:'dlg-foot'},cancel,save));dialog.append(form);
  let accepted=false;form.onsubmit=()=>{accepted=true;};dialog.onclose=()=>{dialog.remove();accepted?resolve():reject(Error('Sprachprüfung abgebrochen. Deine Eingaben bleiben erhalten.'));};document.body.append(dialog);dialog.showModal();
 });
 applyLocaleProposals(draft,proposals,{reviewed:true});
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
