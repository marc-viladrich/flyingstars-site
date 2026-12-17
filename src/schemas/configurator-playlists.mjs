import {z} from 'zod';
import {editable} from 'astro-frontend-editor/schema';
import {fieldPolicy} from '../i18n/field-policy.mjs';
import occasions from '../content/occasions.json' with {type: 'json'};
import previewPolicy from '../content/preview-policy.json' with {type: 'json'};
import registryData from '../content/motifs-registry.json' with {type: 'json'};
import {MOTIF_PACKAGES, MOTIF_KIND_LABELS, droneCount} from './motifs-registry.mjs';

// Konfigurator-Abfolgen (src/content/configurator-playlists.json, Editor „Konfigurator-Motivlisten“): je Anlass die Motive in
// Abspielreihenfolge. Technik (Fassungen, Showclips, Abdeckungen, Freischalt-Leiter) bleibt in show-configurator.js, das
// diese Datei mit motifs-registry.json zu den Anlässen des Konfigurators zusammensetzt.
// Wächter: jedes Motiv steht in der Registry, keines doppelt, und jede Art (2D, 3D, 3D+) hat am Einstieg ihres
// Drohnenbereichs mindestens ein spielendes Motiv, damit der Konfigurator nie leer startet.
const ART_LABELS = {SPARK: '2D', HORIZON: '3D', ODYSSEY: '3D+'};
/** @template {import('zod').ZodType} T @param {T} schema @returns {T} */
const shared = (schema) => fieldPolicy(schema, 'shared');

/** Beschriftung einer Motiv-ID in der Auswahl: der Name. Vorschau, Art, „ab N Drohnen“ und 2D/3D ergänzt das Editor-Widget
 * (editor/extensions/flyingstars/web/motif-picker.mjs) als preview, group, badge und meta; group und badge stehen
 * zusätzlich hier, damit die Auswahl auch ohne Browser-Erweiterung gruppiert und durchsuchbar bleibt. */
export const motifChoiceLabel = (entry) => entry.name?.de || entry.technical.label;
const motifChoice = (entry) => ({
  label: motifChoiceLabel(entry),
  group: MOTIF_KIND_LABELS[entry.technical.kind],
  badge: `ab ${Math.max(entry.minDrones ?? 0, entry.technical.minPointsFloor)} Drohnen`,
  meta: [entry.technical.stufe, entry.enabled ? null : 'gesperrt'].filter(Boolean).join(' · '),
  tone: entry.enabled ? 'neutral' : 'warning',
});

/**
 * Schema gegen eine Registry (Standard: src/content/motifs-registry.json). Tests geben eine abgewandelte Registry mit.
 * @param {{ motifs: Array<any> }} [registry]
 */
export function createConfiguratorPlaylistsSchema(registry = registryData) {
  const byId = new Map(registry.motifs.map((m) => [m.id, m]));
  const ids = /** @type {[string, ...string[]]} */ ([...byId.keys()]);
  const motifId = shared(z.enum(ids).describe('Motiv').meta(editable({
    widget: 'flyingstars/motif-picker',
    choices: Object.fromEntries(registry.motifs.map((m) => [m.id, motifChoice(m)])),
  })));
  const item = z.object({
    motifId,
    enabled: shared(z.boolean().describe('Spielt in diesem Anlass')),
    minDronesOverride: shared(droneCount().optional().describe('Hier erst ab … Drohnen').meta(editable({help: 'Nur in diesem Anlass; hebt die Schwelle an, senkt sie nie.'}))),
    excludeTiers: z.array(shared(z.enum(MOTIF_PACKAGES).describe('Art').meta(editable({choices: Object.fromEntries(MOTIF_PACKAGES.map((p) => [p, {label: ART_LABELS[p]}]))}))))
      .optional().describe('In diesen Arten nicht zeigen'),
  }).strict();
  const playlist = z.object({
    id: shared(z.string().regex(/^[a-z]+$/).describe('Schlüssel').meta(editable({readOnly: true}))),
    formOccasion: shared(z.enum(/** @type {[string, ...string[]]} */ (occasions.occasions.map((o) => o.id))).describe('Anlass im Anfrageformular')
      .meta(editable({
        help: 'Verweist auf einen Anlass aus „Website-Daten › Anlässe“.',
        choices: Object.fromEntries(occasions.occasions.map((o) => [o.id, {label: o.label.de}])),
      }))),
    season: z.array(shared(z.number().int().min(1).max(12).describe('Monat'))).optional().describe('Rückt in diesen Monaten nach vorn'),
    items: z.array(item).describe('Motive in Abspielreihenfolge')
      .meta(editable({array: {reorderable: true, insertable: true, removable: true, itemLabel: ['motifId']}})),
  }).strict().superRefine((p, ctx) => {
    const seen = new Set();
    p.items.forEach((entry, index) => {
      const motif = byId.get(entry.motifId);
      if (!motif) ctx.addIssue({code: 'custom', path: ['items', index, 'motifId'], message: `Unbekanntes Motiv: ${entry.motifId}`});
      if (seen.has(entry.motifId)) ctx.addIssue({code: 'custom', path: ['items', index, 'motifId'], message: `${entry.motifId} steht schon in dieser Abfolge`});
      seen.add(entry.motifId);
      if (motif && entry.minDronesOverride !== undefined && entry.minDronesOverride < motif.technical.minPointsFloor) {
        ctx.addIssue({code: 'custom', path: ['items', index, 'minDronesOverride'], message: `Mindestens ${motif.technical.minPointsFloor} Drohnen (technische Untergrenze)`});
      }
    });
    // Einstieg jeder Art: mindestens ein freigegebenes Motiv, das dort ohne Freischaltung spielt.
    for (const pkg of MOTIF_PACKAGES) {
      const entry = previewPolicy.ranges[pkg].min;
      const starts = p.items.some((i) => {
        const m = byId.get(i.motifId), at = m?.technical.tiers[pkg];
        return i.enabled && m?.enabled && at !== undefined && !(i.excludeTiers ?? []).includes(pkg)
          && Math.max(at, m.minDrones ?? 0, i.minDronesOverride ?? 0) <= entry;
      });
      if (!starts) ctx.addIssue({code: 'custom', path: ['items'], message: `${ART_LABELS[pkg]}: kein Motiv spielt ab ${entry} Drohnen; mindestens eines muss freigegeben bleiben`});
    }
  });
  return z.object({
    playlists: z.array(playlist).min(1)
      .refine((list) => new Set(list.map((p) => p.id)).size === list.length, 'Jeder Anlass nur einmal')
      .describe('Konfigurator-Motivlisten')
      .meta(editable({
        help: 'Jede Motivliste verweist auf einen Anlass aus „Website-Daten › Anlässe“.',
        array: {key: ['id'], itemLabel: ['id']},
      })),
  }).strict().meta(editable({
    help: 'Jede Motivliste verweist auf einen Anlass aus „Website-Daten › Anlässe“ und legt dessen Motivfolge im Konfigurator fest.',
    derivedNote: 'Ändert die Motivfolge des Konfigurators auf Preisseite und Startseite.',
    collection: {label: 'Konfigurator-Motivlisten', title: [], operations: ['update'], icon: 'list-ordered'},
  }));
}

export const configuratorPlaylistsSchema = createConfiguratorPlaylistsSchema();
