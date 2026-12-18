import { z } from 'zod';
import { fieldPolicy } from '../i18n/field-policy.mjs';
import { brandPath } from './media.mjs';

// Die bisherigen Inline-Einträge und die zentralen Medien haben dieselben Freigaberegeln.
export const pressFields = {
  name: fieldPolicy(z.string().min(1).describe('Name'), 'shared'),
  logo: brandPath.optional().describe('Logo'),
  cleared: fieldPolicy(z.boolean().default(false).describe('Schriftliche Freigabe für das Logo liegt vor; sonst erscheint der Name als Text').meta({'x-afe': {label: 'Logo freigegeben'}}), 'shared'),
  knock: fieldPolicy(z.boolean().default(false).describe('Logo mit ausgesparter Schrift (ZDF, ntv)').meta({'x-afe': {label: 'Ausgesparte Schrift', visibility: 'advanced'}}), 'shared'),
  href: fieldPolicy(z.url().optional().describe('Beitrag, falls öffentlich').meta({'x-afe': {label: 'Link zum Beitrag', format: 'url'}}), 'shared'),
};

const note = label => fieldPolicy(z.string().optional().describe(label), 'translatable');
export const pressMediumSchema = z.object({
  ...pressFields,
  note: z.object({de: note('Deutsch'), en: note('Englisch'), nl: note('Niederländisch')}).strict().default({}).describe('Kurzinfo zum Beitrag'),
}).strict().meta({'x-afe': {
  collection: {label: 'Pressemedien', icon: 'newspaper', title: ['name'], operations: ['create', 'update', 'delete']},
}});
