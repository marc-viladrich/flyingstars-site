// Wächter für die redaktionelle Motivauswahl (16.12.2026): show-configurator.js setzt die Anlässe aus
// configurator-playlists.json × motifs-registry.json × technischen Buildern zusammen.
// 1. Mit der Erstbefüllung entsteht exakt die Ausgabe des fest verdrahteten Stands vor der Umstellung (Commit b160fab1).
// 2.–4. Reihenfolge, Umhängen in einen anderen Anlass und Ausschalten wirken sauber, die Freischalt-Logik bleibt intakt.
// 5. Die Zod-Schemas lehnen unbekannte und doppelte Motive sowie zu niedrige Mindestzahlen ab.
// Dazu: Registry und Vorschaubilder sind mit den Buildern abgeglichen (scripts/sync-motifs-registry.mjs,
// scripts/generate-motif-previews.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync, statSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {projectOccasions, getConfiguratorContent, playable, unlockAt, LADDER, STAGES, UNLOCK, SHOW_LOGOS, OCCASIONS, CONFIGURATOR_FORM_MAP} from '../src/content/show-configurator.js';
import {motifsRegistrySchema} from '../src/schemas/motifs-registry.mjs';
import {createConfiguratorPlaylistsSchema, configuratorPlaylistsSchema} from '../src/schemas/configurator-playlists.mjs';
import registry from '../src/content/motifs-registry.json' with {type: 'json'};
import playlists from '../src/content/configurator-playlists.json' with {type: 'json'};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCALES = ['de', 'en', 'nl'];
const baseline = JSON.parse(gunzipSync(readFileSync(path.join(ROOT, 'scripts/fixtures/motifs-parity/baseline-b160fab1.json.gz'))).toString('utf8'));
const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().flatMap((k) => (v[k] === undefined ? [] : [[k, canon(v[k])]]))) : v;
const clone = (v) => structuredClone(v);
/** Registry der Erstbefüllung: alles freigegeben, keine redaktionellen Abweichungen, Referenzen der echten Logos. */
const seedRegistry = () => ({motifs: registry.motifs.map((m) => ({...clone(m), enabled: true, name: undefined, caption: undefined, minDrones: null, referenceSlug: baseline.seed.logoRefs[m.id] ?? null}))});
const seed = () => ({registry: seedRegistry(), playlists: clone(baseline.seed.playlists)});
const ids = (occasion) => occasion.motifs.map((m) => m.id);
const byId = (list, id) => list.find((o) => o.id === id);

const changedInputs = Object.entries(baseline.inputs).filter(([file, sha]) => createHash('sha256').update(readFileSync(path.join(ROOT, file))).digest('hex') !== sha).map(([file]) => file);

test('1. Erstbefüllung: exakt dieselben Anlässe, Motive, Reihenfolge, Schwellen, Texte und Freischaltungen wie vorher', (t) => {
  if (changedInputs.length) {
    // Die eingefrorene Ausgabe gilt für die Eingaben zum Zeitpunkt der Umstellung (Texte, Katalog, Paketbereiche).
    t.skip(`Eingaben seit der Umstellung geändert (${changedInputs.join(', ')}); Parität gilt für den Migrationsstand`);
    return;
  }
  for (const locale of LOCALES) assert.deepEqual(canon(projectOccasions(locale, seed())), baseline.output[locale].OCCASIONS, `Anlässe ${locale}`);
  for (const locale of LOCALES) assert.deepEqual(canon(getConfiguratorContent(locale).STEPS), baseline.output[locale].STEPS, `Pakete ${locale}`);
  assert.deepEqual(canon({LADDER, STAGES, UNLOCK, SHOW_LOGOS}), canon({LADDER: baseline.extra.LADDER, STAGES: baseline.extra.STAGES, UNLOCK: baseline.extra.UNLOCK, SHOW_LOGOS: baseline.extra.SHOW_LOGOS}));
  assert.deepEqual(CONFIGURATOR_FORM_MAP, Object.fromEntries(baseline.output.de.OCCASIONS.map((o) => [o.id, o.anlass])));
  // Freischalt-Leiter: für jedes Motiv und jede Art dieselbe Schwelle über den ganzen Regler.
  const before = baseline.output.de.OCCASIONS, after = projectOccasions('de', seed());
  for (const [i, occasion] of after.entries()) for (const [j, m] of occasion.motifs.entries()) {
    for (const drones of [100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200]) for (const tier of [undefined, 'SPARK', 'HORIZON', 'ODYSSEY']) {
      assert.equal(unlockAt(m, drones, tier), unlockAt(before[i].motifs[j], drones, tier), `${occasion.id}/${m.id} ${drones} ${tier}`);
    }
  }
});

test('1b. Die ausgelieferten Inhaltsdateien sind gültig und spielen dieselbe Folge wie die Erstbefüllung, solange niemand redigiert hat', () => {
  motifsRegistrySchema.parse(registry);
  configuratorPlaylistsSchema.parse(playlists);
  const live = canon(OCCASIONS.map((o) => ({id: o.id, motifs: ids(o)})));
  const seeded = canon(projectOccasions('de', seed()).map((o) => ({id: o.id, motifs: ids(o)})));
  if (JSON.stringify(playlists) === JSON.stringify(baseline.seed.playlists) && registry.motifs.every((m) => m.enabled)) assert.deepEqual(live, seeded);
});

