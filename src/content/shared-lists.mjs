import customers from './shared-lists/customer-logos.json' with {type: 'json'};
import press from './shared-lists/press-logos.json' with {type: 'json'};
import { sharedListSchema } from '../schemas/shared-list.mjs';

export const SHARED_LISTS = {
  'customer-logos': sharedListSchema.parse(customers),
  'press-logos': sharedListSchema.parse(press),
};

/**
 * Eine explizit leere Auswahl blendet die Liste aus. Nur ohne Platzierung gelten die alten Seitenfelder.
 * @param {{list: string, override?: string[]}|undefined} placement
 * @param {string[]} [fallbackItems]
 * @param {Record<string, ReturnType<typeof sharedListSchema.parse>>} [lists]
 * @param {'customers'|'press'} [collection]
 */
export function resolveSharedList(placement, fallbackItems = [], lists = SHARED_LISTS, collection) {
  if (!placement) return fallbackItems;
  const { list, override } = placement;
  if (!Object.hasOwn(lists, list)) throw Error('Unbekannte gemeinsame Liste: ' + list);
  if (collection && lists[list].itemCollection !== collection) throw Error('Falsche Sammlung für Liste: ' + list);
  return override ?? lists[list].items;
}
