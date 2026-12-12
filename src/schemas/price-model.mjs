import {fieldPolicy} from '../i18n/field-policy.mjs';
import {z} from 'zod';
// Preismodell 2027 (Flo, Moritz und Marc, 12.12.2026): eine Quelle für Konfigurator, Preisseite, Teaser, Formular und Mails.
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
 color:z.tuple([fieldPolicy(z.number().int().min(0).max(255).describe('Rot'), 'shared'),fieldPolicy(z.number().int().min(0).max(255).describe('Grün'), 'shared'),fieldPolicy(z.number().int().min(0).max(255).describe('Blau'), 'shared')]).describe('Farbe RGB'),
}).strict();
const included=z.object({price:amount.describe('Ab-Preis netto'),includedFrom:tierId.describe('Inklusive ab Design-Stufe')}).strict();
export const priceModelSchema=z.object({
 base:z.object({price:amount.describe('Basispreis netto'),drones:count.describe('Drohnen im Basispreis')}).strict().describe('Basis-Paket'),
 perDrone:amount.describe('Je weitere Drohne netto'),
 drones:z.object({min:count.describe('Untergrenze'),max:count.describe('Obergrenze'),step:count.describe('Schrittweite'),start:count.describe('Startwert')}).strict().describe('Drohnenzahl'),
 fromRounding:count.describe('Ab-Preis abrunden auf volle Euro'),
 tiers:z.array(tier).length(TIER_IDS.length).describe('Design-Stufen').meta({'x-afe':{array:{key:['id'],itemLabel:['id']}}}),
 discounts:z.object({
  early:z.object({percent:percent.describe('Rabatt in Prozent'),months:count.describe('Monate Vorlauf')}).strict().describe('Frühbucher'),
  winter:z.object({percent:percent.describe('Rabatt in Prozent')}).strict().describe('November bis März ohne Silvester'),
  weekday:z.object({percent:percent.describe('Rabatt in Prozent')}).strict().describe('Montag bis Donnerstag'),
  max:percent.describe('Rabatt zusammen höchstens (zugleich Abschlag des Ab-Preises)'),
 }).strict().describe('Rabatte'),
 examples:z.array(count.describe('Drohnenzahl')).min(1).describe('Beispielhafte Drohnenzahlen'),
 extras:z.object({feedback:amount.describe('Weitere Feedbackschleife netto'),grundstueck:included.describe('Genehmigung fürs Grundstück'),luftfahrt:included.describe('Komplexe Luftfahrt-Genehmigung')}).strict().describe('Extras des Preismodells'),
}).strict().superRefine((model,ctx)=>{
 const d=model.drones;
 if(d.min>d.max||d.start<d.min||d.start>d.max||d.min%d.step||d.max%d.step||d.start%d.step)ctx.addIssue({code:'custom',path:['drones'],message:'Drohnenbereich muss aufsteigend und auf Schrittgrenzen liegen, der Startwert darin.'});
 if(model.base.drones!==d.min)ctx.addIssue({code:'custom',path:['base','drones'],message:'Das Basis-Paket muss bei der kleinsten Drohnenzahl liegen.'});
 model.tiers.forEach((item,i)=>{if(item.id!==TIER_IDS[i])ctx.addIssue({code:'custom',path:['tiers',i,'id'],message:'Reihenfolge der Design-Stufen ist fest.'});if(i&&item.surcharge<model.tiers[i-1].surcharge)ctx.addIssue({code:'custom',path:['tiers',i,'surcharge'],message:'Aufpreise müssen mit der Stufe steigen.'});});
 if(model.examples.some(n=>n<d.min||n>d.max))ctx.addIssue({code:'custom',path:['examples'],message:'Beispiele müssen im Drohnenbereich liegen.'});
}).meta({'x-afe':{derivedNote:'Ändert alle Preise auf der Website, im Formular und in den Mails.',collection:{label:'Preismodell',title:[],operations:['update']}}});
