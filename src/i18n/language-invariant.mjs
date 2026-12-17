// Language-invariant values: text fields whose German value IS already the English and Dutch value ("150+", "2026",
// "51.51° N · 7.10° E", an e-mail). Changing one of them to another invariant value never needs a human translation
// review, PROVIDED the target still equals the old German value (nobody localized it on purpose) and nothing the field
// depends on changed. Pure and isomorphic: the editor browser plans the review with it, the server re-checks it.
import {fingerprint} from './contract.mjs';

const TOKEN = /\{\{[^{}]+\}\}/g;
// Integer badges, ranges, ratios and percentages. No decimal or thousands separators (3,5 vs 3.5; 1.000 vs 1,000)
// and no letters (48 h, 150+ Shows): those read differently in English and Dutch.
const NUMERIC = /^[#±<>~≤≥]?\s*\d+(?:\s*[–—\-×/:]\s*\d+)*\s*(?:\+|%|°)?$/;
const GPS = /^\d{1,2}(?:\.\d+)?°\s*[NS]\s*[·,/\s]\s*\d{1,3}(?:\.\d+)?°\s*[EW]$/;
const ISO_DATE = /^\d{4}-\d{2}(?:-\d{2})?$/;
// International (+49 …) or national (0211 …) numbers only, so "100 000" is not mistaken for a phone number.
const PHONE = /^(?:☎︎?\s*)?(?:\+|0)[\d\s()/-]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL = /^https?:\/\/\S+$/;

/** Strict allowlist. Anything not listed (words, decimals, units, mixed text) needs a translation review. */
export function isLanguageInvariant(value) {
  if (typeof value !== 'string') return false;
  const text = value.trim();
  if (!text) return true;
  if (NUMERIC.test(text) || GPS.test(text) || ISO_DATE.test(text) || EMAIL.test(text) || URL.test(text)) return true;
  if (PHONE.test(text) && (text.match(/\d/g) ?? []).length >= 6) return true;
  if (/\{\{[^{}]+\}\}/.test(text)) {
    const rest = text.replace(TOKEN, '');
    return !/\p{L}/u.test(rest) && !/[,.]/.test(rest);
  }
  return false;
}

/** The rule itself. `dependenciesUnchanged` must be proven by the caller (see invariantEvidence). */
export function canAutoSyncInvariant({oldDe, newDe, oldTarget, dependenciesUnchanged}) {
  return isLanguageInvariant(oldDe) && isLanguageInvariant(newDe)
    && (oldTarget === undefined || oldTarget === oldDe)
    && dependenciesUnchanged === true;
}

/** Value at a contract address ("/sections/@k8x…/items/@a1b…/value"). `@key` segments select list items by their
 * persisted _key, so the answer survives reorders; plain segments are object keys or list indexes. */
export function resolveAddressValue(data, address) {
  if (typeof address !== 'string' || !address.startsWith('/')) return undefined;
  if (address === '/') return data;
  let value = data;
  for (const raw of address.slice(1).split('/')) {
    const part = raw.replaceAll('~1', '/').replaceAll('~0', '~');
    if (value === null || typeof value !== 'object') return undefined;
    if (Array.isArray(value)) value = part.startsWith('@') ? value.find(item => item?._key === part.slice(1)) : value[Number(part)];
    else value = Object.hasOwn(value, part) ? value[part] : undefined;
  }
  return value;
}

/**
 * Whether a needed contract field may follow German automatically. `field` is the NEW contract field (project()),
 * `prior` the saved evidence of that field, `oldDe`/`oldTarget` the saved German and target values at its address.
 * The saved evidence proves the rest without a second projection: its source fingerprint, recomputed with the OLD
 * German value but the NEW dependencies, only matches when the dependencies are unchanged; its target fingerprint
 * only matches when the saved target is exactly the old German value. Unreviewed evidence never qualifies.
 */
export function invariantEvidence({field, prior, oldDe, oldTarget}) {
  if (!field?.present || !prior || !['reviewed', 'adopted-existing'].includes(prior.status) || typeof oldDe !== 'string') return false;
  const dependenciesUnchanged = prior.sourceFingerprint === fingerprint({address: field.address, present: true, optional: field.optional, nullable: field.nullable, value: oldDe, dependencies: field.dependencies})
    && prior.targetFingerprint === fingerprint({present: true, value: oldTarget === undefined ? oldDe : oldTarget});
  return canAutoSyncInvariant({oldDe, newDe: field.value, oldTarget, dependenciesUnchanged});
}
