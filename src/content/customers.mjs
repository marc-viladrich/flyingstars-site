import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { customerSchema } from '../schemas/customer.mjs';

const CUSTOMERS_DIR = fileURLToPath(new URL('./customers', import.meta.url));

/**
 * Lädt alle Kunden-Datensätze dynamisch aus `src/content/customers/*.json`,
 * damit im Editor neu angelegte Kunden sofort ohne statische Imports verfügbar sind.
 * @param {string} [dir]
 */
export function loadCustomers(dir = CUSTOMERS_DIR) {
  const entries = readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => {
      const id = file.slice(0, -5);
      const raw = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
      return /** @type {const} */ ([id, customerSchema.parse(raw)]);
    })
    .sort(([idA, a], [idB, b]) => a.order - b.order || idA.localeCompare(idB));
  return Object.fromEntries(entries);
}

/**
 * Gibt alle Kunden sortiert nach `order` zurück.
 * @param {string} [dir]
 */
export function listCustomers(dir = CUSTOMERS_DIR) {
  return Object.entries(loadCustomers(dir)).map(([id, data]) => ({ id, ...data }));
}

export const CUSTOMERS = loadCustomers();
export const CUSTOMER_IDS = Object.keys(CUSTOMERS);

/**
 * Löst einen einzelnen Kunden nach Slug auf.
 * @param {string} id
 * @param {Record<string, ReturnType<typeof customerSchema.parse>>} [source]
 */
export function customer(id, source = loadCustomers()) {
  if (!Object.hasOwn(source, id)) throw Error('Unbekannter Kunde: ' + id);
  const value = source[id];
  return { ...value, id };
}
