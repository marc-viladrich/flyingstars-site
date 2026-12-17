import data from './contact.json' with {type:'json'};
export const CONTACT_OWNER={collection:'contact',id:'configuration'};
const international=number=>'+49'+number.replaceAll(' ','').slice(1);
/** @param {typeof data} source */
export function projectContact(source){
 // Anzeige national wie gespeichert und international wie in Moritz' Texten („+49 Vorwahl Rufnummer“): Vorwahl ohne
 // führende 0, Rufnummer zusammengeschrieben. Beide aus derselben gespeicherten Nummer.
 /** @param {string} label */
 const phone=label=>{const [area,...rest]=label.split(' ');return {label,href:`tel:${international(label)}`,international:`+49 ${area.slice(1)} ${rest.join('')}`};};
 return {...source,phone:phone(source.phone),mobile:phone(source.mobile),whatsapp:{label:'WhatsApp',href:`https://wa.me/${international(source.mobile).slice(1)}`}};
}
export const contact=projectContact(data);
// Explicit tokens only. No replacement of arbitrary prose or legal documents.
export function contactText(text,source=contact){
 const values={email:source.email,'phone.label':source.phone.label,'phone.international':source.phone.international,'phone.href':source.phone.href};
 return text.replace(/\{\{contact\.([\w.]+)\}\}/g,(_,key)=>{
  if(!Object.hasOwn(values,key))throw Error(`Unbekannter Kontaktplatzhalter: ${key}`);
  return values[key];
 });
}
// Legal texts carry the central contact as {{contact.*}} tokens. Resolve them against the same source first: a token
// follows every change of contact.json, while a hard-coded or wrong fact (address, stale number) still shows as drift.
export function legalContactDrift(documents,source=contact){
 return documents.flatMap(({file,text:raw})=>{
  const text=contactText(raw,source);
  const facts={email:source.email,...Object.fromEntries(source.post.map((line,i)=>[`post.${i}`,line])),...(file.endsWith('impressum.yaml')?{'phone.href':source.phone.href,...Object.fromEntries(source.visit.map((line,i)=>[`visit.${i}`,line]))}:{})};
  return Object.entries(facts).filter(([,value])=>!text.includes(value)).map(([fact,expected])=>({file,fact,expected}));
 });
}
