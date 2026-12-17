import {sha256} from './sha256.mjs';
import {policyTree} from './field-policy.mjs';
import {tokenDependency, referenceDependency, structuredFactDependency} from './contract-dependencies.mjs';

export const CONTRACT_VERSION = 2;
export const ADDRESSING = 'stable-keys';
const pointer = path => '/' + path.map(part => String(part).replaceAll('~', '~0').replaceAll('/', '~1')).join('/');
const equal = (a, b) => canonical(a) === canonical(b);
/** memo (optional WeakMap): reuse the string of an object already serialised in the same pure computation. Only for
 * values that are not mutated meanwhile; project() uses it because every field repeats the same dependency records. */
export function canonical(value, memo) {
  if (value === undefined) return 'undefined';
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value && typeof value === 'object') {
    const hit = memo?.get(value);
    if (hit !== undefined) return hit;
    const out = Array.isArray(value) ? '[' + value.map(item => canonical(item, memo)).join(',') + ']'
      : '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key], memo)).join(',') + '}';
    memo?.set(value, out);
    return out;
  }
  return JSON.stringify(value);
}
export const fingerprint = (value, memo) => sha256(canonical(value, memo));

// Field source fingerprints, content-addressed. A field's fingerprint payload is a pure function of its own
// metadata, value and field dependencies plus the SET of global dependencies (merged, de-duplicated and sorted
// by canonical string). The key holds the field part verbatim and the global set as its SHA-256, so a hit returns
// exactly the hash the full payload would give (bit-identical; no evidence changes). On the start page every field
// repeats ~45 KB of referenced project records: without this, the editor browser (pure-JS SHA-256) hashed ~11 MB
// per locale and call, and the review flow called project() four times per save.
const fieldFingerprints = new Map();
const FIELD_CACHE_LIMIT = 20000;
function cachedFieldFingerprint(key, compute) {
  let hit = fieldFingerprints.get(key);
  if (hit === undefined) {
    if (fieldFingerprints.size >= FIELD_CACHE_LIMIT) fieldFingerprints.clear();
    fieldFingerprints.set(key, hit = compute());
  }
  return hit;
}

function matches(node, value) {
  if (value === undefined) return node.optional;
  if (value === null) return node.nullable;
  if (node.kind === 'union') return node.options.some(option => matches(option, value));
  if (node.kind === 'object') return typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date) &&
    Object.keys(value).every(key => Object.hasOwn(node.properties, key)) &&
    Object.entries(node.properties).every(([key, child]) => matches(child, value[key]));
  if (node.kind === 'array') return Array.isArray(value) && value.every(item => matches(node.element, item));
  if (node.kind === 'tuple') return Array.isArray(value) && value.length === node.items.length && node.items.every((child, i) => matches(child, value[i]));
  if (node.kind === 'enum') return node.choices.includes(value);
  if (node.kind === 'literal') return equal(node.value, value);
  return node.kind === 'text' ? typeof value === 'string' || value instanceof Date : typeof value === node.kind;
}
export function selected(node, value, path = []) {
  if (node.kind !== 'union') return node;
  if (node.discriminator) {
    const choice = node.options.find(option => option.properties?.[node.discriminator]?.value === value?.[node.discriminator]);
    if (!choice) throw Error(`Unknown union branch at ${pointer(path)}`);
    return selected(choice, value, path);
  }
  const choices = node.options.filter(option => matches(option, value));
  if (!choices.length || choices.slice(1).some(choice => !equal(choice, choices[0]))) throw Error(`Unknown or ambiguous union branch at ${pointer(path)}`);
  return selected(choices[0], value, path);
}
const hasText = node => node.mode === 'translatable' || Object.values(node.properties ?? {}).some(hasText) || node.options?.some(hasText) || node.items?.some(hasText) || (node.element && hasText(node.element));

/** Pure, strict projection. Never falls back to German for a missing translation; never writes files.
 * options.fingerprints=false skips the review contract (fields carry no fingerprints, no sourceFingerprint): only for
 * disposable live previews, whose dev server does not verify evidence. */
