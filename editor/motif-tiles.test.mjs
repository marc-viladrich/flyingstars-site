// AFE 0.6.0: Drohnenmotive als Vorschau-Zeilen (Hook listItemSummary) und als Optionen mit Gruppe, „ab N Drohnen“
// und 2D/3D in der nativen, durchsuchbaren Motiv-Auswahl (Vorschau dort vorerst aus, PICKER_PREVIEWS); dazu der schlanke Editor-Zustand (wireState → hydrateState) mit
// echten FlyingStars-Datensätzen.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createBrowserExtensionRegistry} from 'astro-frontend-editor/web/extensions.mjs';
import {choiceOptions,choicePresentation,filterChoices} from 'astro-frontend-editor/web/grouped-select.mjs';
import {hydrateState} from 'astro-frontend-editor/web/wire-state.mjs';
import {wireState} from 'astro-frontend-editor/runtime';
import browser from './design/browser-site.mjs';
import {listItemSummary,motifOptions,KIND_LABELS,MOTIFS_RECORD,PLAYLISTS_RECORD,PICKER_PREVIEWS} from './extensions/flyingstars/web/motif-picker.mjs';
import {MOTIF_KIND_LABELS} from '../src/schemas/motifs-registry.mjs';
import {createConfiguratorPlaylistsSchema} from '../src/schemas/configurator-playlists.mjs';
import registry from '../src/content/motifs-registry.json' with {type: 'json'};
import playlists from '../src/content/configurator-playlists.json' with {type: 'json'};

const root = fileURLToPath(new URL('../', import.meta.url));
const records = {[MOTIFS_RECORD]: {id: MOTIFS_RECORD, data: registry}, [PLAYLISTS_RECORD]: {id: PLAYLISTS_RECORD, data: playlists}};
const helpers = {record: (id) => records[id]};
const ARTS = new Set(['2D', '3D', '3D+']);
// view-state.mjs listSummary: nur Strings (muted: boolean), Titel oder Bild Pflicht
const valid = (summary) => summary && typeof summary.title === 'string' && summary.title.trim()
  && ['subtitle', 'thumb', 'badge'].every((k) => summary[k] === undefined || summary[k] === null || typeof summary[k] === 'string')
  && (summary.muted === undefined || typeof summary.muted === 'boolean');

test('Browser-Erweiterung registriert listItemSummary; AFE fragt den Hook für Motivzeilen und lässt andere Listen in Ruhe', () => {
  const extensions = createBrowserExtensionRegistry(browser);
  const list = playlists.playlists[0], item = list.items[0];
  const summary = extensions.first('listItemSummary', records[PLAYLISTS_RECORD], ['playlists', 0, 'items', 0], item, 0, helpers);
  const motif = registry.motifs.find((m) => m.id === item.motifId);
  assert.ok(valid(summary));
  assert.equal(summary.thumb, `/vorschau/media/motive-previews/${motif.id}.svg`);
  assert.match(summary.badge, /^ab \d+ Drohnen$/);
  assert.equal(extensions.first('listItemSummary', {id: 'page/index', data: {}}, ['sections', 0], {type: 'hero'}, 0, helpers), undefined);
  assert.equal(extensions.first('listItemSummary', records[PLAYLISTS_RECORD], ['playlists', 0, 'items', 0, 'excludeTiers', 0], 'SPARK', 0, helpers), undefined);
});

test('jede Zeile in Konfigurator-Anlässe und Drohnenmotive hat Vorschau, Name, „ab N Drohnen“ und einen Zustand', () => {
  assert.deepEqual(KIND_LABELS, MOTIF_KIND_LABELS);
  playlists.playlists.forEach((list, p) => {
    const row = listItemSummary(records[PLAYLISTS_RECORD], ['playlists', p], list, p, helpers);
    assert.ok(valid(row) && row.thumb, list.id);
    assert.match(row.subtitle, new RegExp(`von ${list.items.length} Motiven`));
    list.items.forEach((item, i) => {
      const s = listItemSummary(records[PLAYLISTS_RECORD], ['playlists', p, 'items', i], item, i, helpers);
      const motif = registry.motifs.find((m) => m.id === item.motifId);
      assert.ok(valid(s), `${list.id}/${item.motifId}`);
      assert.equal(s.title, motif.name?.de || motif.technical.label);
      assert.equal(s.badge, `ab ${Math.max(motif.minDrones ?? 0, motif.technical.minPointsFloor, item.minDronesOverride ?? 0)} Drohnen`);
      assert.equal(s.muted, item.enabled === false || motif.enabled === false);
    });
  });
  registry.motifs.forEach((motif, i) => {
    const s = listItemSummary(records[MOTIFS_RECORD], ['motifs', i], motif, i, helpers);
    assert.ok(valid(s) && existsSync(path.join(root, 'public', s.thumb.replace(/^\/vorschau/, ''))), motif.id);
    assert.ok(s.subtitle.startsWith(MOTIF_KIND_LABELS[motif.technical.kind]), motif.id);
  });
  // abgeschaltete Zeile, unbekannte ID, höhere Schwelle im Anlass
  const id = registry.motifs[0].id;
  assert.equal(listItemSummary(records[PLAYLISTS_RECORD], ['playlists', 0, 'items', 0], {motifId: id, enabled: false}, 0, helpers).muted, true);
  assert.equal(listItemSummary(records[PLAYLISTS_RECORD], ['playlists', 0, 'items', 0], {motifId: 'gibt-es-nicht', enabled: true}, 0, helpers).muted, true);
  assert.equal(listItemSummary(records[PLAYLISTS_RECORD], ['playlists', 0, 'items', 0], {motifId: id, enabled: true, minDronesOverride: 999}, 0, helpers).badge, 'ab 999 Drohnen');
});