test('2. Reihenfolge in configurator-playlists.json ändert die Abspielreihenfolge', () => {
  const data = seed(), launch = byId(data.playlists.playlists, 'launch');
  launch.items.reverse();
  const before = byId(projectOccasions('de', seed()), 'launch'), after = byId(projectOccasions('de', data), 'launch');
  assert.deepEqual(ids(after), [...ids(before)].reverse());
  // Die Motive selbst bleiben gleich, nur ihre Position ändert sich.
  for (const m of after.motifs) assert.deepEqual(m, before.motifs.find((x) => x.id === m.id));
  // Einzelnes Verschieben: erstes Motiv ans Ende
  const moved = seed(), list = byId(moved.playlists.playlists, 'hochzeit').items;
  list.push(list.shift());
  const order = ids(byId(projectOccasions('de', moved), 'hochzeit'));
  assert.equal(order.at(-1), ids(byId(projectOccasions('de', seed()), 'hochzeit'))[0]);
});

test('3. Ein Motiv in einen anderen Anlass umhängen: es spielt dort, mit dem Bauplan dieses Anlasses, und fehlt im alten', () => {
  const data = seed(), from = byId(data.playlists.playlists, 'hochzeit'), to = byId(data.playlists.playlists, 'launch');
  // eigenes Motiv (Ringe) und Katalogmotiv (Eheringe) an den Anfang von Launch
  for (const id of ['eheringe', 'ring']) {
    from.items = from.items.filter((i) => i.motifId !== id);
    to.items.unshift({motifId: id, enabled: true});
  }
  const occasions = projectOccasions('de', data), original = projectOccasions('de', seed());
  assert.deepEqual(ids(byId(occasions, 'launch')).slice(0, 2), ['ring', 'eheringe']);
  assert.ok(!ids(byId(occasions, 'hochzeit')).includes('ring') && !ids(byId(occasions, 'hochzeit')).includes('eheringe'));
  const ring = byId(occasions, 'launch').motifs[0], ringBefore = byId(original, 'hochzeit').motifs.find((m) => m.id === 'ring');
  assert.deepEqual(ring, ringBefore, 'eigene Motive hängen nicht vom Anlass ab');
  const eheringe = byId(occasions, 'launch').motifs[1];
  for (const tier of Object.values(eheringe.tiers)) assert.match(tier.build, /^catalog:eheringe:\w+:launch$/, 'Katalogfassung trägt den neuen Anlass');
  // Hinzufügen in einen zweiten Anlass (ohne Entfernen) geht genauso
  const twice = seed();
  byId(twice.playlists.playlists, 'kultur').items.push({motifId: 'ring', enabled: true});
  assert.equal(ids(byId(projectOccasions('de', twice), 'kultur')).at(-1), 'ring');
  assert.ok(ids(byId(projectOccasions('de', twice), 'hochzeit')).includes('ring'));
  createConfiguratorPlaylistsSchema(data.registry).parse(data.playlists);
});

test('4. Ausschalten blendet ein Motiv sauber aus; die übrigen Motive und ihre Freischaltungen bleiben unverändert', () => {
  const original = projectOccasions('de', seed());
  // in der Registry: überall weg (Stern steht in fünf Anlässen)
  const off = seed();
  off.registry.motifs.find((m) => m.id === 'stern').enabled = false;
  const withoutStar = projectOccasions('de', off);
  for (const occasion of withoutStar) {
    const before = byId(original, occasion.id);
    assert.ok(!ids(occasion).includes('stern'), occasion.id);
    assert.deepEqual(ids(occasion), ids(before).filter((id) => id !== 'stern'));
    for (const m of occasion.motifs) {
      const was = before.motifs.find((x) => x.id === m.id);
      assert.deepEqual(m, was);
      for (const drones of [100, 200, 300, 600]) for (const tier of [undefined, 'SPARK', 'HORIZON', 'ODYSSEY']) assert.equal(unlockAt(m, drones, tier), unlockAt(was, drones, tier));
    }
  }
  // nur in einem Anlass: Eintrag aus, anderswo spielt das Motiv weiter
  const local = seed();
  byId(local.playlists.playlists, 'kultur').items.find((i) => i.motifId === 'stern').enabled = false;
  const result = projectOccasions('de', local);
  assert.ok(!ids(byId(result, 'kultur')).includes('stern'));
  assert.ok(ids(byId(result, 'festival')).includes('stern'));
  // Jede Art hat am Einstieg weiterhin ein spielendes Motiv
  for (const occasion of withoutStar) for (const [pkg, [entry]] of Object.entries(LADDER)) assert.ok(occasion.motifs.some((m) => playable(m, pkg, entry)), `${occasion.id} ${pkg}`);
  // Redaktionelle Mindestzahl hebt nur an: Ringe erst ab 300, in jeder Art
  const raised = seed();
  raised.registry.motifs.find((m) => m.id === 'ring').minDrones = 300;
  const ring = byId(projectOccasions('de', raised), 'hochzeit').motifs.find((m) => m.id === 'ring');
  assert.ok(Object.values(ring.tiers).every((x) => x.minDrones >= 300));
  assert.equal(unlockAt(ring, 100, 'SPARK'), 300);
  // Name und Bildunterschrift überschreiben nur, wenn gesetzt
  const named = seed();
  Object.assign(named.registry.motifs.find((m) => m.id === 'ring'), {name: {de: 'Trauringe'}, caption: {de: 'Zwei Ringe'}});
  const renamed = byId(projectOccasions('de', named), 'hochzeit').motifs.find((m) => m.id === 'ring');
  assert.equal(renamed.label, 'Trauringe');
  assert.ok(Object.values(renamed.tiers).every((x) => x.caption === 'Zwei Ringe'));
  assert.equal(byId(projectOccasions('en', named), 'hochzeit').motifs.find((m) => m.id === 'ring').label, byId(projectOccasions('en', seed()), 'hochzeit').motifs.find((m) => m.id === 'ring').label);
  // Art ausschließen: nur dieser Anlass verliert die Fassung
  const excluded = seed();
  byId(excluded.playlists.playlists, 'hochzeit').items.find((i) => i.motifId === 'ring').excludeTiers = ['SPARK'];
  assert.equal(byId(projectOccasions('de', excluded), 'hochzeit').motifs.find((m) => m.id === 'ring').tiers.SPARK, undefined);
});

