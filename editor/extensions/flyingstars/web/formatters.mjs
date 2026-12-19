// Frame formatters (AFE decision-002 B3): re-project computed fact occurrences from the draft records, no server render.
// The site stamps data-afe-format="<id>" and the raw reference in data-afe-source on every node whose text it formats
// from a fact reference (src/components/editor-marks.ts factStamp). The frame calls formatters[id](value, {records,
// locale, node}); value is the draft value at the node's marker address. null = deferred (wait for the server render).
// The formatting itself is src/content/fact-format.mjs, the same function the guard compares with the site's own
// businessValue/projectValue (editor/canvas-dependencies.test.mjs).
import {FACT_FORMATS,formatFact,isBusinessRef,isProjectRef} from '../../../../src/content/fact-format.mjs';
import {BUSINESS_FACTS} from '../../../../src/content/business-facts.mjs';
import {PROJECT_FACTS,projectFactPath,readableDate} from '../../../../src/content/project-facts.mjs';

const recordData=(records,id,fallback)=>{
 const data=Array.isArray(records)?records.find(r=>r?.id===id)?.data:undefined;
 return data&&typeof data==='object'?data:fallback;
};
/** The raw reference the node was rendered from (JSON for objects), or undefined. */
export function sourceOf(node){
 const raw=node?.getAttribute?.('data-afe-source')??node?.dataset?.afeSource;
 if(typeof raw!=='string')return undefined;
 try{return JSON.parse(raw);}catch{return raw;}
}
// Copy of data with value at path (the marker address of the node). Never mutates the draft.
function withValue(data,path,value){
 if(value===undefined||!path.length)return path.length?data:value;
 const [head,...rest]=path;
 const parent=data&&typeof data==='object'?data:{};
 return Array.isArray(parent)?Object.assign([...parent],{[head]:withValue(parent[head],rest,value)}):{...parent,[head]:withValue(parent[head],rest,value)};
}

// A panel value with {{tokens}} (a case study credit "{{project.x.date.long}} und …"): the frame indexes every token of a
// format element to its owner (AFE canvas-projection B1), so the formatter resolves them with the site's token resolver
// (resolveToken, guarded against the site's own text functions in canvas-dependencies.test.mjs). Credits pass through
// readableDate first, exactly like CaseStudy.astro. Any unresolved token → null (deferred).
function tokenText(id,text,records,locale,resolveToken){
 const raw=id===FACT_FORMATS.credit?readableDate(text,recordData(records,'site/project-facts',PROJECT_FACTS)):text;
 let unresolved=false;
 const out=raw.replace(/\{\{([^}]+)\}\}/g,(_,token)=>{const value=resolveToken?.(token,records,locale)?.previewValue;if(value==null||value===''){unresolved=true;return '';}return String(value);});
 return unresolved?null:out;
}

/** One formatter per id. The reference comes from data-afe-source; the owner value from `value` when the marker points
 * at the fact owner (the reference itself stays in the page), otherwise `value` is the page's own raw value. */
function formatter(id,resolveToken){
 return (value,{records=[],locale='de',node}={})=>{
  try{
   const source=sourceOf(node);
   if(isBusinessRef(source)){
    const facts=withValue(recordData(records,'site/business-facts',BUSINESS_FACTS),[source.fact,'value'],value);
    return formatFact(id,source,locale,{businessFacts:facts});
   }
   if(isProjectRef(source)){
    const facts=withValue(recordData(records,'site/project-facts',PROJECT_FACTS),projectFactPath(source),value);
    return formatFact(id,source,locale,{projectFacts:facts});
   }
   // The node is bound to the page's own value (a credit text, a plain number): format that value.
   const own=value===undefined?source:value;
   if(typeof own==='string'&&own.includes('{{'))return tokenText(id,own,records,locale,resolveToken);
   return own===undefined?null:formatFact(id,own,locale,{projectFacts:recordData(records,'site/project-facts',PROJECT_FACTS),businessFacts:recordData(records,'site/business-facts',BUSINESS_FACTS)});
  }catch{return null;}
 };
}
/** The extension capability. resolveToken: the site's token resolver (editor/design/browser-site.mjs), passed in to keep
 * this module free of an import cycle. */
export const createFormatters=({resolveToken}={})=>Object.freeze(Object.fromEntries(Object.values(FACT_FORMATS).map(id=>[id,formatter(id,resolveToken)])));
