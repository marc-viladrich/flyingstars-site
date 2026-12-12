import {priceLine,money} from '../lib/price-core.mjs';
import {PRICE_MODEL,fromPrice,tierSurcharge} from './price-model.mjs';
/** {{price.*}} im Seitentext (Preismodell 2027, src/content/price-model.json): nur der formatierte Betrag bzw. Prozentwert,
 * der Satz trägt die Einordnung („ab“, „zzgl.“). from = Ab-Preis für 100 Drohnen, base = Basispreis, perDrone = je weitere
 * Drohne, maxDiscount = Rabatt zusammen höchstens, tier.gemeinsam/tier.detail = Aufpreis der Design-Stufe. */
/** Prozentwert: Deutsch mit Leerzeichen (15 %), Englisch und Niederländisch ohne (15%). */
export const percent=(n,locale='de')=>locale==='de'?`${n} %`:`${n}%`;
function priceFact(path,locale){
 if(path==='from')return money(fromPrice(PRICE_MODEL.base.drones),locale);
 if(path==='base')return money(PRICE_MODEL.base.price,locale);
 if(path==='perDrone')return money(PRICE_MODEL.perDrone,locale);
 if(path==='maxDiscount')return percent(PRICE_MODEL.discounts.max,locale);
 const tier=/^tier\.(gemeinsam|detail)$/.exec(path)?.[1];
 if(tier)return money(tierSurcharge(tier),locale);
 throw Error(`Unbekannter Preisfakt: ${path}`);
}
export function offerTextCore(text,locale,source,{markdown=false,t}={}){
 const output=value=>markdown?String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/[\\`*_[\]{}()!#+|>-]/g,'\\$&'):String(value);
 if(typeof text!=='string')return text;
 return text.replace(/\{\{price\.([\w.]+)\}\}/g,(_,path)=>output(priceFact(path,locale))).replace(/\{\{offer\.([\w.]+)\}\}/g,(_,path)=>{
  const [id,...parts]=path.split('.');
  if(id==='film'&&parts[0]==='included')return output(source.film.includedIn.join(', '));
  if(id==='indoor'&&parts[0]==='ceilingWords'){const n=source.indoor.ceilingMin;return output(Number.isInteger(n)&&n>=0&&n<=12?t(`quantity.number${n}`):n);}
  // priceAmount: nur der formatierte Betrag; der Satz trägt die Einordnung („beginnen bei“, „Ab“)
 if(parts.length===1&&parts[0]==='priceAmount')return output(money(source[id].price.amount,locale));
 if(parts.length===1&&['price','priceSuffix','priceLine','priceGuide'].includes(parts[0]))return output(priceLine(source[id].price,locale,{t,style:parts[0]==='priceSuffix'?'suffix':'localized',guide:parts[0]==='priceGuide'}));
  const value=parts.reduce((value,key)=>value?.[key],source[id]);
  if(typeof value!=='number')throw Error(`Unbekannter Angebotsfakt: ${path}`);return output(value);
 });
}
