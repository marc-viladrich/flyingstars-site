import messages from './ui.json' with { type: 'json' };
import { LOCALES } from './routing.mjs';

export function messagesForLocale(locale, keys = Object.keys(messages)) {
  if (!LOCALES.includes(locale)) throw new Error(`Unknown UI locale: ${locale}`);
  return Object.fromEntries([...keys].sort().map((key) => {
    const value = messages[key]?.[locale];
    if (typeof value !== 'string') throw new Error(`Missing ${locale} UI message: ${key}`);
    return [key, value];
  }));
}

/** Grundwörterbuch einer Sprache. parts: Adressen der nachladbaren Teile (src/i18n/ui-parts.mjs). */
export function browserDictionaryScript(locale, keys, parts = {}) {
  const addresses = Object.keys(parts).length ? `globalThis.__FS_UI_PARTS__=${JSON.stringify(parts)};` : '';
  return `globalThis.__FS_UI__=${JSON.stringify(messagesForLocale(locale, keys))};${addresses}`;
}

/** Ein nachgeladener Teil ergänzt das Grundwörterbuch. */
export function browserDictionaryPart(locale, keys) {
  return `Object.assign(globalThis.__FS_UI__,${JSON.stringify(messagesForLocale(locale, keys))});`;
}
