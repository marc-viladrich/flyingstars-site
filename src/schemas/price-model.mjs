import {fieldPolicy} from '../i18n/field-policy.mjs';
import {z} from 'zod';
// Preismodell 2027 (Flo, Moritz und Marc, 12.12.2026): eine Quelle für Konfigurator, Preisseite, Teaser, Formular und Mails.
/** @template {import('zod').ZodType} T @param {T} schema @param {Record<string, unknown>} meta @returns {T} */
const withMeta=(schema,meta)=>{const own=schema.meta()??{};return schema.meta({...own,...meta,...(meta['x-afe']?{'x-afe':{...own['x-afe'],.../** @type {Record<string, unknown>} */(meta['x-afe'])}}:{})});};
const amount=fieldPolicy(z.number().int().nonnegative(), 'shared');
const count=fieldPolicy(z.number().int().positive(), 'shared');
const percent=fieldPolicy(z.number().int().min(0).max(100), 'shared');
export const TIER_IDS=['freie-hand','gemeinsam','detail'];
const tierId=fieldPolicy(z.enum(TIER_IDS), 'shared');
const tier=z.object({
 id:fieldPolicy(z.enum(TIER_IDS).describe('Design-Stufe').meta({'x-afe':{readOnly:true}}), 'shared'),
 surcharge:amount.describe('Aufpreis netto'),
 feedbackLoops:fieldPolicy(z.string().min(1).max(4), 'shared').describe('Feedbackschleifen'),
 orb:fieldPolicy(z.enum(['ring','sphere','torus']), 'shared').describe('Punktfigur'),
 color:withMeta(z.tuple([fieldPolicy(z.number().int().min(0).max(255).describe('Rot'), 'shared'),fieldPolicy(z.number().int().min(0).max(255).describe('Grün'), 'shared'),fieldPolicy(z.number().int().min(0).max(255).describe('Blau'), 'shared')]).describe('Farbe RGB'),{'x-afe':{format:'color',colorEncoding:'rgb-tuple'}}),
}).strict().meta({'x-afe':{label:'Design-Stufe'}});
const included=z.object({price:amount.describe('Ab-Preis netto'),includedFrom:tierId.describe('Inklusive ab Design-Stufe')}).strict();
export const priceModelSchema=z.object({
 base:z.object({price:amount.describe('Basispreis netto'),drones:count.describe('Drohnen im Basispreis')}).strict().describe('Basis-Paket'),
 perDrone:amount.describe('Je weitere Drohne netto'),
 drones:z.object({min:count.describe('Untergrenze'),max:count.describe('Obergrenze'),step:count.describe('Schrittweite'),start:count.describe('Startwert')}).strict().describe('Drohnenzahl'),
 dates:z.object({weekday:amount.describe('April bis Oktober, Montag bis Donnerstag').meta({'x-afe':{...amount.meta()?.['x-afe'],label:'Unter der Woche'}}),peak:amount.describe('April bis Oktober, Freitag bis Sonntag und Silvester').meta({'x-afe':{...amount.meta()?.['x-afe'],label:'Wochenende & Silvester'}})}).strict().describe('Saisonaufpreise netto (November bis März ohne Aufpreis)').meta({'x-afe':{label:'Saisonaufpreise netto'}}),
 tiers:z.array(tier).length(TIER_IDS.length).describe('Design-Stufen').meta({'x-afe':{array:{key:['id'],itemLabel:['id']}}}),
 discounts:z.object({
  early:z.object({percent:percent.describe('Rabatt in Prozent'),months:count.describe('Monate Vorlauf'),minDrones:count.describe('Gilt ab dieser Drohnenzahl'),indoorAlways:fieldPolicy(z.boolean(), 'shared').describe('Bei Indoor-Shows unabhängig von der Drohnenzahl').meta({'x-afe':{translatable:false,label:'Immer bei Indoor-Shows'}})}).strict().describe('Frühbucher'),
 }).strict().describe('Frühbuchungsrabatt'),
 extras:z.object({feedback:amount.describe('Weitere Feedbackschleife netto'),grundstueck:included.describe('Genehmigung fürs Grundstück'),luftfahrt:included.describe('Komplexe Luftfahrt-Genehmigung')}).strict().describe('Extras des Preismodells'),
}).strict().superRefine((model,ctx)=>{
 const d=model.drones;
 if(d.min>d.max||d.start<d.min||d.start>d.max||d.min%d.step||d.max%d.step||d.start%d.step)ctx.addIssue({code:'custom',path:['drones'],message:'Drohnenbereich muss aufsteigend und auf Schrittgrenzen liegen, der Startwert darin.'});
 if(model.base.drones!==d.min)ctx.addIssue({code:'custom',path:['base','drones'],message:'Das Basis-Paket muss bei der kleinsten Drohnenzahl liegen.'});
 model.tiers.forEach((item,i)=>{if(item.id!==TIER_IDS[i])ctx.addIssue({code:'custom',path:['tiers',i,'id'],message:'Reihenfolge der Design-Stufen ist fest.'});if(i&&item.surcharge<model.tiers[i-1].surcharge)ctx.addIssue({code:'custom',path:['tiers',i,'surcharge'],message:'Aufpreise müssen mit der Stufe steigen.'});});
 if(model.dates.weekday>model.dates.peak)ctx.addIssue({code:'custom',path:['dates'],message:'Der Aufpreis unter der Woche darf den Wochenendaufpreis nicht übersteigen.'});
 if(model.discounts.early.minDrones<d.min)ctx.addIssue({code:'custom',path:['discounts','early','minDrones'],message:'Die Frühbucher-Grenze darf nicht unter der kleinsten Drohnenzahl liegen.'});
}).meta({'x-afe':{derivedNote:'Ändert alle Preise auf der Website, im Formular und in den Mails.',collection:{label:'Preismodell',title:[],operations:['update'],icon:'euro'}}});
