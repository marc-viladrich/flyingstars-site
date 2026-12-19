// Content source registry: which file holds which record, in which format, under which schema.
// Shared by the public build (content.ts → read-contracts.mjs), the i18n CLIs and the editor adapter
// (editor/flyingstars-adapter.mjs builds on it). Deliberately free of editor code: the public build
// must never import editor/* or astro-frontend-editor/runtime* (scripts/public-build-no-editor.test.mjs).
import path from 'node:path';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {z} from 'zod';
import {parse as parseYaml} from 'yaml';
import {fieldPolicy} from './field-policy.mjs';

/** Singleton documents outside the per-record collections. Order is irrelevant; ids are unique. */
const SINGLETONS = [
  ['site/occasions', 'occasions', 'src/content/occasions.json', 'occasionsSchema'],
  ['site/safety-concept', 'safetyConcept', 'src/content/safety-concept.json', 'safetyConceptSchema'],
  ['site/sustainability-pillars', 'sustainabilityPillars', 'src/content/sustainability-pillars.json', 'sustainabilityPillarsSchema'],
  ['site/project-facts', 'projectFacts', 'src/content/project-facts.json', 'projectFactsSchema'],
  ['site/business-facts', 'businessFacts', 'src/content/business-facts.json', 'businessFactsSchema'],
  ['site/show-extras', 'showExtras', 'src/content/show-extras.json', 'showExtrasSchema'],
  ['site/price-model', 'priceModel', 'src/content/price-model.json', 'priceModelSchema'],
  ['site/preview-policy', 'previewPolicy', 'src/content/preview-policy.json', 'previewPolicySchema'],
  ['site/show-duration', 'showDuration', 'src/content/show-duration.json', 'showDurationSchema'],
  ['site/contact', 'contact', 'src/content/contact.json', 'contactSchema'],
  ['site/navigation', 'siteNavigation', 'src/content/navigation.json', 'navigationSchema'],
  ['package/configuration', 'showPackages', 'src/content/show-packages.json', 'showPackagesSchema'],
  // Fünfter Wert: eigener Datensatztyp (Gruppe „Drohnenmotive“ bzw. „Konfigurator-Anlässe“ im Editor); die ID bleibt site/….
  ['site/motifs', 'motifsRegistry', 'src/content/motifs-registry.json', 'motifsRegistrySchema', 'motif'],
  ['site/configurator-playlists', 'configuratorPlaylists', 'src/content/configurator-playlists.json', 'configuratorPlaylistsSchema', 'playlist'],
];

/** Record id prefix per content collection directory (src/schemas/content-schema.mjs). */
export const COLLECTION_PREFIX = Object.freeze({pages: 'page', posts: 'post', projects: 'project', faq: 'faq'});

/** Same values as AFE's JSON/YAML/Markdown codecs produce (checked in editor/content-sources.test.mjs). */
export const sourceParsers = Object.freeze({
  json: (text) => JSON.parse(text),
  yaml: (text) => parseYaml(text, {uniqueKeys: true, strict: true}) ?? null,
  markdown(text) {
    const match = /^(﻿?---[ \t]*\r?\n)([\s\S]*?)(^---[ \t]*(?:\r?\n|$))/m.exec(text);
    if (!match || match.index !== 0) throw Error('Markdown benötigt YAML-Frontmatter.');
    const data = parseYaml(match[2], {uniqueKeys: true, strict: true});
    if (!data || Array.isArray(data) || typeof data !== 'object') throw Error('Frontmatter benötigt ein Objekt.');
    if (Object.hasOwn(data, 'body')) throw Error('Frontmatter darf das reservierte Feld body nicht enthalten.');
    return {...data, body: text.slice(match[0].length)};
  },
});

