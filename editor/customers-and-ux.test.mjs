import './test/register-browser-site.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { schemaDescription } from 'astro-frontend-editor/runtime/extensions';
import { createBrowserExtensionRegistry } from 'astro-frontend-editor/web/extensions.mjs';
import { loadCustomers, listCustomers, customer } from '../src/content/customers.mjs';
import { resolveSharedList } from '../src/content/shared-lists.mjs';
import { customerSchema } from '../src/schemas/customer.mjs';
import { sectionSchema, editorLabelGaps } from '../src/schemas/content-schema.mjs';
import { loadIconCatalog, clearIconCatalogCache } from './design/icon-catalog.mjs';
import { templates, SECTION_CATEGORIES, SECTION_PICKER_META } from './design/templates.mjs';
import definitions, { tokenCatalog, resolveToken, recordScope } from './design/browser-site.mjs';
import { createFlyingStarsAdapter } from './flyingstars-adapter.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

test('customers collection: 19+ JSON records load cleanly, zero missing logo files, Bentley keeps detail:true', () => {
  const customers = loadCustomers();
  const ids = Object.keys(customers);
  assert.ok(ids.length >= 19, `expected >= 19 customers, got ${ids.length}`);
  const onDisk = readdirSync(path.join(root, 'src/content/customers')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  assert.deepEqual([...ids].sort(), onDisk);
  for (const entry of listCustomers()) {
    assert.ok(customerSchema.safeParse({ name: entry.name, logo: entry.logo, detail: entry.detail, ...(entry.href ? { href: entry.href } : {}), order: entry.order }).success, entry.id);
    if (entry.logo.src.startsWith('/brand/logos/')) {
      assert.ok(existsSync(path.join(root, 'public', entry.logo.src)), `missing logo file ${entry.logo.src}`);
    } else if (entry.logo.src.startsWith('/media/wordpress/')) {
      const wpFile = path.join(root, 'src/assets/wordpress', path.basename(entry.logo.src));
      assert.ok(existsSync(wpFile), `missing wordpress logo ${entry.logo.src}`);
      assert.ok(entry.logo.width > 0 && entry.logo.height > 0, `${entry.id} missing dimensions`);
    }
  }
  assert.equal(customer('bentley').detail, true);
  assert.equal(customer('eon').detail, false);
  assert.throws(() => customer('unbekannt'), /Unbekannter Kunde/);
});

test('all 15 logoBar page YAMLs use customers references resolving to real customer records', async () => {
  const site = await createFlyingStarsAdapter(root);
  const customers = loadCustomers();
  const pageFiles = [
    'index.yaml', 'drohnenshow-indoor.yaml', 'drohnenshow-werbung.yaml', 'referenzen.yaml', 'drohnenshow-hochzeit.yaml',
  ].flatMap((p) => [p, `en/${p}`, `nl/${p}`]);

  for (const rel of pageFiles) {
    const data = parse(readFileSync(path.join(root, 'src/content/pages', rel), 'utf8'));
    const bar = data.sections.find((s) => s.type === 'logoBar');
    assert.ok(bar, `${rel} should have a logoBar`);
    assert.equal(bar.customerList.list, 'customer-logos');
    const ids = resolveSharedList(bar.customerList);
    assert.ok(ids.length > 0, `${rel} should reference customers`);
    assert.equal(bar.logos, undefined, `${rel} should not duplicate inline logos[]`);
    for (const id of ids) {
      assert.ok(Object.hasOwn(customers, id), `${rel}: unknown customer ${id}`);
      const source = site.sourceFor(`customer/${id}`);
      assert.equal(source?.address?.collection, 'customers');
      assert.equal(source?.address?.id, id);
    }
  }

  // Deletion guard: referenced customer is reported; unreferenced customer can be deleted.
  const browser = createBrowserExtensionRegistry(definitions);
  assert.equal(recordScope('customer/eon'), 'shared');
  assert.equal(browser.first('referencePrefix', { collection: 'customers', encoding: 'id' }), 'customer/');
  assert.equal(browser.first('recordKinds')['customer/'][2], 'Kunden');
  assert.equal(browser.first('recordKinds')['playlist/'][2], 'Konfigurator-Motivlisten');
  assert.equal(site.extensions.first('title', { id: 'site/configurator-playlists' }, {}), 'Konfigurator-Motivlisten');

  const pages = [{ id: 'page/index', type: 'page', data: { sections: [{ type: 'logoBar', customers: ['eon'] }] } }];
  assert.deepEqual(site.extensions.first('references', pages, { id: 'customer/eon', address: { collection: 'customers', id: 'eon' } }), ['page/index']);
  assert.deepEqual(site.extensions.first('references', pages, { id: 'customer/unused', address: { collection: 'customers', id: 'unused' } }), []);
  assert.equal(browser.some('canDelete', { id: 'customer/unused' }, pages), true);
  assert.equal(browser.some('canDelete', { id: 'customer/eon' }, pages), false);
  assert.equal(browser.some('canDelete', { id: 'page/index' }, pages), false);
});

test('media schema accepts sanitized SVG uploads and activates logoMediaHooks automatically', async () => {
  const site = await createFlyingStarsAdapter(root);
  const mediaSchema = site.types.find((t) => t.prefix === 'media').schema;
  const hash = 'a'.repeat(64);
  assert.equal(mediaSchema.safeParse({ title: 'Logo', src: `/brand/logos/${hash}.svg`, defaultAlt: '', width: 120, height: 40, mime: 'image/svg+xml' }).success, true);
  assert.equal(mediaSchema.safeParse({ title: 'Asset SVG', src: `/assets/${hash}.svg`, defaultAlt: '', width: 120, height: 40, mime: 'image/svg+xml', folder: 'Logos' }).success, true);
  const policy = site.extensions.require('mediaPolicy');
  assert.equal(policy.mime.test('image/svg+xml'), true);
  const written = policy.write({ mime: 'image/svg+xml', src: `/assets/${hash}.svg`, title: 'Test', width: 100, height: 50 }, 'req-1');
  assert.equal(written.file, `public/brand/logos/${hash}.svg`);
  assert.equal(written.data.src, `/brand/logos/${hash}.svg`);
});

test('icon-catalog loads >1,500 Lucide icons + all FlyingStars custom icons offline and caches in memory', async () => {
  clearIconCatalogCache();
  const catalog = loadIconCatalog(root);
  assert.strictEqual(loadIconCatalog(root), catalog, 'catalog must be cached in memory');
  assert.deepEqual(catalog.groups, ['FlyingStars', 'Lucide']);
  assert.ok(catalog.icons.length > 2000, `expected >2000 icons, got ${catalog.icons.length}`);
  const lucideCount = catalog.icons.filter((i) => i.group === 'Lucide').length;
  assert.ok(lucideCount > 1500, `expected >1500 Lucide icons, got ${lucideCount}`);

  const custom = catalog.icons.filter((i) => i.group === 'FlyingStars');
  const customNames = custom.map((i) => i.name);
  for (const name of ['eu', 'e-car', 'swiss', 'instagram', 'youtube', 'tiktok', 'facebook', 'whatsapp']) {
    assert.ok(customNames.includes(name), `missing FlyingStars icon ${name}`);
  }
  // FlyingStars group appears first
  assert.equal(catalog.icons[0].group, 'FlyingStars');
  // Unique names, valid nodes & SVG strings
  const seen = new Set();
  for (const icon of catalog.icons) {
    assert.ok(!seen.has(icon.name), `duplicate icon ${icon.name}`);
    seen.add(icon.name);
    assert.ok(Array.isArray(icon.nodes) && icon.nodes.length > 0, `missing nodes on ${icon.name}`);
    assert.match(icon.svg, /^<svg\b[\s\S]*<\/svg>$/, `invalid svg on ${icon.name}`);
  }

  // Adapter hook (when supported by AFE 0.7.0) returns the same catalog
  const site = await createFlyingStarsAdapter(root);
  if (site.extensions.definitions.some((ext) => ext.hooks.iconCatalog)) {
    assert.strictEqual(await site.extensions.first('iconCatalog'), catalog);
  }
});

test('all 7 Lucide icon fields in content-schema carry format:"icon" and editorLabelGaps is empty', () => {
  assert.deepEqual(editorLabelGaps, { missing: [], conflicts: [] });
  const sectionByType = (type) => schemaDescription(sectionSchema.options.find((o) => o.shape.type.value === type));
  assert.equal(sectionByType('sustainability').properties.icon.format, 'icon');
  assert.equal(sectionByType('steps').properties.steps.element.properties.icon.format, 'icon');
  assert.equal(sectionByType('location').properties.places.element.properties.icon.format, 'icon');
  assert.equal(sectionByType('landingPrice').properties.factors.element.properties.icon.format, 'icon');
  assert.equal(sectionByType('landingSite').properties.safeguards.element.properties.icon.format, 'icon');
  assert.equal(sectionByType('landingBento').properties.lead.properties.icon.format, 'icon');
  assert.equal(sectionByType('landingBento').properties.items.element.properties.icon.format, 'icon');
  // Enum qualityItem.icon must remain an enum, not a Lucide icon picker
  assert.equal(sectionByType('logoBar').properties.quality.element.properties.icon.kind, 'enum');
  assert.notEqual(sectionByType('logoBar').properties.quality.element.properties.icon.format, 'icon');
});

test('templates() categorizes all 35 sections with wireframes and returns 4 schema-valid pageTemplates', async () => {
  const site = await createFlyingStarsAdapter(root);
  const pageRecords = readdirSync(path.join(root, 'src/content/pages'))
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => ({ id: `page/${f.slice(0, -5)}`, type: 'page', data: parse(readFileSync(path.join(root, 'src/content/pages', f), 'utf8')) }));
  const pool = [];
  const collect = (v) => { pool.push(v); if (v && typeof v === 'object') Object.values(v).forEach(collect); };
  pageRecords.forEach((r) => collect(r.data));

  const out = templates({ site }, pageRecords, pool);
  assert.equal(out.sections.length, 35);
  assert.equal(Object.keys(SECTION_PICKER_META).length, 35);
  for (const section of out.sections) {
    assert.ok(SECTION_CATEGORIES.includes(section.category), `${section.type}: invalid category ${section.category}`);
    assert.ok(typeof section.wireframe === 'string' && section.wireframe.length > 0, `${section.type}: missing wireframe`);
    assert.match(section.wireframeSvg, /^<svg\b[\s\S]*<\/svg>$/, `${section.type}: missing wireframeSvg`);
  }

  assert.equal(out.pageTemplates.length, 4);
  assert.deepEqual(out.pageTemplates.map((t) => t.label), [
    'Anlass-Landingpage',
    'Leistungsseite',
    'Kampagnen-Landingpage',
    'Leere Seite',
  ]);
  for (const tpl of out.pageTemplates) {
    assert.ok(tpl.sections.length >= 1, `${tpl.id}: needs at least 1 section`);
    const keys = new Set();
    for (const sec of tpl.sections) {
      assert.ok(sectionSchema.safeParse(sec).success, `${tpl.id} -> ${sec.type} failed sectionSchema.parse`);
      assert.ok(!keys.has(sec._key), `${tpl.id}: duplicate section _key ${sec._key}`);
      keys.add(sec._key);
    }
  }
});

