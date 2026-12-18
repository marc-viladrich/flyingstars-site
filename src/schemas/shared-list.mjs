import { z } from 'zod';
import { fieldPolicy } from '../i18n/field-policy.mjs';

export const sharedListSchema = z.object({
  title: fieldPolicy(z.string().describe('Titel'), 'shared'),
  itemCollection: fieldPolicy(z.enum(['customers', 'press']).meta({'x-afe': {
    label: 'Sammlung', readOnly: true, choices: {customers: {label: 'Kunden'}, press: {label: 'Pressemedien'}},
  }}), 'shared'),
  items: fieldPolicy(z.array(fieldPolicy(z.string(), 'shared')).meta({'x-afe': {
    label: 'Einträge', array: {member: 'Eintrag', insertable: true, removable: true, reorderable: true},
  }}), 'shared'),
}).strict().meta({'x-afe': {
  collection: {label: 'Gemeinsame Listen', icon: 'list-ordered', title: ['title'], operations: ['update']},
}});

/** @param {string} defaultId @param {'customers'|'press'} itemCollection @param {string} label */
export function logoPlacement(defaultId, itemCollection, label) {
  const id = fieldPolicy(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).meta({'x-afe': {
    reference: {collection: itemCollection, encoding: 'id'},
  }}), 'shared');
  return fieldPolicy(z.object({
    list: fieldPolicy(z.string().default(defaultId).describe('Standardliste'), 'shared'),
    override: fieldPolicy(z.array(id).optional().describe('Eigene Auswahl für diese Seite'), 'shared'),
  }).strict().describe(label).meta({'x-afe': {
    label,
    sharedList: {collection: 'shared-lists', defaultId, listField: 'list', itemsField: 'items',
      overrideField: 'override', itemCollection, itemIdentity: 'id', label},
  }}), 'shared').optional();
}
