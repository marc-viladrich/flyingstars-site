import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { createFlyingStarsAdapter } from '../editor/flyingstars-adapter.mjs';
import browser from '../editor/design/browser-site.mjs';
import { CUSTOMERS } from '../src/content/customers.mjs';
import { PRESS_MEDIA } from '../src/content/press.mjs';
import { SHARED_LISTS, resolveSharedList } from '../src/content/shared-lists.mjs';
import { referenceDependency } from '../src/i18n/contract-dependencies.mjs';
import { sectionSchema } from '../src/schemas/content-schema.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const site = await createFlyingStarsAdapter(root);
const standard = 'eon nfl rewe spotify loreal bosch amazon mckinsey puma prada volkswagen red-bull bulgari ford siemens lamborghini deutsche-umwelthilfe bentley abus';
const press = 'zdf wdr ntv waz heise ndr tagesspiegel';
const pages = [
  ['index', standard, press],
  ['drohnenshow-indoor', standard, press],
  ['drohnenshow-werbung', 'ford volkswagen puma prada loreal spotify siemens eon rewe bosch amazon mckinsey bulgari nfl', press],
  ['drohnenshow-hochzeit', 'bulgari prada loreal spotify volkswagen rewe', press + ' hochzeitsportal24'],
  ['referenzen', 'eon rewe spotify loreal bosch amazon nfl mckinsey puma prada volkswagen bulgari ford siemens deutsche-umwelthilfe', ''],
];

for (const [slug, customers, media] of pages) for (const locale of ['de', 'en', 'nl']) {
  test(`${locale}/${slug} preserves both ordered lists and their inheritance`, () => {
    const file = site.sourceFor('page/' + (locale === 'de' ? '' : locale + '/') + slug).file;
    const bars = parse(readFileSync(root + file, 'utf8')).sections.filter(s => s.type === 'logoBar');
    assert.equal(bars.length, 1);
    for (const key of ['customers', 'pressItems', 'logos']) assert.ok(!Object.hasOwn(bars[0], key));
    const bar = sectionSchema.parse(bars[0]);
    for (const [placement, list, expected, inherited] of [
      [bar.customerList, 'customer-logos', customers, customers === standard],
      [bar.pressList, 'press-logos', media, media === press],
    ]) {
      const ids = expected ? expected.split(' ') : [];
      assert.deepEqual(placement, inherited ? {list} : {list, override: ids});
      assert.deepEqual(resolveSharedList(placement), ids);
      for (const id of ids) {
        if (list === 'customer-logos') assert.ok(CUSTOMERS[id], id);
        else assert.ok(PRESS_MEDIA[id]?.note[locale], id);
      }
    }
  });
}

test('press records preserve permissions, lettering and localized tooltips', () => {
  const notes = {
    zdf: '1, 2 oder 3', wdr: ['Fernsehen und Interviews', 'TV and interviews', 'Televisie en interviews'],
    ntv: 'Startup News', waz: 'Ruhrorter Hafenfest', heise: ['Technische Innovation', 'Technical innovation', 'Technische innovatie'],
    ndr: 'Hallo Niedersachsen', tagesspiegel: '#BÖLLERCIAO', hochzeitsportal24: 'Featured on Hochzeitsportal24',
  };
  for (const [id, note] of Object.entries(notes)) {
    const medium = PRESS_MEDIA[id];
    assert.equal(medium.cleared, true);
    assert.equal(medium.knock, ['zdf', 'ntv'].includes(id));
    assert.equal(medium.logo, '/brand/logos/presse-' + id + (id === 'hochzeitsportal24' ? '.png' : '.svg'));
    assert.equal(Boolean(medium.href), ['ntv', 'waz', 'heise', 'tagesspiegel'].includes(id));
    assert.deepEqual(['de', 'en', 'nl'].map(lang => medium.note[lang]), Array.isArray(note) ? note : [note, note, note]);
  }
});

test('legacy fallback is used only without a placement, including when a page hides the list', () => {
  assert.deepEqual(resolveSharedList(undefined, ['legacy']), ['legacy']);
  assert.deepEqual(resolveSharedList({list: 'customer-logos', override: []}, ['legacy']), []);
  assert.throws(() => resolveSharedList({list: 'missing'}), /Unbekannte/);
  assert.throws(() => resolveSharedList({list: 'press-logos'}, [], SHARED_LISTS, 'customers'), /Falsche Sammlung/);
});

test('server and browser protect the actual owners of customer and press references', () => {
  const records = [
    ...Object.entries(SHARED_LISTS).map(([id, data]) => ({id: 'shared-list/' + id, type: 'shared-list', data})),
    {id: 'page/local', type: 'page', data: {sections: [{type: 'logoBar', customerList: {override: ['eon']}, pressList: {override: ['wdr', 'hochzeitsportal24']}}]}},
    {id: 'page/legacy', type: 'page', data: {sections: [{type: 'logoBar', customers: ['eon']}]}},
  ];
  for (const [id, owners] of [
    ['customer/eon', ['shared-list/customer-logos', 'page/local', 'page/legacy']],
    ['press/wdr', ['shared-list/press-logos', 'page/local']],
    ['press/hochzeitsportal24', ['page/local']],
    ['press/eon', []], ['customer/wdr', []],
  ]) {
    assert.deepEqual(site.extensions.first('references', records, {id}), owners);
    assert.equal(browser[0].hooks.canDelete({id}, records), owners.length === 0);
  }
  assert.equal(browser[0].hooks.canDelete({id: 'shared-list/press-logos'}, records), false);
});

test('record changes outside the page do not change its translation dependencies', () => {
  for (const [collection, id, data] of [['press', 'wdr', PRESS_MEDIA], ['shared-lists', 'press-logos', SHARED_LISTS]]) {
    const dependency = referenceDependency({collection, encoding: 'id'}, id, {[collection]: data});
    assert.deepEqual(dependency, {owner: collection, id, meaning: {id}});
  }
});

test('both placements expose the AFE owner, item identity and correct record permissions', () => {
  const shape = sectionSchema.options.find(s => s.shape.type.value === 'logoBar').shape;
  for (const [field, collection, defaultId, label] of [
    ['customerList', 'customers', 'customer-logos', 'Kunden-Logos'],
    ['pressList', 'press', 'press-logos', 'Presse-Logos'],
  ]) {
    const placement = shape[field].unwrap();
    assert.deepEqual(placement.parse({}), {list: defaultId});
    assert.deepEqual(placement.meta()['x-afe'].sharedList, {
      collection: 'shared-lists', defaultId, listField: 'list', itemsField: 'items', overrideField: 'override',
      itemCollection: collection, itemIdentity: 'id', label,
    });
    assert.deepEqual(placement.shape.override.unwrap().element.meta()['x-afe'].reference, {collection, encoding: 'id'});
    const source = site.sourceFor('shared-list/' + defaultId);
    assert.equal(source.address.collection, 'shared-lists');
    assert.equal(source.create, false);
    assert.equal(source.remove, false);
    assert.equal(site.extensions.first('title', source, SHARED_LISTS[defaultId]), label + ' (Standard)');
    assert.equal(browser[0].hooks.recordScope(source.id), 'shared');
  }
  const medium = site.sourceFor('press/wdr');
  assert.equal(medium.create, true);
  assert.equal(medium.remove, true);
  assert.equal(browser[0].hooks.recordScope(medium.id), 'shared');
  assert.equal(browser[0].hooks.referencePrefix(medium.address), 'press/');
});