test('tokenCatalog & resolveToken resolve live values across all namespaces and reflect unsaved edits', () => {
  const catalogDe = tokenCatalog([], 'de');
  assert.ok(catalogDe.length > 30, `expected >30 tokens, got ${catalogDe.length}`);
  const namespaces = new Set(catalogDe.map((t) => t.namespace));
  assert.deepEqual([...namespaces].sort(), ['contact', 'duration', 'facts', 'offer', 'price', 'project']);
  for (const entry of catalogDe) {
    assert.ok(entry.token && entry.namespace && entry.groupLabel && entry.label);
    assert.ok(typeof entry.previewValue === 'string' && entry.previewValue.length > 0, entry.token);
    assert.ok(entry.ownerId.startsWith('site/'), entry.token);
    assert.ok(Array.isArray(entry.ownerPath) && entry.ownerPath.length > 0, entry.token);
  }

  // Live edit in records updates previewValue immediately
  const liveRecords = [
    { id: 'site/contact', data: { email: 'live@flyingstars.art', phone: '0201 123 456', mobile: '0157 000 111' } },
    { id: 'site/price-model', data: { base: { price: 8500, drones: 100 }, perDrone: 80, drones: { min: 100, max: 1500 }, tiers: [{ id: 'freie-hand', surcharge: 0 }, { id: 'gemeinsam', surcharge: 3100 }, { id: 'detail', surcharge: 9900 }], discounts: { early: { percent: 12, minDrones: 150 } } } },
    { id: 'site/show-duration', data: { outdoor: { min: 11, max: 24, typical: 14 }, indoor: { min: 5, max: 8 } } },
    { id: 'site/business-facts', data: { showsFloor: { value: 200, unit: 'Shows' }, maxShowDrones: { value: 1000, unit: 'Drohnen' }, renewablePercent: { value: 100, unit: 'percent' }, responseHours: { value: 36, unit: 'hours' }, planningWeeksMin: { value: 2, unit: 'Wochen' }, planningWeeksMax: { value: 9, unit: 'Wochen' }, setupLeadHours: { value: 4.5, unit: 'hours' }, offerDronesMin: { value: 120, unit: 'Drohnen' }, offerDronesMax: { value: 1200, unit: 'Drohnen' } } },
    { id: 'site/project-facts', data: { airpower24: { date: '2024-09-05', client: 'Air Power Live', drones: 250 } } },
  ];

  const phone = resolveToken('{{contact.phone.international}}', liveRecords, 'de');
  assert.equal(phone.previewValue, '+49 201 123456');
  assert.equal(phone.ownerId, 'site/contact');
  assert.deepEqual(phone.ownerPath, ['phone']);

  const priceFrom = resolveToken('price.from', liveRecords, 'de');
  assert.match(priceFrom.previewValue, /8\.500/);
  assert.equal(priceFrom.ownerId, 'site/price-model');
  assert.deepEqual(priceFrom.ownerPath, ['base', 'price']);

  const dur = resolveToken('duration.outdoor.min', liveRecords, 'de');
  assert.equal(dur.previewValue, '11');
  assert.deepEqual(dur.ownerPath, ['outdoor', 'min']);

  const proj = resolveToken('project.airpower24.drones', liveRecords, 'de');
  assert.equal(proj.previewValue, '250');
  assert.equal(proj.ownerId, 'site/project-facts');
  assert.deepEqual(proj.ownerPath, ['airpower24', 'drones']);

  const projDateEn = resolveToken('project.airpower24.date.long', liveRecords, 'en');
  assert.match(projDateEn.previewValue, /5 September 2024/);

  const showsPlus = resolveToken('{{facts.showsFloor.plus}}', liveRecords, 'de');
  assert.equal(showsPlus.previewValue, '200+');
  assert.equal(showsPlus.groupLabel, 'Geschäftsfakten');
  assert.equal(showsPlus.ownerId, 'site/business-facts');
  assert.deepEqual(showsPlus.ownerPath, ['showsFloor', 'value']);

  const maxDrones = resolveToken('facts.maxShowDrones', liveRecords, 'de');
  assert.equal(maxDrones.previewValue, '1000');
  assert.deepEqual(maxDrones.ownerPath, ['maxShowDrones', 'value']);

  assert.equal(resolveToken('facts.renewablePercent', liveRecords, 'de').previewValue, '100 %');
  assert.equal(resolveToken('facts.renewablePercent', liveRecords, 'en').previewValue, '100%');
  assert.equal(resolveToken('facts.responseHours.hours', liveRecords, 'de').previewValue, '36 h');
  assert.equal(resolveToken('facts.responseHours.hours', liveRecords, 'nl').previewValue, '36 u');
  assert.equal(resolveToken('facts.setupLeadHours', liveRecords, 'de').previewValue, '4,5');
  assert.equal(resolveToken('facts.setupLeadHours', liveRecords, 'en').previewValue, '4.5');
  assert.equal(resolveToken('facts.setupLeadHours.hours', liveRecords, 'de').previewValue, '4,5 h');
  assert.equal(resolveToken('facts.setupLeadHours.hours', liveRecords, 'en').previewValue, '4.5 h');
  assert.equal(resolveToken('facts.setupLeadHours.hours', liveRecords, 'nl').previewValue, '4,5 u');
  assert.equal(resolveToken('facts.planningWeeksMin', liveRecords, 'de').previewValue, '2');
  assert.equal(resolveToken('facts.planningWeeksMax', liveRecords, 'de').previewValue, '9');
  assert.equal(resolveToken('facts.offerDronesMin', liveRecords, 'de').previewValue, '120');
  assert.equal(resolveToken('facts.offerDronesMax.plus', liveRecords, 'de').previewValue, '1200+');
  for (const expected of ['facts.planningWeeksMin', 'facts.planningWeeksMax', 'facts.setupLeadHours', 'facts.setupLeadHours.hours', 'facts.responseHours.hours', 'facts.offerDronesMin', 'facts.offerDronesMax', 'facts.offerDronesMax.plus']) {
    assert.ok(catalogDe.some(c => c.token === expected), `tokenCatalog enthält ${expected}`);
  }

  assert.equal(resolveToken('unknown.token', liveRecords, 'de'), null);
});