export function project(schema, source, target, locale, dependencies = {}, options = {}) {
  if (!['en', 'nl'].includes(locale)) throw Error(`Unsupported target locale: ${locale}`);
  const tree = {...policyTree(schema)};
  if(tree.properties){tree.properties={...tree.properties};for(const key of ['translationSourceHash','translationContractVersion','translationEvidence','translationReview'])delete tree.properties[key];}
  const clean=data=>Object.fromEntries(Object.entries(data).filter(([key])=>!['translationSourceHash','translationContractVersion','translationEvidence','translationReview'].includes(key)));
  source=clean(source);target=clean(target);
  const fields = [], sharedDifferences = [], globalDependencies = [];
  // Real schemas additionally enforce refinements; unknown fields are checked below BEFORE Zod can strip them.
  const walk = (original, de, translated, path, inheritedDependencies = []) => {
    if (de === undefined || de === null) {
      if (de === undefined && !original.optional || de === null && !original.nullable) throw Error(`Invalid source at ${pointer(path)}`);
      if (hasText(original)) {
        if (!equal(de, translated)) throw Error(`Orphan translation at ${pointer(path)}`);
        fields.push({address: pointer(path), path, present: de !== undefined, optional: original.optional, nullable: original.nullable, value: de, target: translated, dependencies: inheritedDependencies});
      } else if (!equal(de, translated)) sharedDifferences.push({address: pointer(path), source: de, target: translated});
      return de;
    }
    const node = selected(original, de, path);
    if (node.reference) globalDependencies.push(referenceDependency(node.reference, de, dependencies));
    if (node.kind === 'object') {
      if (typeof de !== 'object' || Array.isArray(de)) throw Error(`Invalid source at ${pointer(path)}`);
      for (const value of [de, translated]) if (value && typeof value === 'object') for (const key of Object.keys(value)) {
        if (!Object.hasOwn(node.properties, key)) throw Error(`Unknown i18n field: ${pointer([...path, key])}`);
      }
      if (translated !== undefined && (translated === null || typeof translated !== 'object' || Array.isArray(translated))) throw Error(`Invalid translation at ${pointer(path)}`);
      const fact = structuredFactDependency(de, dependencies, locale);
      if (fact) globalDependencies.push(fact);
      let reviewDependencies = inheritedDependencies;
      if (node.media) {
        const sourcePath = node.media.shape.source;
        reviewDependencies = [...inheritedDependencies, {owner: 'media-content', address: pointer([...path, ...sourcePath]), meaning: sourcePath.reduce((v, key) => v?.[key], de)}];
      }
      const out = {};
      for (const [key, child] of Object.entries(node.properties)) {
        const projected = walk(child, de[key], translated?.[key], [...path, key], reviewDependencies);
        if (Object.hasOwn(de, key)) out[key] = projected;
      }
      return out;
    }
    if (node.kind === 'array' || node.kind === 'tuple') {
      if (!Array.isArray(de)) throw Error(`Invalid source list at ${pointer(path)}`);
      if (translated !== undefined && !Array.isArray(translated)) throw Error(`Invalid translated list at ${pointer(path)}`);
      if (node.kind === 'array' && hasText(node.element)) {
        const index = (items, label) => {
          const byKey = new Map();
          for (const item of items ?? []) {
            if (!item || typeof item._key !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(item._key)) throw Error(`Missing or invalid _key in ${label} at ${pointer(path)}`);
            if (byKey.has(item._key)) throw Error(`Duplicate _key at ${pointer(path)}: ${item._key}`);
            byKey.set(item._key, item);
          }
          return byKey;
        };
        const originals = index(de, 'source'), targets = index(translated, 'translation');
        if ([...targets.keys()].some(key => !originals.has(key))) throw Error(`Orphan translation key at ${pointer(path)}`);
        return de.map(item => walk(node.element, item, targets.get(item._key), [...path, '@' + item._key], inheritedDependencies));
      }
      return de.map((item, i) => walk(node.element ?? node.items[i], item, translated?.[i], [...path, i], inheritedDependencies));
    }
    if (!matches(node, de)) throw Error(`Invalid source value at ${pointer(path)}`);
    if (node.mode === 'shared') {
      if (!equal(de, translated)) sharedDifferences.push({address: pointer(path), source: de, target: translated});
      return structuredClone(de);
    }
    if (translated === undefined || translated === null || !matches(node, translated)) {
      throw Error(`Missing or invalid ${locale} translation: ${pointer(path)}`);
    }
    const tokens = text => typeof text === 'string' ? [...text.matchAll(/\{\{([^{}]+)\}\}/g)].map(match => match[1]).sort() : [];
    // A translated date may choose long instead of numeric; fact identity stays the same.
    const identity = token => token.startsWith('project.') ? token.split('.').slice(0, 3).join('.') : token;
    const identities = text => [...new Set(tokens(text).map(identity))].sort();
    if (!equal(identities(de), identities(translated))) throw Error(`Fact token mismatch at ${pointer(path)}`);
    tokens(translated).forEach(token => tokenDependency(token, dependencies, locale));
    const facts = tokens(de).map(token => tokenDependency(token, dependencies, locale));
    fields.push({address: pointer(path), path, present: true, optional: original.optional, nullable: original.nullable, value: de, target: translated, dependencies: [...inheritedDependencies, ...facts]});
    return structuredClone(translated);
  };
  const projection = walk(tree, source, target, []);
  if (schema.safeParse) {
    schema.parse(source);
    // Shared values have already been projected, but constraints on translated prose still apply.
    schema.parse(projection);
  }
  for (const field of fields) { let value = projection; field.path = field.path.map(part => { const key = typeof part === 'string' && part.startsWith('@') && Array.isArray(value) ? value.findIndex(item => item._key === part.slice(1)) : part; value = value?.[key]; return key; }); }
  fields.sort((a, b) => a.address.localeCompare(b.address, 'en'));
  if (options.fingerprints === false) return {version: CONTRACT_VERSION, addressing: ADDRESSING, locale, projection, sharedDifferences,
    requiredTranslations: fields.filter(field => field.present).map(field => field.address), fields};
  // Every field carries the same global dependencies (whole referenced records): serialise each object once.
  const memo = new WeakMap(), key = value => canonical(value, memo);
  const globalKeys = new Map(globalDependencies.map(dependency => [key(dependency), dependency]));
  const globalSet = globalKeys.size ? sha256([...globalKeys.keys()].sort((a, b) => a.localeCompare(b, 'en')).join('\n')) : '';
  const contractFields = fields.map(field => {
    const merged = new Map(field.dependencies.map(dependency => [key(dependency), dependency]));
    for (const [k, dependency] of globalKeys) merged.set(k, dependency);
    const reviewDependencies = [...merged.entries()].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([, dependency]) => dependency);
    const own = canonical({address: field.address, present: field.present, optional: field.optional, nullable: field.nullable, value: field.value, dependencies: field.dependencies}, memo);
    const sourceFingerprint = cachedFieldFingerprint(own + '\u0000' + globalSet, () => fingerprint({address: field.address, present: field.present, optional: field.optional, nullable: field.nullable, value: field.value, dependencies: reviewDependencies}, memo));
    return {...field, dependencies: reviewDependencies, sourceFingerprint, targetFingerprint: fingerprint({present: field.present, value: field.target}, memo)};
  });
  const sourceFingerprint = fingerprint({version: CONTRACT_VERSION, addressing: ADDRESSING, fields: contractFields.map(({address, sourceFingerprint}) => ({address, sourceFingerprint}))});
  return {version: CONTRACT_VERSION, addressing: ADDRESSING, locale, projection, sharedDifferences,
    requiredTranslations: contractFields.filter(field => field.present).map(field => field.address), fields: contractFields, sourceFingerprint};
}