test('Motiv-Auswahl: Schema und Widget liefern Gruppe, „ab N Drohnen“ und 2D/3D für jede Option; durchsuchbare Liste statt Kachelwand', () => {
  const schema = createConfiguratorPlaylistsSchema();
  const field = schema.shape.playlists.element.shape.items.element.shape.motifId;
  const declared = field.meta()['x-afe'].choices, values = registry.motifs.map((m) => m.id);
  const extensions = createBrowserExtensionRegistry(browser);
  const widget = extensions.widgets[field.meta()['x-afe'].widget];
  const extra = widget.choices(records[PLAYLISTS_RECORD], {path: ['playlists', 0, 'items', 0, 'motifId']}, helpers).options;
  // preview liefert motifOptions; die Auswahl bekommt sie erst, wenn AFE große Mengen nicht mehr als Kacheln zeigt
  assert.equal(PICKER_PREVIEWS, false);
  assert.deepEqual(extra, motifOptions(registry).map(({preview: _p, ...o}) => ({...o, open: undefined, openLabel: 'Drohnenmotive öffnen'})));
  assert.ok(motifOptions(registry).every((o) => o.preview === `/vorschau/media/motive-previews/${o.value}.svg`));
  // wie web/editor.js enumOptions: Enum-Werte, x-afe.choices, Widget-Optionen
  const options = choiceOptions(values, {meta: declared, extra});
  assert.equal(options.length, registry.motifs.length);
  for (const option of options) {
    const motif = registry.motifs.find((m) => m.id === option.value);
    assert.equal(option.label, motif.name?.de || motif.technical.label);
    assert.ok(Object.values(MOTIF_KIND_LABELS).includes(option.group), option.value);
    assert.match(option.badge, /^ab \d+ Drohnen$/);
    // 2D/3D/3D+ aus technical.stufe; Logos und einige prozedurale Motive haben keine Stufe
    if (motif.technical.stufe) assert.equal(option.meta.split(' · ')[0], motif.technical.stufe, option.value);
    else assert.ok(!option.meta || option.meta === 'gesperrt', option.value);
    assert.ok(!motif.technical.stufe || ARTS.has(motif.technical.stufe), option.value);
  }
  assert.deepEqual([...new Set(options.map((o) => o.group))].sort(), Object.values(MOTIF_KIND_LABELS).sort());
  // 192 Motive: durchsuchbare, gruppierte Liste statt Kachelwand (mit preview wählt AFE 0.6.0 immer Kacheln)
  assert.equal(choicePresentation(options).mode, 'select');
  assert.equal(choicePresentation(motifOptions(registry)).mode, 'tiles');
  // Suche über Name und Gruppe
  assert.ok(filterChoices(options, 'echte show').flatMap((g) => g.options).every((o) => o.group === 'Echte Show'));
  // Ohne Browser-Erweiterung bleibt die Auswahl gruppiert und durchsuchbar
  const plain = choiceOptions(values, {meta: declared});
  assert.ok(plain.every((o) => o.group && o.badge && !o.preview));
  assert.equal(choicePresentation(plain).mode, 'select');
});

test('schlanker Editor-Zustand: echte Motiv-Datensätze kommen ohne Beschreibungen und werden im Browser lazy beschrieben', async (t) => {
  const {i18nFixture} = await import('./i18n-test-fixture.mjs');
  const {store} = await i18nFixture(t);
  t.after(() => store.sync.close());
  const state = await store.state();
  const lean = JSON.parse(JSON.stringify(wireState(state)));
  for (const id of [MOTIFS_RECORD, PLAYLISTS_RECORD]) {
    const wire = lean.records.find((r) => r.id === id);
    assert.ok(wire.schemaRef && !('fields' in wire) && !('containers' in wire) && !('schema' in wire), id);
  }
  const hydrated = hydrateState(lean), byId = (id) => hydrated.records.find((r) => r.id === id);
  const lists = byId(PLAYLISTS_RECORD), motifs = byId(MOTIFS_RECORD);
  assert.equal(Object.keys(lists).includes('fields'), false, 'Beschreibungen sind nicht aufzählbar');
  const full = state.records.find((r) => r.id === PLAYLISTS_RECORD);
  // Der Server zählt fehlende optionale Felder (minDronesOverride) zu fields, der Browser zu optionalFields
  const key = (f) => JSON.stringify(f.path ?? f);
  const described = new Set([...lists.fields, ...lists.optionalFields].map(key));
  assert.deepEqual(full.fields.map(key).filter((k) => !described.has(k)), []);
  assert.ok(lists.fields.length > 0 && lists.fields.every((f) => full.fields.some((g) => key(g) === key(f))));
  // der Wurzel-Container [] steht nur in der Server-Beschreibung
  const nested = (list) => list.map((c) => c.path).filter((p) => p.length);
  assert.deepEqual(nested(lists.containers), nested(full.containers));
  const motifField = lists.fields.find((f) => f.path.join('/') === 'playlists/0/items/0/motifId');
  assert.equal(motifField.kind, 'enum');
  assert.equal(motifField['x-afe'].widget, 'flyingstars/motif-picker');
  assert.ok(motifs.containers.some((c) => c.path.join('/') === 'motifs'));
  // der Hook liest die hydrierten Datensätze
  const live = {record: byId};
  const s = listItemSummary(lists, ['playlists', 0, 'items', 0], lists.data.playlists[0].items[0], 0, live);
  assert.match(s.thumb, /^\/vorschau\/media\/motive-previews\/[a-z0-9-]+\.svg$/);
  const wireBytes = JSON.stringify(lean).length, fullBytes = JSON.stringify(state).length;
  assert.ok(wireBytes < fullBytes / 2, `schlanker Zustand ${wireBytes} B gegenüber ${fullBytes} B`);
});