/** Loads the schemas from `root` (a test fixture may be a modified copy of the site). */
export async function createContentSources(root) {
  const load = (file) => import(/* @vite-ignore */ pathToFileURL(path.join(root, file)).href);
  const {contentSchemas} = await load('src/schemas/content-schema.mjs');
  const types = Object.entries(contentSchemas).map(([directory, schema]) => ({
    // An unknown collection directory is a schema error, never silently an FAQ record.
    prefix: COLLECTION_PREFIX[directory] ?? (() => { throw Error(`Unbekannte Inhaltssammlung: src/content/${directory}/ (COLLECTION_PREFIX in src/i18n/content-sources.mjs ergänzen)`); })(), directory,
    extension: directory === 'pages' ? 'yaml' : 'md', format: directory === 'pages' ? 'yaml' : 'markdown',
    schema: directory === 'pages' ? schema : schema.extend({body: fieldPolicy(z.string().describe('Artikeltext').meta({'x-afe': {format: 'markdown'}}), 'translatable')}).meta(schema.meta()),
    // Locale triplets and structural edits need coordinated review. The editor updates existing records only.
    title: directory,
  }));
  const {personSchema} = await load('src/schemas/person.mjs');
  types.push({prefix: 'person', directory: 'people', extension: 'json', format: 'json', title: 'Person', schema: personSchema});
  const {customerSchema} = await load('src/schemas/customer.mjs');
  types.push({prefix: 'customer', directory: 'customers', extension: 'json', format: 'json', title: 'Kunden', create: true, remove: true, schema: customerSchema});
  const {pressMediumSchema} = await load('src/schemas/press-medium.mjs');
  types.push({prefix: 'press', directory: 'press', extension: 'json', format: 'json', title: 'Pressemedien', create: true, remove: true, schema: pressMediumSchema});
  const {sharedListSchema} = await load('src/schemas/shared-list.mjs');
  types.push({prefix: 'shared-list', directory: 'shared-lists', extension: 'json', format: 'json', title: 'Gemeinsame Listen', create: false, remove: false, schema: sharedListSchema});
  types.push({prefix: 'media', directory: 'editor-media', extension: 'json', format: 'json', title: 'Mediathek', create: true, remove: true, schema: z.object({title: fieldPolicy(z.string(), 'translatable'), src: fieldPolicy(z.string().regex(/^\/(?:assets\/[a-f0-9]{64}\.(?:png|jpg|webp|svg)|brand\/logos\/[a-f0-9]{64}\.svg)$/), 'shared'), defaultAlt: fieldPolicy(z.string(), 'translatable'), width: fieldPolicy(z.number().int().positive(), 'shared'), height: fieldPolicy(z.number().int().positive(), 'shared'), mime: fieldPolicy(z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']), 'shared'), folder: fieldPolicy(z.string().optional().describe('Medienordner').meta({'x-afe': {label: 'Ordner', visibility: 'advanced'}}), 'shared')}).strict().meta({'x-afe': {collection: {label: 'Bild', title: ['title'], operations: ['create', 'update', 'delete']}}})});
  const recordId = /^(page|post|project|faq|media|person|customer|press|shared-list)\/((?:(?:en|nl)\/)?[a-z0-9]+(?:-[a-z0-9]+)*)$/;
  const schemas = {
    ...await load('src/schemas/navigation.mjs'), ...await load('src/schemas/show-packages.mjs'), ...await load('src/schemas/contact.mjs'),
    ...await load('src/schemas/show-duration.mjs'), ...await load('src/schemas/preview-policy.mjs'), ...await load('src/schemas/show-extras.mjs'),
    ...await load('src/schemas/price-model.mjs'), ...await load('src/schemas/business-facts.mjs'), ...await load('src/schemas/project-facts.mjs'),
    ...await load('src/schemas/shared-blocks.mjs'), ...await load('src/schemas/occasions.mjs'),
    ...await load('src/schemas/motifs-registry.mjs'), ...await load('src/schemas/configurator-playlists.mjs'),
  };
  const ui = JSON.parse(readFileSync(path.join(root, 'src/i18n/ui.json'), 'utf8'));
  const consentLabels = {
    title:'Überschrift',summary:'Einleitung',choices:'Beschriftung der Schaltergruppe',
    analytics:'Besucherstatistik',ads:'Werbung',privacy:'Link zum Datenschutz',
    reject:'Ablehnen',accept:'Akzeptieren',save:'Auswahl speichern',reopen:'Erneut öffnen',
    revision:'Geänderte Zwecke',storageError:'Hinweis bei Speicherfehler',
  };
  const consentGroups = {
    title:'Cookie-Banner · Texte',summary:'Cookie-Banner · Texte',choices:'Cookie-Banner · Texte',
    privacy:'Cookie-Banner · Texte',revision:'Cookie-Banner · Texte',storageError:'Cookie-Banner · Texte',
    analytics:'Cookie-Banner · Kategorien & Buttons',ads:'Cookie-Banner · Kategorien & Buttons',
    reject:'Cookie-Banner · Kategorien & Buttons',accept:'Cookie-Banner · Kategorien & Buttons',
    save:'Cookie-Banner · Kategorien & Buttons',reopen:'Cookie-Banner · Kategorien & Buttons',
  };
  const uiSchema = z.object(Object.fromEntries(Object.keys(ui).map(key=>{
    const suffix=key.startsWith('consent.')?key.slice(8):null;
    const label=suffix?consentLabels[suffix]??suffix:null;
    const group=suffix?consentGroups[suffix]??'Cookie-Banner · Texte':null;
    const message=z.object(Object.fromEntries(['de','en','nl'].map(locale=>{
      const text=fieldPolicy(z.string().min(1),'translatable');
      return [locale,label?text.describe(locale.toUpperCase()).meta({'x-afe':{translatable:true,label:locale.toUpperCase(),group}}):text];
    }))).strict();
    return [key,label?message.meta({'x-afe':{group,label,order:-1}}):message];
  }))).strict().meta({'x-afe': {derivedNote: 'Ändert diesen gemeinsamen Übersetzungswert an allen Stellen, die denselben Wörterbuchschlüssel verwenden.'}});
  const singletons = new Map(SINGLETONS.map(([id, collection, file, schemaName, prefix = id.split('/')[0]]) => {
    if (!schemas[schemaName]) throw Error(`Schema fehlt: ${schemaName}`);
    return [id, {id, prefix, address: {collection, id: 'configuration'}, file, locator: {kind: 'document'}, format: 'json', schema: schemas[schemaName]}];
  }));
  singletons.set('site/ui', {id: 'site/ui', prefix: 'site', address: {collection: 'siteUi', id: 'ui'}, file: 'src/i18n/ui.json', locator: {kind: 'document'}, format: 'json', schema: uiSchema});
  const byFile = new Map([...singletons.values()].map((source) => [source.file, source.id]));
  const sourceFor = (id) => {
    const singleton = singletons.get(id);
    if (singleton) return {...singleton};
    const match = recordId.exec(id);
    if (!match) return null;
    const type = types.find((t) => t.prefix === match[1]);
    return {...type, id, address: {collection: type.directory, id: match[2]}, locator: {kind: 'document'}, file: `src/content/${type.directory}/${match[2]}.${type.extension}`};
  };
  const sourcesFromFiles = (files) => files.flatMap((file) => {
    if (byFile.has(file)) return [sourceFor(byFile.get(file))];
    const type = types.find((t) => file.startsWith(`src/content/${t.directory}/`) && file.endsWith('.' + t.extension));
    if (!type) return [];
    const source = sourceFor(type.prefix + '/' + file.slice(`src/content/${type.directory}/`.length, -type.extension.length - 1));
    return source ? [source] : [];
  });
  return {types, recordId, sourceFor, sourcesFromFiles, singletonIds: [...singletons.keys()]};
}