/** Versioned, in-memory migration evidence. Historical flags are retained solely as provenance. */
export function adoptionEvidence(result, legacy = {}) {
  return {version: CONTRACT_VERSION, addressing: ADDRESSING, locale: result.locale, sourceFingerprint: result.sourceFingerprint,
    legacy: structuredClone(legacy), fields: result.fields.map(({address, sourceFingerprint, targetFingerprint}) =>
      ({address, sourceFingerprint, targetFingerprint, status: 'adopted-existing'}))};
}

/** Compare explicit evidence. No sync/preview operation can manufacture a human review. */
export function reviewRequired(result, evidence) {
  if (evidence.version !== CONTRACT_VERSION || evidence.addressing !== ADDRESSING || evidence.locale !== result.locale) throw Error('Incompatible i18n evidence');
  const existing = new Map();
  for (const field of evidence.fields) {
    if (existing.has(field.address)) throw Error(`Duplicate i18n evidence: ${field.address}`);
    if (!['adopted-existing', 'reviewed', 'unreviewed'].includes(field.status)) throw Error(`Unknown i18n review status: ${field.status}`);
    existing.set(field.address, field);
  }
  const needed = [];
  for (const field of result.fields) {
    const previous = existing.get(field.address);
    existing.delete(field.address);
    if (!previous || previous.status === 'unreviewed' || previous.sourceFingerprint !== field.sourceFingerprint || previous.targetFingerprint !== field.targetFingerprint) needed.push(field.address);
  }
  if (existing.size) throw Error(`Orphan i18n evidence: ${[...existing.keys()].join(', ')}`);
  return needed;
}


/** Validate the raw file boundary before Zod can strip unknown properties. */
export function assertKnownFields(schema,data){
 const walk=(node,value,path=[])=>{
  if(value==null)return;node=selected(node,value,path);
  if(node.kind==='object'){
   for(const key of Object.keys(value))if(!Object.hasOwn(node.properties,key))throw Error('Unknown i18n field: '+pointer([...path,key]));
   for(const[key,child]of Object.entries(node.properties))walk(child,value[key],[...path,key]);
  }else if(node.kind==='array'&&Array.isArray(value)){
   const keyed=element=>!!element.properties?._key||element.options?.some(keyed);
   if(keyed(node.element)){const keys=new Set();for(const item of value){if(!item?._key)throw Error('Missing _key at '+pointer(path));if(keys.has(item._key))throw Error('Duplicate _key at '+pointer(path));keys.add(item._key);}}
   value.forEach((v,i)=>walk(node.element,v,[...path,i]));
  }
  else if(node.kind==='tuple'&&Array.isArray(value))value.forEach((v,i)=>walk(node.items[i],v,[...path,i]));
 };walk(policyTree(schema),data);return data;
}
export const parseContent=(schema,data)=>schema.parse(assertKnownFields(schema,data));
