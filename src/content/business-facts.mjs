import facts from './business-facts.json' with {type:'json'};
export const BUSINESS_FACTS=facts;
/** @typedef {{fact:string,display?:string}} BusinessRef */
const percent=(n,locale='de')=>locale==='de'?`${n} %`:`${n}%`;
/** @param {string|number|BusinessRef} value */
export function businessValue(value,locale='de',source=facts){
 if(!value||typeof value!=='object')return value;
 const entry=source&&Object.hasOwn(source,value.fact)?source[value.fact]:undefined;
 const n=entry?.value;if(n===undefined)throw Error(`Unbekannter Geschäftsfakt: ${value.fact}`);
 if(value.display==='plus')return `${n}+`;
 if(value.display==='hours')return `${n} h`;
 if(value.display==='shows')return `${n} ${locale==='de'?'Shows':'shows'}`;
 if(value.display==='discount')return `−${n} %`;
 if(value.display==='percent')return percent(n,locale);
 return String(n);
}
export const BUSINESS_DISPLAYS=Object.freeze(['number','plus','hours','shows','discount','percent']);
/**
 * Ersetzt explizite Geschäftsfakten-Platzhalter `{{facts.<id>}}` und `{{facts.<id>.<format>}}`
 * (z. B. `{{facts.showsFloor}}` → `150`, `{{facts.showsFloor.plus}}` → `150+`, `{{facts.renewablePercent}}` → `100 %` / `100%`).
 */
export function businessText(text,locale='de',source=facts,{markdown=false}={}){
 if(typeof text!=='string')return text;
 const output=value=>markdown?String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/[\\`*_[\]{}()!#|-]/g,'\\$&'):String(value);
 return text.replace(/\{\{facts\.([\w]+)(?:\.([\w]+))?\}\}/g,(_,id,display)=>{
  if(!source||!Object.hasOwn(source,id))throw Error(`Unbekannter Geschäftsfakt: ${id}`);
  if(display&&!BUSINESS_DISPLAYS.includes(display))throw Error(`Unbekanntes Geschäftsfaktenformat: ${id}.${display}`);
  const entry=source[id];
  const resolvedDisplay=display??(entry?.unit==='percent'?'percent':'number');
  return output(businessValue({fact:id,display:resolvedDisplay},locale,source));
 });
}
export const roundedShowsAllowed=(floor,source=facts)=>floor<source.showsTotal.value;