test('5. Zod lehnt unbekannte und doppelte Motive, zu niedrige Mindestzahlen und leere Einstiege ab', () => {
  const issues = (schema, value) => schema.safeParse(value).error?.issues.map((i) => i.message).join(' | ') ?? '';
  const schema = createConfiguratorPlaylistsSchema(registry);
  const unknown = clone(playlists);
  unknown.playlists[0].items.push({motifId: 'gibtsnicht', enabled: true});
  assert.ok(!schema.safeParse(unknown).success, 'unbekanntes Motiv');
  const duplicate = clone(playlists);
  duplicate.playlists[1].items.push(clone(duplicate.playlists[1].items[0]));
  assert.match(issues(schema, duplicate), /steht schon in dieser Abfolge/);
  const low = clone(registry), entry = low.motifs.find((m) => m.id === 'logo-bokkenrijders');
  entry.minDrones = 100;
  assert.match(issues(motifsRegistrySchema, low), /technische Untergrenze/);
  const lowItem = clone(playlists);
  lowItem.playlists.find((p) => p.id === 'kultur').items.find((i) => i.motifId === 'logo-bokkenrijders').minDronesOverride = 100;
  assert.match(issues(schema, lowItem), /technische Untergrenze/);
  const empty = clone(playlists);
  for (const item of empty.playlists[0].items) item.enabled = false;
  assert.match(issues(schema, empty), /kein Motiv spielt ab/);
  const badSlug = clone(registry);
  badSlug.motifs.find((m) => m.id === 'logo-eon').referenceSlug = 'Nicht gültig!';
  assert.ok(!motifsRegistrySchema.safeParse(badSlug).success, 'ungültiger Referenz-Slug');
  const readOnly = motifsRegistrySchema.shape.motifs.element.shape;
  assert.equal(readOnly.id.meta()['x-afe'].readOnly, true);
  for (const key of ['kind', 'stufe', 'label', 'minPointsFloor', 'preview']) assert.equal(readOnly.technical.shape[key].meta()['x-afe'].readOnly, true, key);
  const item = configuratorPlaylistsSchema.shape.playlists.element.shape.items;
  assert.deepEqual(item.meta()['x-afe'].array, {reorderable: true, insertable: true, removable: true, itemLabel: ['motifId']});
  assert.equal(item.element.shape.motifId.meta()['x-afe'].widget, 'flyingstars/motif-picker');
});

test('Registry ist mit den Buildern abgeglichen, jedes Motiv hat ein kleines Vorschaubild', async () => {
  const {technicalOf, mergeRegistry} = await import('./sync-motifs-registry.mjs');
  const {builderMotifIds} = await import('../src/content/show-configurator.js');
  const {registry: merged, orphans} = mergeRegistry(registry, await technicalOf(builderMotifIds(), {playlists}));
  assert.deepEqual(orphans, []);
  assert.deepEqual(merged.motifs.map((m) => [m.id, m.technical]), registry.motifs.map((m) => [m.id, m.technical]), 'node scripts/sync-motifs-registry.mjs ausführen');
  let total = 0;
  for (const m of registry.motifs) {
    const file = path.join(ROOT, 'public', m.technical.preview);
    assert.ok(existsSync(file), `Vorschau fehlt: ${m.id} (node scripts/generate-motif-previews.mjs)`);
    const size = statSync(file).size;
    assert.ok(size < 8 * 1024, `${m.id}: ${size} Bytes`);
    total += size;
  }
  assert.ok(total < 500 * 1024, `Vorschauen zusammen ${total} Bytes`);
});
