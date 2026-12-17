import {z} from 'zod';
import {editable} from 'astro-frontend-editor/schema';
import {fieldPolicy} from '../i18n/field-policy.mjs';
import {imagePath} from './media.mjs';
import previewPolicy from '../content/preview-policy.json' with {type: 'json'};

// Motiv-Registry (src/content/motifs-registry.json, Editor „Drohnenmotive“): ein Eintrag je Motiv-ID des Konfigurators und
// des FlyingStars-Katalogs. Redaktionell sind Freigabe, Name, Bildunterschrift, Mindestzahl und Referenz-Link; `id` und
// `technical` berechnet scripts/sync-motifs-registry.mjs aus den Buildern (show-configurator.js) und zeigt der Editor nur an.
// Die Abfolge je Anlass steht in configurator-playlists.json (src/schemas/configurator-playlists.mjs).
export const MOTIF_PACKAGES = /** @type {const} */ (['SPARK', 'HORIZON', 'ODYSSEY']);
export const MOTIF_KINDS = /** @type {const} */ (['catalog', 'procedural', 'showclip', 'showlogo']);
/** Deutsche Namen der Arten (Editor, Motiv-Auswahl). */
export const MOTIF_KIND_LABELS = {catalog: 'Katalog', procedural: 'Prozedural', showclip: 'Echte Show', showlogo: 'Logo'};
export const MOTIF_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const REFERENCE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const STEP = previewPolicy.step;

const shared = (schema) => fieldPolicy(schema, 'shared');
/** Technisch, vom Abgleich geschrieben: im Editor sichtbar, nicht änderbar. */
const technical = (schema, label) => shared(schema.describe(label).meta({'x-afe': {...schema.meta()?.['x-afe'], ...editable({readOnly: true})['x-afe'], label, help: ''}}));
const localized = (label, help) => z.object({
  de: fieldPolicy(z.string().optional().describe('Deutsch'), 'translatable'),
  en: fieldPolicy(z.string().optional().describe('Englisch'), 'translatable'),
  nl: fieldPolicy(z.string().optional().describe('Niederländisch'), 'translatable'),
}).strict().optional().describe(label).meta(editable({help}));
/** Drohnenzahl einer redaktionellen Schwelle (Schritt wie der Regler, preview-policy.json). */
export const droneCount = () => z.number().int().positive().multipleOf(STEP, `In ${STEP}er-Schritten`);

export const motifEntrySchema = z.object({
  id: technical(z.string().regex(MOTIF_ID), 'Schlüssel'),
  enabled: shared(z.boolean().describe('Freigegeben').meta(editable({help: 'Aus: Das Motiv spielt in keinem Anlass, auch wenn es in einer Abfolge steht.'}))),
  name: localized('Name', 'Leer: der Standardname (unten unter „Technisch“). Gilt in allen Anlässen.'),
  caption: localized('Bildunterschrift', 'Leer: die Bildunterschriften der einzelnen Arten (2D, 3D, 3D+). Ausgefüllt: dieselbe Zeile in jeder Art.'),
  minDrones: shared(droneCount().nullable().describe('Ab so vielen Drohnen').meta(editable({help: 'Hebt die Schwelle in allen Arten an, nie unter die technische Untergrenze. Leer: technische Untergrenze.'}))),
  referenceSlug: shared(z.string().regex(REFERENCE_SLUG, 'Slug einer Referenz, z. B. eon-hamburg').nullable().describe('Referenz').meta(editable({help: 'Echte Logos: Link „Zur Referenz“ auf der Bühne (/referenzen/<slug>/).'}))),
  technical: z.object({
    kind: technical(z.enum(MOTIF_KINDS).meta(editable({choices: Object.fromEntries(MOTIF_KINDS.map((k) => [k, {label: MOTIF_KIND_LABELS[k]}]))})), 'Art'),
    stufe: technical(z.enum(['2D', '3D', '3D+']).nullable(), 'Stufe'),
    label: technical(z.string().min(1), 'Standardname'),
    minPointsFloor: technical(z.number().int().positive(), 'Technische Untergrenze (Drohnen)'),
    tiers: z.object(Object.fromEntries(MOTIF_PACKAGES.map((pkg) => [pkg, technical(z.number().int().positive().optional(), `Ab (${pkg})`)]))).strict().describe('Fassungen').meta(editable({readOnly: true})),
    preview: imagePath(technical(z.string().regex(/^\/media\/motive-previews\/[a-z0-9-]+\.svg$/), 'Vorschaubild')),
  }).strict().describe('Technisch').meta(editable({readOnly: true, visibility: 'advanced'})),
}).strict().superRefine((entry, ctx) => {
  if (entry.minDrones !== null && entry.minDrones < entry.technical.minPointsFloor) {
    ctx.addIssue({code: 'custom', path: ['minDrones'], message: `Mindestens ${entry.technical.minPointsFloor} Drohnen (technische Untergrenze)`});
  }
  if (entry.technical.preview !== `/media/motive-previews/${entry.id}.svg`) ctx.addIssue({code: 'custom', path: ['technical', 'preview'], message: 'Vorschaubild passt nicht zur ID'});
});

export const motifsRegistrySchema = z.object({
  motifs: z.array(motifEntrySchema).min(1)
    .refine((list) => new Set(list.map((m) => m.id)).size === list.length, 'Jede Motiv-ID nur einmal')
    .describe('Motive')
    .meta(editable({array: {key: ['id'], itemLabel: ['technical', 'label']}})),
}).strict().meta(editable({
  derivedNote: 'Ändert den Konfigurator auf Preisseite und Startseite in allen Anlässen, in denen das Motiv spielt.',
  collection: {label: 'Drohnenmotive', title: [], operations: ['update'], icon: 'layout-grid'},
}));
