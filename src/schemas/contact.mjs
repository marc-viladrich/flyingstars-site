import {fieldPolicy} from '../i18n/field-policy.mjs';
import {z} from 'zod';
const phone=fieldPolicy(z.string().regex(/^0[1-9][0-9 ]+$/,'Deutsche Telefonnummer mit führender 0 und Leerzeichen'), 'shared');
const named=(schema,afe)=>schema.meta({...schema.meta(),'x-afe':{...schema.meta()?.['x-afe'],...afe}});
const lines=z.array(fieldPolicy(z.string().min(1).describe('Adresszeile'), 'shared')).min(1).describe('Adresszeilen').meta({'x-afe':{array:{insertable:true,removable:true,reorderable:true}}});
export const contactSchema=z.object({
 email:fieldPolicy(z.email().describe('E-Mail'), 'shared'),phone:named(phone.describe('Festnetz'),{help:'Aus dieser Festnetznummer werden nationale („0209 …“) und internationale Schreibweise („+49 209 …“) automatisch erzeugt.'}),mobile:named(phone.describe('Mobil und WhatsApp'),{label:'Mobil / WhatsApp'}),
 video:named(z.object({labelKey:fieldPolicy(z.literal('contact.videoCall').describe('Beschriftung').meta({'x-afe':{readOnly:true}}), 'shared'),href:fieldPolicy(z.url().refine(v=>v.startsWith('https://'),'HTTPS erforderlich').describe('Buchungslink').meta({'x-afe':{label:'Buchungslink',help:'Link zur Terminbuchung, beginnt mit https://'}}), 'shared')}).strict().describe('Videocall'),{label:'Beratungsgespräch (Link)',help:'Videocall zum Kennenlernen'}),
 visit:named(lines.describe('Besuchsanschrift'),{label:'Besuchsadresse',help:'Anschrift für Besuche im Büro',array:{...lines.meta()?.['x-afe']?.array,member:'Adresszeile'}}),post:named(lines.describe('Postanschrift'),{array:{...lines.meta()?.['x-afe']?.array,member:'Adresszeile'}}),
}).strict().meta({'x-afe':{derivedNote:'Ändert die Kontaktangabe an allen Stellen der Website.',collection:{label:'Kontakt',title:[],operations:['update'],icon:'phone'}}});
