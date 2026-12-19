import {baseId,isSource,same} from './transaction.mjs';

export const isDependencyOwner=id=>/^(site|package|person|customer|press|shared-list)\//.test(id)||/^project\/[^/]+$/.test(id);
export function mentions(value,slug){
 if(typeof value==='string')return value===slug;
 return !!value&&typeof value==='object'&&!(value instanceof Date)&&Object.values(value).some(child=>mentions(child,slug));
}
const familyOf=id=>{
 const base=baseId(id);
 return isSource(base)?[base,base.replace('/','/en/'),base.replace('/','/nl/')]:[id];
};

// Compare the effective documents, including root patches. Added/removed facts,
// format or unit edits must still verify consumers.
function presentationOnly(id,before,after){
 if(!before||!after)return false;
 if(id==='site/business-facts'){
  const meaning=data=>Object.fromEntries(Object.entries(data).map(([key,{value,...rest}])=>[key,rest]));
  return same(meaning(before),meaning(after));
 }
 if(id==='site/ui'){
  const other=data=>Object.fromEntries(Object.entries(data).filter(([key])=>!key.startsWith('consent.')));
  return same(other(before),other(after));
 }
 return false;
}

/** null means verify all families. Owner records stay in the read set even
 * when their own changes do not create any translation work. */
export function transactionScope(touched,{structural=false,referencing=null,before,after}={}){
 if(structural)return null;
 const scope=new Set();
 for(const id of touched){
  if(!id)return null;
  if(/^(site|package|person)\//.test(id)&&!presentationOnly(id,before?.get(id)?.data,after?.get(id)?.data))return null;
  familyOf(id).forEach(member=>scope.add(member));
  if(/^project\/[^/]+$/.test(id)){
   if(!referencing)return null;
   for(const ref of referencing(id.slice(8)))familyOf(ref).forEach(member=>scope.add(member));
  }
 }
 return scope;
}
