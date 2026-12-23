import {validateMeta} from 'astro-frontend-editor/schema';
import {BUTTON_VARIANTS,BUTTON_LABELS} from '../lib/button-variant.mjs';
import {HOME_SHOT_IDS,MEDIA_MODES} from '../lib/section-media.mjs';
import {keyedSchema,keyedText} from '../i18n/list-keys.mjs';
import {responsibilitySchema,siteDiagramSchema,siteItemsSchema,siteDownloadSchema} from './shared-blocks.mjs';
import {fieldPolicy} from '../i18n/field-policy.mjs';
import {OCCASION_IDS,occasionLabel} from '../content/occasions.mjs';
import {projectFactRefSchema} from './project-facts.mjs';
import {PERSON_IDS,FOUNDERS} from '../content/people.mjs';
import {businessValueSchema} from './business-facts.mjs';
import {PACKAGE_NAMES} from '../content/package-identity.mjs';
import {factText} from '../content/show-extras.mjs';
import {SOURCE_IDS} from '../content/inquiry-source.mjs';
import { z } from 'zod';
import { pressFields } from './press-medium.mjs';
import { logoPlacement } from './shared-list.mjs';
import {brandPath,imageSource,imageMetadata,imagePath} from './media.mjs';
import { projectShowcaseSchema } from './project-showcase.mjs';

// ---------------------------------------------------------------------------
// Sections: die einzige Stelle, an der neue Section-Typen registriert werden.
// Jede Section hat genau einen Typ, typisierte Props und eine Komponente in
// src/components/sections/. Der Agent darf Seiten nur aus diesen Typen bauen.
// ---------------------------------------------------------------------------
/** Redaktionelle Präsentation (x-afe, AFE 0.7.0): Name, Hilfe und Sichtbarkeit im Editor. Ändert nie Feldname oder Prüfung.
 * @template {import('zod').ZodType} T @param {T} schema @param {Record<string, unknown>} meta @returns {T} */
const afe = (schema, meta) => { const own = schema.meta() ?? {}; return schema.meta({ ...own, 'x-afe': { ...own['x-afe'], ...meta } }); };
/** Kennzeichnet ein Lucide-Symbolfeld für die visuelle Icon-Auswahl im Editor (format: 'icon').
 * @template {import('zod').ZodType} T @param {T} schema @returns {T} */
const iconField = (schema) => afe(schema, { format: 'icon' });
/** Kennzeichnet ein Fließtextfeld für Markdown-Formatierung im Editor (format: 'markdown').
 * @template {import('zod').ZodType} T @param {T} schema @param {Record<string, unknown>} [meta] @returns {T} */
const richText = (schema, meta = {}) => afe(schema, { format: 'markdown', ...meta });
/** Kennzeichnet ein Linkfeld für die URL-/Anker-Auswahl im Editor (format: 'url').
 * @template {import('zod').ZodType} T @param {T} schema @returns {T} */
const urlField = (schema) => afe(schema, { format: 'url' });
const SHOWREEL_VIDEO_URLS = /** @type {const} */ ([
  '/media/video/wordpress-3ac827bd54aa2febfe1d422f230ff2d5463b871772e3da48da704a3a3339214d.mp4',
  '/media/video/bokkenrijders-v1.mp4',
  '/media/video/nfl-v1.mp4',
  '/media/video/ford-v1.mp4',
  '/media/video/puma-v1.mp4',
  '/media/video/wordpress-37f6bb19e91c84f3b74f41ed4e3f780ac7d46fd42b53931c7cf5a993a300179b.mp4',
]);
const SHOWREEL_VIDEOS = {
  '/media/video/wordpress-3ac827bd54aa2febfe1d422f230ff2d5463b871772e3da48da704a3a3339214d.mp4': { label: 'FlyingStars-Showreel' },
  '/media/video/bokkenrijders-v1.mp4': { label: 'Bokkenrijders' },
  '/media/video/nfl-v1.mp4': { label: 'NFL' },
  '/media/video/ford-v1.mp4': { label: 'Ford Explorer' },
  '/media/video/puma-v1.mp4': { label: 'Puma' },
  '/media/video/wordpress-37f6bb19e91c84f3b74f41ed4e3f780ac7d46fd42b53931c7cf5a993a300179b.mp4': { label: 'Siemens Indoor' },
};
const SKY_FIGURE_IDS = /** @type {const} */ (['statia-oranjestad', 'bokkenrijders', 'ford', 'puma', 'nfl', 'none']);
const SKY_FIGURES = {
  'statia-oranjestad': { label: 'Wal (Statia)' },
  bokkenrijders: { label: 'Bokkenrijders' },
  ford: { label: 'Ford' },
  puma: { label: 'PUMA' },
  nfl: { label: 'NFL' },
  none: { label: 'Keine Formation' },
};
const occasionEnum = z.enum(OCCASION_IDS).meta({'x-afe':{choices:Object.fromEntries(OCCASION_IDS.map(id=>[id,{label:occasionLabel(id)}]))}});
const link = z.object({ label: fieldPolicy(z.string().min(1), 'translatable'), href: urlField(fieldPolicy(z.string().min(1), 'shared')) });
// The installed 0.10 schema is closed. Activate the action roles as soon as the host accepts them.
const role = name => validateMeta({role:name}).length ? {} : {role:name};
const buttonLink = link.extend({
  label: afe(link.shape.label, {...role('label'),label:'Button-Text'}),
  href: afe(link.shape.href, {...role('href'),label:'Button-Link'}),
  variant: afe(fieldPolicy(z.enum(BUTTON_VARIANTS).optional(),'shared'),{
    ...role('variant'),label:'Stil',choices:Object.fromEntries(BUTTON_VARIANTS.map(id=>[id,{label:BUTTON_LABELS[id]}])),
  }),
});
const shotNames = {gt:'Gran Turismo',fledermaeuse:'Fledermäuse',elphi:'Elbphilharmonie',logo:'FlyingStars-Logo'};
const shot = afe(fieldPolicy(z.enum(HOME_SHOT_IDS),'shared'),{
  label:'Motiv',choices:Object.fromEntries(HOME_SHOT_IDS.map(id=>[id,{label:shotNames[id]??id[0].toUpperCase()+id.slice(1)}])),
});
// Abschluss-Kasten (CtaBox.astro): immer Überschrift, Text und genau ein Knopf, dazu die Gesichter (Marc, 02.11.2026:
// „solche empty-looking CTAs darf es niemals geben. Immer ein Heading und ein Text dazu“)
const closingBox = z.object({ headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().min(1), 'translatable')), button: link }).strict();
// Section-Köpfe (docs/DESIGN.md): Kicker in Orange über der Headline, einspaltig; `text` ist der optionale Satz darunter.
// Headlines dürfen einzelne Begriffe mit *Sternchen* markieren, sie erscheinen dann im Logoverlauf.
// Kicker sind seit 31.10.2026 wieder sichtbar (Marc: „die Eyebrow-Headings brauchen Farbe“, wie im Vercel-Prototyp).
const legacy = fieldPolicy(z.string().optional().describe('Veraltet, wird nicht mehr angezeigt').meta({'x-afe': {visibility: 'hidden'}}), 'translatable');
// Redaktioneller Hinweis je Section (Marc, 02.11.2026: „bei den Seiten, bei denen inhaltlich noch was fehlt, das markieren“).
// Erscheint nur im lokalen Dev-Server (SectionRenderer.astro); kein Build, auch keine Preview, enthält ihn.
// Im Editor ausgeblendet: eine Entwicklernotiz, kein Inhalt.
const todo = { todo: fieldPolicy(z.string().optional().describe('Was hier inhaltlich fehlt oder von FlyingStars kommen muss; nur im lokalen Dev-Server sichtbar, nie in Build oder Preview').meta({'x-afe': {visibility: 'hidden'}}), 'shared') };
const sectionAnchor = {
  id: fieldPolicy(z.string().optional().meta({'x-afe': {format: 'anchor', label: 'Sprungmarke (Anker)', help: 'Kennung für Links direkt auf diesen Abschnitt, z. B. #ablauf', visibility: 'advanced'}}), 'shared'),
};
const sectionHeading = {
  ...sectionAnchor,
  kicker: fieldPolicy(z.string().optional().describe('Kicker über der Headline, z. B. "Anlässe"').meta({'x-afe': {label: 'Dachzeile', help: 'Kurze farbige Zeile über der Überschrift, z. B. „Anlässe“'}}), 'translatable'), ...todo };
// Standard-Gesichter an Anfrage und Kontakt: die Ansprechpartner:innen (founder) in ihrer Reihenfolge (content/people.mjs)
const FOUNDER_IDS = FOUNDERS.map((person) => person.id);
const FOUNDER_NAMES = new Intl.ListFormat('de', { type: 'conjunction' }).format(FOUNDERS.map((person) => person.name));
const personId=fieldPolicy(z.enum(PERSON_IDS).describe('Person').meta({'x-afe':{reference:{collection:'people',encoding:'id'}}}), 'shared');
const customerId=fieldPolicy(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).describe('Kunde').meta({'x-afe':{reference:{collection:'customers',encoding:'id'}}}), 'shared');
const image = z.object({
  src: imageSource,
  alt: fieldPolicy(z.string().min(1).describe('Beschreibt das Bild für Screenreader und Suchmaschinen'), 'translatable'),
  width: fieldPolicy(z.number().int().positive(), 'shared'),
  height: fieldPolicy(z.number().int().positive(), 'shared'),
}).meta(imageMetadata);

// Fläche der Section (15.11.2026, Rhythmus wie im Original): „alt“ = hellere Fläche, „plain“ = Grundton. Ohne Angabe gilt
// der bisherige Standard der Komponente.
const surface = { surface: fieldPolicy(z.enum(['alt', 'plain']).optional().describe('Hintergrund der Section; ohne Angabe der Standard der Komponente')
  .meta({'x-afe': {label: 'Hintergrund', help: 'Ohne Angabe gilt der Standard des Abschnitts', visibility: 'advanced', choices: {alt: {label: 'Heller'}, plain: {label: 'Grundton'}}}}), 'shared') };
const packageItem = z.object({
  name: fieldPolicy(z.enum(PACKAGE_NAMES), 'shared'),
  label: fieldPolicy(z.string().optional().describe('z. B. "Klassisch in 2D"'), 'translatable'),
  badge: fieldPolicy(z.string().optional().describe('z. B. "Am häufigsten gebucht"'), 'translatable'),
  highlight: fieldPolicy(z.boolean().default(false), 'shared'),
  sky: fieldPolicy(z.string().optional().describe('Am Himmel'), 'translatable'),
  care: fieldPolicy(z.string().optional().describe('Betreuung'), 'translatable'),
  typical: fieldPolicy(z.string().optional().describe('Typisch für'), 'translatable'),
  points: z.array(keyedText(fieldPolicy(z.string(), 'translatable'))).max(4).optional().describe('Kernpunkte auf der Kurzfassung (Startseite), die Drohnenzahl steht automatisch davor'),
});
const qualityItem = z.object({
  title: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
  icon: afe(fieldPolicy(z.enum(['permit', 'sound', 'shield', 'leaf']).describe('Verlaufs-Symbol, wenn kein freigegebenes Logo'), 'shared'), {label: 'Symbol', choices: {permit: {label: 'Genehmigung'}, sound: {label: 'Leise'}, shield: {label: 'Sicherheit'}, leaf: {label: 'Nachhaltigkeit'}}}),
  logo: brandPath.optional(),
  cleared: fieldPolicy(z.boolean().default(false).describe('Logo darf gezeigt werden (LBA-Signet gemeinfrei; naturstrom nur nach Freigabe)'), 'shared'),
  secondary: fieldPolicy(z.boolean().default(false).describe('Nachrangig: klein als Textzeile unter den Logos (Marc 31.10.: TÜV-Gutachten, Haftpflicht)'), 'shared'),
});

// Vergleichstabelle (ComparisonMatrix.astro): als eigener Abschnitt (comparison) oder eingebettet unter dem Kopf einer
// Scrollstory (sustainability.comparison, Nachhaltigkeit „Die Alternative zum Feuerwerk“). Eine Definition für beide.
const comparisonTableFields = {
  rowHeader: fieldPolicy(z.string().optional().describe('Beschriftung der ersten Spalte'), 'translatable'),
  columns: z.array(keyedText(fieldPolicy(z.string().min(1), 'translatable'))).min(2),
  rows: z.array(z.object({
    label: fieldPolicy(z.string().min(1), 'translatable'),
    cells: z.array(z.object({ label: fieldPolicy(z.string(), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')), tone: fieldPolicy(z.enum(['y','n','p']), 'shared') })).optional(),
    values: z.array(keyedText(fieldPolicy(z.string(), 'translatable'))).describe('Genau ein Wert je Spalte, in derselben Reihenfolge'),
  })).min(1),
};
const checkComparisonRows = (s, ctx) => {
  s.rows.forEach((row, i) => {
    if (row.values.length !== s.columns.length || (row.cells && row.cells.length !== s.columns.length)) {
      ctx.addIssue({ code: 'custom', path: ['rows', i, 'values'], message: `Zeile "${row.label}" hat ${row.values.length} Werte, erwartet sind ${s.columns.length} (eine je Spalte).` });
    }
  });
};
// Editor-Namen der Abschnitte (Abschnitt hinzufügen, Seitenstruktur, Inspector): je Typ ein eindeutiger deutscher Name.
// Ein neuer Typ ohne Eintrag bricht den Import ab, damit nie ein Entwicklername wie `landingBento` im Editor erscheint.
const SECTION_BLOCKS = {
  showreelHero: { label: 'Startseiten-Hero (Showreel)', help: 'Großes Showreel-Video mit Überschrift, Buttons und Kennzahlen' },
  hero: { label: 'Kopfbereich (Hero)', help: 'Seitenkopf mit Überschrift, Text und optionalem Bild' },
  landingHero: { label: 'Anlass-Kopfbereich (Video)', help: 'Seitenkopf der Anlass-Seiten mit kleinem Showreel im Bildrahmen' },
  occasions: { label: 'Anlässe-Übersicht', help: 'Karten je Anlass mit Bild, Text und Link' },
  metrics: { label: 'Kennzahlen', help: 'Zahlen mit kurzer Erklärung' },
  sustainability: { label: 'Nachhaltigkeit', help: 'Einleitung mit Bild oder Animation, Kennzahlen, Belegen und Vergleich' },
  textMedia: { label: 'Text & Medien', help: 'Text mit Bild oder Bildgalerie daneben' },
  faq: { label: 'Häufige Fragen (FAQ)', help: 'Fragen und Antworten, optional in Gruppen' },
  cta: { label: 'Anfrage-Aufruf (CTA)', help: 'Abschluss mit Überschrift, Text und einem Button' },
  landingCta: { label: 'Anfrage-Aufruf mit Gesichtern', help: 'Abschluss mit Button und den Gesichtern der Geschäftsführung' },
  postList: { label: 'Blogartikel-Liste', help: 'Die neuesten Blogartikel' },
  projectGrid: { label: 'Referenzen-Raster', help: 'Die neuesten Referenzen als Kacheln' },
  references: { label: 'Referenzen-Galerie', help: 'Alle Referenzen mit Filter nach Anlass, Jahr und Drohnenzahl' },
  landingRefs: { label: 'Ausgewählte Referenzen', help: 'Bis zu sechs Referenzen als Karten mit Showvideo' },
  landingStories: { label: 'Referenz-Geschichten', help: 'Bis zu drei Referenzen als große Bilder mit Kennzahlen' },
  pricing: { label: 'Preise', help: 'Preiskarten mit Leistungen' },
  landingPrice: { label: 'Preis-Übersicht', help: 'Ein Preis groß, daneben Leistungen oder Preisfaktoren' },
  packages: { label: 'Show-Pakete', help: 'Die drei Pakete mit Preis und Drohnenzahl' },
  landingTeaser: { label: 'Preise-Teaser', help: 'Konfigurator-Vorschau mit Paketkarten für einen Anlass' },
  configuratorTeaser: { label: 'Show-Konfigurator (Teaser)', help: 'Anlass und Drohnenzahl wählen, weiter zum Konfigurator' },
  steps: { label: 'Schritte', help: 'Nummerierte Schritte oder ein Icon-Raster' },
  landingFlow: { label: 'Ablauf mit Freigabe', help: 'Schritte am Zeitstrahl, ein Schritt als Freigabe hervorgehoben' },
  tempo: { label: 'Show-Ablauf', help: 'Zeitstrahl von der Anfrage bis zum Showabend, darunter Kennzahlen' },
  comparison: { label: 'Vergleichstabelle', help: 'Tabelle mit einem Wert je Spalte' },
  team: { label: 'Team', help: 'Teammitglieder mit Porträt, Rolle und Kurzvorstellung' },
  logoBar: { label: 'Kunden-Logos', help: 'Laufband der Kundenlogos, darunter Presse sowie Qualität und Sicherheit' },
  timeline: { label: 'Meilensteine', help: 'Zeitstrahl mit Jahreszahlen' },
  location: { label: 'Standort (Karte)', help: 'Punktkarte mit Orten und Anschriften' },
  landingSite: { label: 'Sicherheit & Technik', help: 'Sicherheitskonzept mit Lageplan, Zuständigkeiten und Zulassungen' },
  landingBento: { label: 'Vorteile (Kacheln)', help: 'Eine große Kachel und bis zu vier kleinere' },
  landingSpotlight: { label: 'Bild mit Markierungen', help: 'Breites Bild mit Orten oder Einsatzarten, darunter Einträge und Kennzahlen' },
  contactDetails: { label: 'Kontaktwege & Adressen', help: 'Telefon, E-Mail und Anschriften kommen aus „Website-Daten › Kontakt“' },
  thanks: { label: 'Danke-Seite', help: 'Bestätigung nach der Anfrage mit der Frage nach der Herkunft' },
  press: { label: 'Presse', help: 'Presseberichte als Zeitleiste mit Medienlogos' },
  contactForm: { label: 'Kontaktformular', help: 'Anfrage in zwei Schritten mit den Gesichtern der Ansprechpartner:innen' },
};
const rawSectionSchema = z.discriminatedUnion('type', [
  z.object({
    type: fieldPolicy(z.literal('showreelHero'), 'shared'), ...sectionAnchor, ...todo,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().min(1), 'translatable')), eyebrow: fieldPolicy(z.string().optional().describe('Kicker über der Headline'), 'translatable'),
    words: z.array(keyedText(fieldPolicy(z.string().min(1), 'translatable'))).optional().describe('Wechselndes Wort im Verlauf hinter der Headline'),
    cta: buttonLink, secondary: buttonLink.optional(),
    poster: image, video: afe(fieldPolicy(z.enum(SHOWREEL_VIDEO_URLS), 'shared'), {label: 'Highlight-Video', help: 'Video für den Seitenkopf', choices: SHOWREEL_VIDEOS}), stats: z.array(z.object({ label: fieldPolicy(z.string(), 'translatable'), value: businessValueSchema })).optional(),
  }),
  z.object({
    type: fieldPolicy(z.literal('occasions'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    cards: z.array(z.object({ occasion: fieldPolicy(occasionEnum.optional().describe('Anlass: Kicker und Ziel der Karte kommen aus der zentralen Anlass-Liste'), 'shared'), category: fieldPolicy(z.string().optional().describe('Nur ohne Anlass: freier Kicker'), 'translatable'), title: fieldPolicy(z.string(), 'translatable'), text: richText(fieldPolicy(z.string(), 'translatable')), image,
      facts: z.array(keyedText(fieldPolicy(z.string(), 'translatable'))).optional(), cta: z.object({ label: link.shape.label, href: urlField(fieldPolicy(z.string().min(1).optional().describe('Leer: Ziel des Anlasses'), 'shared')) }), download: link.optional(),
      season: z.array(fieldPolicy(z.number().int().min(1).max(12), 'shared')).optional().describe('Monate, in denen die Karte nach vorn rückt (z. B. 11 und 12 für Silvester)') })).min(1), // Regeln „Anlass oder eigenes Ziel“, „Anlass ersetzt den Kicker“: scripts/occasions.test.mjs
  }),
  z.object({
    type: fieldPolicy(z.literal('metrics'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    items: z.array(z.object({ label: fieldPolicy(z.string(), 'translatable'), value: businessValueSchema.optional(), text: richText(fieldPolicy(z.string(), 'translatable')) })).min(1),
    cta: link.optional(),
  }),
  z.object({
    type: fieldPolicy(z.literal('sustainability'), 'shared'), ...sectionHeading,
    // Nachhaltigkeit in 2D (keine Scrollstory): Kopf, optional bis zu vier Kennzahlen, optional Sätze, optional Beleg.
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    facts: z.array(z.object({ label: fieldPolicy(z.string(), 'translatable'), value: businessValueSchema, unit: fieldPolicy(z.string().optional(), 'translatable'),
      text: richText(fieldPolicy(z.string(), 'translatable')), tone: legacy.describe('Veraltet (Kontur/Verlauf), wird ignoriert'),
      logo: image.optional().describe('Beleg-Logo in der Folie, z. B. naturstrom an der Ökostrom-Zahl') })).max(4).optional(),
    points: z.array(keyedText(fieldPolicy(z.string().min(1), 'translatable'))).optional().describe('Kurze, belegbare Sätze, je einer pro Punkt'),
    pillarsRef: fieldPolicy(z.literal('sustainability-pillars').optional().describe('Gemeinsame Nachhaltigkeitspunkte'), 'shared'),
    proofImage: image.optional(), proofText: richText(fieldPolicy(z.string().optional(), 'translatable')), campaign: fieldPolicy(z.string().optional(), 'translatable'),
    comparison: z.object(comparisonTableFields).superRefine(checkComparisonRows).optional().describe('Vergleichstabelle direkt unter dem Kopf, vor der Scrollstory'),
    image: image.optional().describe('Foto neben der Einleitung (z. B. #Böllerciao), mit Vorhang-Reveal'),
    gallery: fieldPolicy(z.enum(['logos', 'willkommen', 'indoor']).optional().describe('Bildgalerie statt Foto neben der Einleitung'), 'shared'),
    cta: link.optional().describe('Weiterführender Link unter der Einleitung'),
    icon: iconField(fieldPolicy(z.string().min(1).optional().describe('Symbol-Kachel mit Punktmuster statt Foto neben der Einleitung; Name eines Symbols, z. B. „leaf“'), 'shared')),
    show: afe(fieldPolicy(z.enum(['indoor', 'eco']).optional().describe('Drohnen-Animation neben der Einleitung statt Foto oder Symbol-Kachel'), 'shared'), {label: 'Formations-Animation', choices: {indoor: {label: 'Indoor-Reihe'}, eco: {label: 'Figuren der Nachhaltigkeit (Schallwelle, Flotte, Blitz)'}}}),
    scene: afe(fieldPolicy(z.enum(['chopper-play']).optional().describe('Leuchtpunkt-Szene neben der Einleitung statt Foto oder Symbol'), 'shared'), {label: 'Szene', choices: {'chopper-play': {label: 'Chopper spielt mit zwei Kindern Ball'}}}),
    lines: z.array(keyedText(fieldPolicy(z.string(), 'translatable'))).optional().describe('Veraltet (dreizeiliger Titel der Scrollstory), wird nicht mehr angezeigt'),
  }).strict(),
  z.object({
    type: fieldPolicy(z.literal('hero'), 'shared'), ...sectionAnchor, ...todo, kicker: fieldPolicy(z.string().optional(), 'translatable'),
    headline: fieldPolicy(z.string().min(1), 'translatable'),
    text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    image: image.optional(),
    cta: buttonLink.optional(),
    secondary: buttonLink.optional(),
  }),
  z.object({
    type: fieldPolicy(z.literal('textMedia'), 'shared'), ...sectionAnchor, ...todo, kicker: fieldPolicy(z.string().optional(), 'translatable'),
    headline: fieldPolicy(z.string().min(1), 'translatable'),
    body: fieldPolicy(z.string().min(1).describe('Markdown erlaubt').meta({'x-afe': {format: 'markdown'}}), 'translatable'),
    image: image.optional(),
    gallery: fieldPolicy(z.enum(['logos', 'willkommen', 'indoor']).optional().describe('Bildgalerie neben dem Text'), 'shared'),
    mediaMode: afe(fieldPolicy(z.enum(MEDIA_MODES).optional(),'shared'),{label:'Medien',choices:{
      none:{label:'Keine Medien'},image:{label:'Bild'},gallery:{label:'Galerie'},reel:{label:'Showfolge'},
    },help:'Bild und Galerie zuerst auswählen. Beim Wechsel bleiben die anderen Einstellungen erhalten.'}),
    reel: afe(z.object({order:afe(z.array(shot).min(1),{label:'Reihenfolge',array:{member:'Motiv'}})}).strict().optional(),{label:'Showfolge'}),
    mediaSide: fieldPolicy(z.enum(['left', 'right']).default('right'), 'shared'),
    headAbove: fieldPolicy(z.boolean().optional().describe('Kopf über voller Breite, darunter Text und Bild nebeneinander'), 'shared'),
    cta: buttonLink.optional().describe('Weiterführender Link unter dem Text'),
  }).refine(section=>section.mediaMode!=='image'||!!section.image,{path:['image'],message:'Bitte ein Bild auswählen.'})
    .refine(section=>section.mediaMode!=='gallery'||!!section.gallery,{path:['gallery'],message:'Bitte eine Galerie auswählen.'}),
  z.object({
    type: fieldPolicy(z.literal('faq'), 'shared'), ...sectionHeading,
    text: richText(fieldPolicy(z.string().optional(), 'translatable')), cta: link.optional(), openFirst: fieldPolicy(z.boolean().default(false), 'shared'),
    headline: fieldPolicy(z.string().optional(), 'translatable'),
    tags: z.array(fieldPolicy(z.string(), 'shared')).optional().describe('Nur FAQ-Einträge mit einem dieser Tags (ohne groups)'),
    limit: fieldPolicy(z.number().int().positive().optional(), 'shared'),
    groups: z.array(z.object({
      id: fieldPolicy(z.string().regex(/^[a-z0-9-]+$/).optional().describe('Sprungmarke, z. B. "planung"'), 'shared'),
      headline: fieldPolicy(z.string().min(1), 'translatable'),
      tags: z.array(fieldPolicy(z.string(), 'shared')).min(1).describe('FAQ-Einträge mit einem dieser Tags'),
    })).optional().describe('Fragen in Gruppen; ersetzt tags/limit'),
    closing: z.object({
      headline: fieldPolicy(z.string().min(1), 'translatable'),
      text: richText(fieldPolicy(z.string().min(1), 'translatable')),
      image: image.optional().describe('Foto der drei Geschäftsführer:innen; ohne Bild erscheinen ihre drei Porträts'),
    }).optional().describe('Abschluss mit Anrufen/Schreiben'),
  }),
  z.object({
    // Abschluss-CTA: genau ein Knopf, keine Zeile über der Überschrift (Marc, 01.11.2026: „keine multiplen CTAs“)
    type: fieldPolicy(z.literal('cta'), 'shared'), ...sectionAnchor, ...todo,
    headline: fieldPolicy(z.string().min(1), 'translatable'),
    text: richText(fieldPolicy(z.string().min(1), 'translatable')),
    button: buttonLink,
  }),
  z.object({
    type: fieldPolicy(z.literal('postList'), 'shared'), ...sectionAnchor, ...todo,
    headline: fieldPolicy(z.string().optional(), 'translatable'),
    limit: fieldPolicy(z.number().int().positive().default(3), 'shared'),
  }),
  z.object({
    type: fieldPolicy(z.literal('projectGrid'), 'shared'), ...sectionHeading,
    text: richText(fieldPolicy(z.string().optional(), 'translatable')), cta: link.optional(),
    headline: fieldPolicy(z.string().optional(), 'translatable'),
    limit: fieldPolicy(z.number().int().positive().default(6), 'shared'),
  }),
  z.object({
    type: fieldPolicy(z.literal('pricing'), 'shared'), ...sectionHeading,
    cta: link.optional(),
    headline: fieldPolicy(z.string().min(1), 'translatable'),
    text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    tiers: z.array(z.object({
      name: fieldPolicy(z.string().min(1), 'translatable'),
      badge: fieldPolicy(z.string().optional(), 'translatable'),
      orb: z.object({ shape: fieldPolicy(z.enum(['ring','sphere','torus']), 'shared'), color: fieldPolicy(z.string().regex(/^\d{1,3},\d{1,3},\d{1,3}$/), 'shared'), count: fieldPolicy(z.number().int().positive(), 'shared') }).optional(),
      price: fieldPolicy(z.string().min(1).describe('Freitext inkl. Währung, z. B. "ab 1.000 €"'), 'translatable'),
      unit: fieldPolicy(z.string().optional().describe('Bezugsgröße zum Preis, z. B. "pro Show" oder "netto"'), 'translatable'),
      description: richText(fieldPolicy(z.string().optional(), 'translatable')),
      features: z.array(keyedText(fieldPolicy(z.string().min(1), 'translatable'))).default([]),
      highlight: fieldPolicy(z.boolean().default(false).describe('Hebt die Karte als Empfehlung hervor'), 'shared'),
      cta: link.optional(),
    })).min(1),
    note: richText(fieldPolicy(z.string().optional().describe('Kleingedrucktes unter den Karten'), 'translatable')),
  }),
  z.object({
    type: fieldPolicy(z.literal('steps'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'),
    text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    steps: z.array(z.object({
      title: fieldPolicy(z.string().min(1), 'translatable'),
      subtitle: fieldPolicy(z.string().optional().describe('Zeile unter dem Titel, z. B. "Präsentiert Produkte spektakulär"'), 'translatable'),
      text: richText(fieldPolicy(z.string().min(1).optional().describe('Pflicht ohne Icon'), 'translatable')),
      duration: fieldPolicy(z.string().optional().describe('Kurzer Zeitrahmen, z. B. "zwei Tage"'), 'translatable'),
      icon: iconField(fieldPolicy(z.string().min(1).optional().describe('Name eines Symbols, z. B. „wind“; mit Symbolen erscheinen die Schritte als Raster'), 'shared')),
    })).min(2),
    cta: buttonLink.optional().describe('Weiterführender Link unter den Schritten'), ...surface,
    ownNumbers: fieldPolicy(z.boolean().default(false).describe('Ohne automatische Nummer (01, 02 …), z. B. wenn die Titel selbst nummeriert sind („#1 Anfrage“) oder keine Abfolge sind'), 'shared'),
  }).superRefine((s, ctx) => { s.steps.forEach((step, i) => { if (!step.icon && !step.text) ctx.addIssue({ code: 'custom', path: ['steps', i, 'text'], message: 'Schritte ohne Icon brauchen einen Text' }); }); }),
  z.object({
    type: fieldPolicy(z.literal('comparison'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'),
    text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    ...comparisonTableFields,
    note: richText(fieldPolicy(z.string().optional(), 'translatable')),
    cta: link.optional().describe('Weiterführender Link unter der Tabelle'),
  }).superRefine(checkComparisonRows),
  z.object({
    type: fieldPolicy(z.literal('team'), 'shared'), ...sectionHeading,
    note: richText(fieldPolicy(z.string().optional(), 'translatable')), cta: link.optional(), secondary: link.optional().describe('Zweiter Link neben dem Button'),
    // Runde 14 (Moritz: die Teamvorstellung nimmt auf der Startseite zu viel Platz; ein Teamfoto fehlt): collage = die
    // Porträts klein und gegeneinander versetzt rechts neben dem Text, ohne Rollen und Kurzvorstellung (Team.astro)
    // Runde 8 Über uns (Marc, 16.12.2026): photos = Fotocollage aus der Arbeit des Teams neben dem Text, darunter die
    // Personen klein als Liste mit Rolle und Kurzvorstellung (Team.astro). Lage der Bilder steht in Team.astro.
    layout: fieldPolicy(z.enum(['collage', 'photos']).optional().describe('Porträt-Collage zeigt die Porträts klein und versetzt neben dem Text, statt eines Teamfotos; Fotocollage zeigt Fotos neben dem Text und die Personen klein darunter'), 'shared'),
    photos: z.array(image).length(8).optional().describe('Nur bei der Darstellung „Fotocollage“. Acht Fotos, von hinten nach vorn; das letzte ist das größte und liegt vorn. Auf dem Handy erscheinen das 1., 4., 7. und 8.'),
    headline: fieldPolicy(z.string().min(1), 'translatable'),
    text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    members: z.array(z.object({
      personId,
    }).strict()).min(1),
    // Seitenspezifische Rolle und Kurzvorstellung (Über uns nach Moritz, 17.11.2026). Ohne Eintrag gelten Rolle und Bio
    // aus src/content/people/. Eigene Liste statt Feldern an members, damit Seiten ohne Überschreibung keine _key brauchen.
    memberTexts: z.array(z.object({
      personId,
      role: fieldPolicy(z.string().min(1).optional(), 'translatable'),
      bio: richText(fieldPolicy(z.string().min(1).optional(), 'translatable')),
    }).strict()).optional().describe('Rolle und Kurzvorstellung nur auf dieser Seite'),
  }),
  z.object({
    // Kund:innen als Laufband, darunter optional Presse und „Qualität und Sicherheit“ (docs/DESIGN.md, Studie 6).
    type: fieldPolicy(z.literal('logoBar'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().optional().describe('Name des Laufbands für Screenreader, z. B. "Kund:innen von FlyingStars"'), 'translatable'),
    label: fieldPolicy(z.string().optional().describe('Sichtbare Zeile vor dem Laufband, z. B. "Geflogen für" (Moritz, 15.11.2026)'), 'translatable'),
    pressLabel: fieldPolicy(z.string().optional().describe('Mit Zeile: Presse steht als kurze Zeile direkt unter dem Laufband statt als eigene Section, z. B. "Ihr kennt uns aus"'), 'translatable'),
    press: legacy.describe('Veraltet (Textzeile „Bekannt aus“), ersetzt durch pressItems'),
    customerList: logoPlacement('customer-logos', 'customers', 'Kunden-Logos'),
    pressList: logoPlacement('press-logos', 'press', 'Presse-Logos'),
    customers: z.array(customerId).optional().describe('Kund:innen im Laufband in der gewünschten Reihenfolge').meta({'x-afe': {label: 'Kunden', visibility: 'advanced', array: {member: 'Kunde', reorderable: true, insertable: true, removable: true}}}),
    logos: z.array(z.object({
      name: fieldPolicy(z.string().min(1), 'shared'),
      file: brandPath.optional().describe('Bevorzugt ein weißes SVG-Logo'),
      image: image.optional().describe('Sonst Live-PNG vom Medienspeicher'),
      detail: fieldPolicy(z.boolean().default(false).describe('PNG mit dunklen Innendetails (Bentley): nicht weiß einfärben'), 'shared'),
      href: urlField(fieldPolicy(z.string().min(1).optional(), 'shared')),
      tall: fieldPolicy(z.boolean().default(false).describe('Veraltet: die optische Größe wird berechnet'), 'shared'),
    })).default([]),
    pressHeadline: fieldPolicy(z.string().optional(), 'translatable'),
    pressItems: z.array(z.object({
      ...pressFields,
      note: fieldPolicy(z.string().optional().describe('Kurzinfo als Tooltip, z. B. Sendung'), 'translatable'),
    })).default([]),
    qualityHeadline: fieldPolicy(z.string().optional(), 'translatable'),
    quality: z.array(qualityItem).default([]),
  }),
  z.object({
    // Alle Referenzen (Projekte-Sammlung) mit Filter nach Anlass, Jahr und Drohnenzahl. Ohne JS: Abschnitte je Anlass
    // mit Sprunglinks; mit JS: eine Liste mit Filter-Radiogruppen und Statusansage. Fallstudien verlinken auf ihre Seite.
    type: fieldPolicy(z.literal('references'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    filters: z.array(fieldPolicy(z.enum(['occasion', 'year', 'drones']), 'shared')).default(['occasion', 'year', 'drones']),
  }),
  z.object({
    // Meilensteine als ruhige Liste (kein Schwarm). Wiederholte Jahreszahlen werden nur einmal gezeigt.
    type: fieldPolicy(z.literal('timeline'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    items: z.array(z.object({ when: z.union([fieldPolicy(z.string().min(1), 'translatable'),projectFactRefSchema]), title: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')) })).min(2),
    cta: link.optional().describe('Weiterführender Link unter dem Zeitstrahl, z. B. „Alle Referenzen“'), ...surface,
  }),
  z.object({
    // Standort als Punktkarte (Über uns, 17.11.2026): NRW aus Lichtpunkten (public/media/standort-nrw.svg, Generator
    // tools/standort/nrw-punkte.mjs), Orte als leuchtende Markierungen. Für Abschnitte ohne Gebäudefoto.
    type: fieldPolicy(z.literal('location'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'),
    text: richText(fieldPolicy(z.string().optional().describe('Absätze durch Leerzeile getrennt'), 'translatable')),
    // Marc, 18.11.2026: Adressen als eigene Blöcke mit Icon in der Farbe ihres Kartenpunkts unter dem Text. Die
    // Anschrift kommt aus den Kontaktdaten (content/contact.json, visit bzw. post), nicht aus der Seite.
    places: z.array(z.object({
      label: fieldPolicy(z.string().min(1).describe('Name des Orts, z. B. "Büro"'), 'translatable'),
      role: fieldPolicy(z.string().min(1).optional().describe('Wofür der Ort da ist, z. B. "Besuch auf einen Kaffee"'), 'translatable'),
      address: fieldPolicy(z.enum(['visit', 'post']).optional().describe('Anschrift aus den Kontaktdaten'), 'shared'),
      icon: iconField(fieldPolicy(z.string().min(1).optional().describe('Name eines Symbols, z. B. „map-pin“'), 'shared')),
      lat: fieldPolicy(z.number().min(50.3).max(52.6), 'shared'),
      lon: fieldPolicy(z.number().min(5.8).max(9.5), 'shared'),
    }).strict()).min(1).max(4),
    note: richText(fieldPolicy(z.string().optional().describe('Kleine Zeile unter der Karte, z. B. Koordinaten'), 'translatable')),
    cta: link.optional(), ...surface,
  }).strict(),
  z.object({
    // Die drei Pakete. Preis und Drohnenzahl kommen nur aus src/content/show-packages.ts, Texte aus dem YAML.
    type: fieldPolicy(z.literal('packages'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    note: richText(fieldPolicy(z.string().optional().describe('Kleingedrucktes unter den Karten'), 'translatable')),
    cta: link.optional(),
    compact: fieldPolicy(z.boolean().default(false).describe('Kurzfassung (Startseite): Name, Preis, Drohnen, eine Zeile'), 'shared'),
    items: z.array(packageItem).default(PACKAGE_NAMES.map(name=>({_key:`package-${name.toLowerCase()}`,name,highlight:false}))),
  }),
  z.object({
    // Konfigurator-Teaser (Startseite): Anlass-Chips und Drohnen-Regler, Übergabe an den Konfigurator auf der Preisseite.
    type: fieldPolicy(z.literal('configuratorTeaser'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    occasion: fieldPolicy(z.string().optional().describe('Anlass, mit dem der Konfigurator-Teaser startet'), 'shared'),
    drones: fieldPolicy(z.number().int().positive().optional(), 'shared'),
  }),
  z.object({
    // Ablauf in Zahlen (Marc, 31.10.2026): statt nummerierter Schritte ein Zeitstrahl von der Anfrage bis zum Showabend,
    // der zeigt, wie schnell es gehen kann; darunter Kennzahlen aus „In Zahlen statt in Adjektiven“.
    type: fieldPolicy(z.literal('tempo'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    marks: z.array(z.object({ value: businessValueSchema, label: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')) })).min(2).max(5),
    shortcut: z.object({ value: businessValueSchema, label: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
      href: urlField(fieldPolicy(z.string().optional(), 'shared')) }).strict().optional()
      .describe('Abzweigung im Netzplan, z. B. Express von der ersten zur letzten Station; mit Linkziel wird das Schild selbst zum Knopf'),
    facts: z.array(z.object({ value: businessValueSchema, label: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')) })).default([]),
    note: richText(fieldPolicy(z.string().optional(), 'translatable')), ...surface,
  }),
  // --- Anlass-Landingpages (Marc, 31.10.2026: „deutlich mehr in dieses Interaktive … mehr Variation in den Layouts“).
  // Komponenten unter src/components/landing/. Kennzahlen überall als { value, label, text? }.
  z.object({
    // Seitenkopf mit kleinem Showreel im Bildrahmen: stumm, Loop, startet erst im Bild (ab 701 px automatisch, auf dem
    // Handy per Knopf), pausiert bei globaler Pause und reduzierter Bewegung. Nur registrierte Videos (src/lib/videos.ts).
    type: fieldPolicy(z.literal('landingHero'), 'shared'), ...sectionAnchor, ...todo, kicker: fieldPolicy(z.string().optional(), 'translatable'),
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().min(1), 'translatable')), cta: buttonLink, secondary: buttonLink.optional(),
    video: afe(fieldPolicy(z.enum(['showreel', 'bokkenrijders', 'nfl', 'ford', 'puma', 'siemensIndoor']).optional().describe('Showreel im Bildrahmen; entweder ein Video oder eine Formations-Animation'), 'shared'),
      {label: 'Video', choices: {showreel: {label: 'FlyingStars-Showreel'}, bokkenrijders: {label: 'Bokkenrijders'}, nfl: {label: 'NFL'}, ford: {label: 'Ford Explorer'}, puma: {label: 'Puma'}, siemensIndoor: {label: 'Siemens Indoor'}}}),
    show: afe(fieldPolicy(z.enum(['hochzeitHero']).optional().describe('Statt des Videos: Formationen aus dem Show-Konfigurator'), 'shared'), {label: 'Formations-Animation', choices: {hochzeitHero: {label: 'Hochzeit'}}}),
    videoLabel: fieldPolicy(z.string().optional().describe('Kleine Beschriftung im Rahmen, z. B. "Ford Explorer · Köln"'), 'translatable'),
    poster: image.describe('Standbild bis zum ersten Videobild bzw. Formationsbild, bei reduzierter Bewegung und ohne JavaScript'),
    facts: z.array(z.object({ value: businessValueSchema, label: fieldPolicy(z.string().min(1), 'translatable') })).max(4).default([]),
  }),
  z.object({
    // Referenzen als versetzte Geschichten: großes Bild mit Lichtpunkt-Hover, Ort und Datum, Kennzahlen, kurzer Text.
    type: fieldPolicy(z.literal('landingStories'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')), cta: link.optional(),
    items: z.array(z.object({ kicker: fieldPolicy(z.string().min(1), 'translatable'), title: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().min(1), 'translatable')), image,
      facts: z.array(z.object({ value: businessValueSchema, label: fieldPolicy(z.string().min(1), 'translatable') })).max(3).default([]) })).min(1).max(3),
  }),
  z.object({
    // Ausgewählte Referenzen (Projekte-Sammlung) nach ID, als Karten mit Showvideo wie auf der Startseite.
    type: fieldPolicy(z.literal('landingRefs'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')), cta: link.optional(),
    skyFigure: afe(fieldPolicy(z.enum(SKY_FIGURE_IDS).optional(), 'shared'), {
      label: 'Drohnenformation im Hintergrund',
      help: 'Optionale 3D-Formation (z. B. Wal aus Statia) über diesem Abschnitt.',
      choices: SKY_FIGURES,
    }),
    projects: z.array(fieldPolicy(z.string().min(1).meta({'x-afe':{reference:{collection:'projects',encoding:'id'}}}), 'shared')).min(1).max(6).describe('Bis zu sechs Referenzen in der gewünschten Reihenfolge'),
    cards: z.array(z.object({ ref: fieldPolicy(z.string().min(1).meta({'x-afe':{reference:{collection:'projects',encoding:'id'}}}), 'shared'),
      title: fieldPolicy(z.string().min(1), 'translatable'), kicker: fieldPolicy(z.string().optional(), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')) }).strict()).optional()
      .describe('Eigener Kartentitel und eigene Zeile je Referenz (z. B. „Bokkenrijders: 20 Musicals“ / „Konzert – Maastricht – 600 Drohnen“)'),
  }),
  z.object({
    // Konfigurator-Teaser mit Kopf, Ziel und Knopfbeschriftung je Anlass.
    type: fieldPolicy(z.literal('landingTeaser'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')), href: urlField(fieldPolicy(z.string().min(1).optional(), 'shared')), cta: fieldPolicy(z.string().optional(), 'translatable'),
    loop: fieldPolicy(z.enum(['marke', 'hochzeit', 'start']).optional().describe('Motivfolge des Teasers, passend zum Anlass'), 'shared'),
    packages: z.array(packageItem).max(3).optional().describe('Paketkarten in Paketfarbe unter dem Teaser (Kurzfassung)'),
    note: richText(fieldPolicy(z.string().optional().describe('Kleingedrucktes unter den Paketkarten'), 'translatable')),
    more: link.optional().describe('Textlink neben dem Kleingedruckten, z. B. „Alle Leistungen und Preise“'),
  }),
  z.object({
    // Preiskarte: ein Preis groß (Ab-Preis aus price-model.mjs, wenn `drones` gesetzt; sonst `offer` oder `customPrice`), daneben Gruppen wie ein
    // Kassenzettel, optional ein Bonus (Frühbucher) im Verlauf, darunter Gesichter und Anfrage.
    type: fieldPolicy(z.literal('landingPrice'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    drones: fieldPolicy(z.number().int().min(100).max(1000).optional().describe('Ab-Preis für diese Drohnenzahl (Preismodell 2027, Design-Stufe Freie Hand)'), 'shared'),
    offer: fieldPolicy(z.literal('indoor').optional().describe('Sonderangebot'), 'shared'),
    customPrice: z.object({prefix:fieldPolicy(z.string().optional(), 'translatable'),amount:fieldPolicy(z.string().min(1), 'translatable')}).strict().optional().describe('Eigener Preis in ausdrücklich getrennten Teilen'),
    unit: fieldPolicy(z.string().optional().describe('Zeile unter dem Preis, z. B. "netto für 20 Drohnen"'), 'translatable'),
    groups: z.array(z.object({ title: fieldPolicy(z.string().min(1), 'translatable'),
      items: z.array(z.object({ label: fieldPolicy(z.string().min(1), 'translatable'), value: businessValueSchema.optional() })).min(1) })).min(1).max(3),
    bonus: z.object({ value: businessValueSchema, text: richText(fieldPolicy(z.string().min(1), 'translatable')) }).optional(),
    closing: closingBox.describe('Abschluss unter der Preiskarte'),
    cta: link.optional().describe('Textlink unter der Preiskarte, z. B. in den Konfigurator'),
    // Indoor (Marc, 18.11.2026: „sieht mega leer aus“): mit Preisfaktoren wird die Karte zweigeteilt wie bei Stripe. Links
    // Preis, Abschluss (Überschrift, Satz, Knopf) und Datenblatt; rechts gleich große Zellen je Faktor; die erste Gruppe
    // läuft als Zeile „immer enthalten“ unter beiden Hälften. Ohne Faktoren bleibt die Kassenzettel-Karte (Hochzeit).
    factors: z.array(z.object({
      icon: iconField(fieldPolicy(z.string().min(1).describe('Name eines Symbols, z. B. „ruler“'), 'shared')),
      title: fieldPolicy(z.string().min(1).describe('Faktor, z. B. "Raum"'), 'translatable'),
      value: businessValueSchema.describe('Wert groß, z. B. "10 × 10 m"'),
      text: richText(fieldPolicy(z.string().min(1).describe('Ein Satz'), 'translatable')),
      dots: fieldPolicy(z.enum(['area', 'drones', 'duration']).optional().describe('Punktfeld zum Wert: Fläche 10 × 10 m, Drohnen min–max, Showdauer min–max'), 'shared'),
    }).strict()).min(2).max(4).optional().describe('Preisfaktoren als Zellen neben dem Preis'),
    download: siteDownloadSchema.optional(),
  }),
  z.object({
    // Quellen und Konflikte: docs/sicherheitskonzept-quellen.md. Alle Maße kommen aus dem Inhalt.
    // Fünf eindeutige Zonen je Variante halten Zeichnung und nummerierte Erläuterung zusammen.
    type: fieldPolicy(z.literal('landingSite'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    variant: fieldPolicy(z.enum(['outdoor', 'indoor']), 'shared'),
    safetyRef: fieldPolicy(z.literal('safety-concept').optional().describe('Gemeinsames Outdoor-Sicherheitskonzept'), 'shared'),
    additionalResponsibilities: z.array(responsibilitySchema).max(2).optional().describe('Zusätzliche Aufgaben dieser Seite'),
    diagram: siteDiagramSchema.optional(),
    items: siteItemsSchema.optional(),
    responsibilities: z.array(responsibilitySchema).min(3).max(12).optional(),
    safeguards: z.array(z.object({
      icon: iconField(fieldPolicy(z.string().min(1), 'shared')), title: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().min(1), 'translatable')),
    }).strict()).min(1).max(4).optional(),
    download: siteDownloadSchema.optional(),
    points: z.array(keyedText(fieldPolicy(z.string().min(1), 'translatable'))).max(5).optional().describe('Kurze Punkte unter der Einleitung, mit Haken'),
    cta: link.optional().describe('Textlink unter den Punkten'),
    quality: z.array(qualityItem).max(6).optional().describe('Zulassungen und Belege (LBA, EASA …) als Logo- bzw. Icon-Reihe'),
  }).strict().superRefine((section, ctx) => {
    if(section.variant==='outdoor'){
      if(section.safetyRef!=='safety-concept'||['diagram','items','responsibilities','download'].some(k=>section[k]!==undefined))ctx.addIssue({code:'custom',message:'Outdoor verwendet ausschließlich das gemeinsame Sicherheitskonzept.'});
    }else{
      // Zuständigkeiten sind seit der kompakten Variante (17.11.2026) optional; LandingSite.astro zeigt sie nicht mehr.
      if(section.safetyRef||section.additionalResponsibilities||!section.diagram||!section.items)ctx.addIssue({code:'custom',message:'Indoor benötigt sein eigenes vollständiges Sicherheitskonzept.'});
      const expected=['ceiling','drones','floor','kit','guests'];
      if(section.items&&(new Set(section.items.map(item=>item.zone)).size!==5||expected.some(zone=>!section.items.some(item=>item.zone===zone))))ctx.addIssue({code:'custom',path:['items'],message:'Jede Indoor-Zone genau einmal'});
    }
  }),
  z.object({
    // Ablauf mit Freigabe-Schranke: Kopf bleibt links stehen, rechts die Schritte am Verlaufsstrahl; der Schritt mit
    // `gate` ist als Freigabe hervorgehoben.
    type: fieldPolicy(z.literal('landingFlow'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    steps: z.array(z.object({ title: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().min(1), 'translatable')), duration: fieldPolicy(z.string().optional(), 'translatable'),
      gate: fieldPolicy(z.boolean().default(false), 'shared') })).min(2).max(7), ...surface,
  }),
  z.object({
    // Kacheln mit einer großen Hauptkachel (Bild oder Aussage) und bis zu vier kleineren mit Kennzahl.
    type: fieldPolicy(z.literal('landingBento'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    // Icon-Kacheln ohne Zeile neben dem Icon (Marc, 01.11.2026: „überall keine Eyebrow, größere Icons“): großes Icon,
    // Überschrift, Text. strict(), damit label/value nicht unbemerkt zurückkommen. Die Zeile über dem Titel gibt es nur
    // noch auf der Bildkachel (z. B. Kund:innen auf dem Foto), nicht neben einem Icon.
    lead: z.object({ label: fieldPolicy(z.string().optional().describe('Nur zusammen mit einem Bild'), 'translatable'), title: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')), image: image.optional(),
      icon: iconField(fieldPolicy(z.string().optional().describe('Name eines Symbols; trägt die Hauptkachel, auch wenn ein Bild aus der Ecke hereinkommt'), 'shared')) }).strict()
      .refine((l) => !l.label || l.image, { message: 'label nur auf der Bildkachel, nicht neben einem Icon' }),
    items: z.array(z.object({ icon: iconField(fieldPolicy(z.string().min(1).describe('Name eines Symbols, z. B. „wind“'), 'shared')), title: fieldPolicy(z.string().min(1), 'translatable'),
      subtitle: fieldPolicy(z.string().optional().describe('Zeile unter der Überschrift, z. B. "Fordert zum Tanz auf"'), 'translatable'), text: richText(fieldPolicy(z.string().min(1), 'translatable')) }).strict()).min(1).max(4),
    ...surface,
    cta: link.optional().describe('Weiterführender Textlink unter dem Raster'),
    closing: closingBox.optional().describe('Abschluss-Kasten mit Gesichtern statt Textlink'),
  }).refine((b) => !(b.cta && b.closing), { message: 'entweder cta (Textlink) oder closing (Abschluss-Kasten)' }),
  z.object({
    // Breites Bild mit Orten oder Einsatzarten als Markierungen, darunter Einträge und Kennzahlen.
    type: fieldPolicy(z.literal('landingSpotlight'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')), image,
    tags: z.array(keyedText(fieldPolicy(z.string().min(1), 'translatable'))).default([]),
    entries: z.array(z.object({ id: fieldPolicy(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional().describe('Kennung des Motivs (Foto, Formation, Showfolge); bleibt beim Umbenennen des Titels'), 'shared'), kicker: fieldPolicy(z.string().min(1), 'translatable'), title: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')) })).default([]),
    facts: z.array(z.object({ value: businessValueSchema, label: fieldPolicy(z.string().min(1), 'translatable') })).max(4).default([]),
    cta: link.optional().describe('Weiterführender Link unter den Einträgen'),
    gallery: fieldPolicy(z.enum(['logos', 'willkommen', 'indoor']).optional().describe('Bildgalerie statt des Bildes: Einträge links oben, Bilder treppenartig daneben'), 'shared'),
    look: fieldPolicy(z.enum(['stages', 'sky']).optional().describe('Partnerschaften als Bühnen je Eintrag oder als ein Himmel mit den Kampagnen als Drohnenformation (statt Bild und Galerie)'), 'shared'),
  }),
  z.object({
    // Abschluss mit Handlung und den Gesichtern der drei Geschäftsführer:innen.
    // Wie `cta`: ein Knopf, keine Zeile über der Überschrift (Marc, 01.11.2026)
    type: fieldPolicy(z.literal('landingCta'), 'shared'), ...sectionAnchor, ...todo,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().min(1), 'translatable')), button: link,
  }),
  z.object({
    // Alle Kontaktwege, Besuchs- und Postanschrift mit Icons, daneben das Team (Runde 20, Marc 04.11.2026). Nummern,
    // Adressen und Links kommen aus CONTACT (src/components/people.ts), nicht aus dem Text, damit sie nur an einer Stelle
    // stehen. Ohne Teamfoto erscheinen die Porträts der drei Geschäftsführer:innen.
    type: fieldPolicy(z.literal('contactDetails'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    visitNote: fieldPolicy(z.string().optional().describe('Satz unter der Besuchsadresse, z. B. "Meldet euch vorher kurz an."'), 'translatable'),
    image: image.optional().describe('Teamfoto; ohne Bild die Porträts der Geschäftsführer:innen'),
  }),
  z.object({
    // Danke-Seite (Runde 4, Moritz 18.11.2026): Kopf, Text, Chopper freut sich, dazu die freiwillige Frage nach der Quelle.
    // Die Antwort geht als zweite kleine Meldung über /api/contact (src/content/inquiry-source.mjs).
    type: fieldPolicy(z.literal('thanks'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    question: fieldPolicy(z.string().min(1), 'translatable'),
    options: z.array(z.object({ value: fieldPolicy(z.enum(SOURCE_IDS), 'shared'), label: fieldPolicy(z.string().min(1), 'translatable') })).min(2),
    otherLabel: fieldPolicy(z.string().min(1).describe('Beschriftung des Freitextfelds bei „Andere“'), 'translatable'),
    sendLabel: fieldPolicy(z.string().min(1), 'translatable'),
    doneText: fieldPolicy(z.string().min(1).describe('Rückmeldung nach dem Senden'), 'translatable'),
    cta: link.optional().describe('Weiterführender Link unter der Frage'),
  }),
  z.object({
    // Presse (Runde 4, Moritz 18.11.2026): Kopf mit Logoreihe als Sprungmarken, darunter die Beiträge als Zeitleiste mit
    // großem Medienlogo, Datum und Titel; ein Beitrag kann hervorgehoben sein. Link nur, wenn er belegt ist.
    type: fieldPolicy(z.literal('press'), 'shared'), ...sectionHeading,
    headline: fieldPolicy(z.string().min(1), 'translatable'), text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    cta: link.optional(),
    items: z.array(z.object({
      id: fieldPolicy(z.string().regex(/^[a-z0-9-]+$/).describe('Sprungmarke, z. B. "ntv"'), 'shared'),
      name: fieldPolicy(z.string().min(1).describe('Medium, erscheint als Überschrift').meta({'x-afe': {label: 'Medium', help: 'Name des Mediums, erscheint als Überschrift'}}), 'shared'),
      logo: brandPath.optional(),
      cleared: fieldPolicy(z.boolean().default(false).describe('Logo darf gezeigt werden; sonst der Name als Text'), 'shared'),
      knock: fieldPolicy(z.boolean().default(false).describe('Logo mit ausgesparter Schrift (ZDF, ntv)'), 'shared'),
      title: fieldPolicy(z.string().min(1).describe('Thema des Beitrags'), 'translatable'),
      date: fieldPolicy(z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).describe('Datum, z. B. 2025-06-21 oder 2026-01'), 'shared'),
      text: richText(fieldPolicy(z.string().min(1), 'translatable')),
      href: urlField(fieldPolicy(z.url().optional().describe('Beitrag, nur wenn belegt'), 'shared')),
      linkLabel: fieldPolicy(z.string().optional().describe('z. B. "Zum Artikel"'), 'translatable'),
      featured: fieldPolicy(z.boolean().default(false), 'shared'),
    })).min(1),
  }),
  z.object({
    // Anfrage in zwei Schritten (docs/DESIGN.md). Gesichter: ohne Angabe die drei Geschäftsführer:innen.
    type: fieldPolicy(z.literal('contactForm'), 'shared'), ...sectionAnchor, ...todo,
    kicker: fieldPolicy(z.string().optional(), 'translatable'),
    headline: fieldPolicy(z.string().min(1), 'translatable'),
    text: richText(fieldPolicy(z.string().optional(), 'translatable')),
    // Marc, 17.12.2026: „Alles, was tatsächlich gesetzt ist, selbst wenn es ein Default-Value ist, sollte angezeigt werden.“
    // Der wirksame Standard (dieselben Personen in derselben Reihenfolge wie FOUNDERS in Faces.astro) steht als JSON-Schema-
    // `default` und im Hilfetext. Bewusst kein Zod-.default(): das änderte die geparsten Daten und damit die
    // Übersetzungs-Fingerprints der Kontaktseite (scripts/i18n.test.mjs).
    people: z.array(personId).max(4).optional().meta({'x-afe': {label: 'Gesichter', help: `Ohne eigene Auswahl: ${FOUNDER_NAMES} (Ansprechpartner:innen)`}, default: FOUNDER_IDS}),
  }),
]);
for (const option of rawSectionSchema.options) {
  const type = option.shape.type.value, block = SECTION_BLOCKS[type];
  if (!block) throw Error(`Abschnittstyp ohne Editor-Namen in SECTION_BLOCKS: ${type}`);
  const own = option.meta() ?? {};
  z.globalRegistry.add(option, { ...own, 'x-afe': { ...own['x-afe'], block: { label: block.label }, help: block.help } });
}


// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------
export const sectionSchema = keyedSchema(rawSectionSchema, true);
const technical=schema=>fieldPolicy(schema.meta({'x-afe':{visibility:'hidden'}}),'shared');
const proofField=z.object({address:technical(z.string()),sourceFingerprint:technical(z.string().regex(/^[a-f0-9]{64}$/)),targetFingerprint:technical(z.string().regex(/^[a-f0-9]{64}$/))});
const evidenceField=proofField.extend({status:technical(z.enum(['adopted-existing','reviewed','unreviewed']))});
const translationMeta = {
 translationContractVersion:technical(z.literal(2).optional()),
 translationSourceHash:technical(z.string().regex(/^[a-f0-9]{64}$/).optional().describe('Fingerprint des übersetzbaren Quellstands, Vertrag Version 2')),
 translationEvidence:z.object({version:technical(z.literal(2)),addressing:technical(z.literal('stable-keys')),locale:technical(z.enum(['en','nl'])),sourceFingerprint:technical(z.string()),legacy:z.object({provenanceFile:technical(z.string()),migration:technical(z.string())}).optional(),fields:z.array(evidenceField).meta({'x-afe':{array:{insertable:true,removable:true,reorderable:true}}})}).optional().meta({'x-afe':{visibility:'hidden'}}),
 translationReview:z.array(proofField).optional().meta({'x-afe':{visibility:'hidden',array:{insertable:true,removable:true,reorderable:true}}}),
};
// Seitenköpfe (Seiten, Blog): Titel und Beschreibung sind die Angaben für Suchmaschinen und Browser-Tab.
const seoTitle = {label: 'Seitentitel (SEO)', help: 'Erscheint im Browser-Tab und als Titel in Suchmaschinen'};
const seoDescription = {label: 'Kurzbeschreibung (SEO)', help: 'Text unter dem Titel in Suchmaschinen, 50–160 Zeichen'};
const noindex = {label: 'Von Suchmaschinen ausschließen', help: 'Die Seite bleibt erreichbar, erscheint aber nicht in Suchergebnissen', visibility: 'advanced'};
const factHelp = 'Kann ein Projektfakt sein: Er kommt aus „Website-Daten › Projektfakten“ und ändert sich dort für alle Stellen.';
export const pageSchema = keyedSchema(z.object({
    ...translationMeta,
    title: afe(fieldPolicy(z.string().min(1), 'translatable'), seoTitle),
    description: afe(fieldPolicy(z.string().refine(text=>{const n=factText(text).length;return n>=50&&n<=160;},'Beschreibung braucht nach Faktenprojektion 50–160 Zeichen'), 'translatable'), seoDescription),
    noindex: afe(fieldPolicy(z.boolean().default(false), 'shared'), noindex),
    updated: afe(fieldPolicy(z.coerce.date().optional(), 'shared'), {
      label: 'Inhaltlich aktualisiert am', format: 'date', visibility: 'advanced',
      help: 'Datum der letzten wesentlichen Änderung für die Sitemap und strukturierte Daten. Ohne bekannten Stand leer lassen.',
    }),
    // Optional preview image for social shares; must come from an approved media host.
    image: imagePath(afe(fieldPolicy(z.string().refine(value => imageSource.safeParse(value).success, 'URL im Medienspeicher oder geprüfter Editor-Upload').optional(), 'shared'), {label: 'Vorschaubild beim Teilen', help: 'Erscheint, wenn die Seite in sozialen Netzwerken oder Messengern geteilt wird', visibility: 'advanced'}), 'flyingstars/uploads'),
    navLabel: afe(fieldPolicy(z.string().optional().describe('Kurzer Name in Listen. Anlass-Seiten: Menü und Footer nutzen menuLabel aus src/content/occasions.json'), 'translatable'), {label: 'Kurztitel (Menü & Listen)', help: 'Kurzer Name in Listen. Bei Anlass-Seiten nutzen Menü und Footer die Bezeichnung aus „Website-Daten › Anlässe“'}),
    sections: z.array(sectionSchema).min(1),
  }));

export const postSchema = keyedSchema(z.object({
    authorId:afe(personId, {label: 'Autor'}),
    // Bestehende WordPress-Fassung mit eigenen Sprachversionen, Bildern und Datumsangaben.
    legacyPath: afe(fieldPolicy(z.string().regex(/^\/(?:en\/)?[a-z0-9-]+$/).optional(), 'shared'), {label: 'Alte Webadresse', help: 'Adresse der bisherigen WordPress-Fassung', visibility: 'advanced'}),
    ...translationMeta,
    title: afe(fieldPolicy(z.string().min(1), 'translatable'), seoTitle),
    description: afe(fieldPolicy(z.string().refine(text=>{const n=factText(text).length;return n>=50&&n<=160;},'Beschreibung braucht nach Faktenprojektion 50–160 Zeichen'), 'translatable'), seoDescription),
    date: afe(fieldPolicy(z.coerce.date(), 'shared'), {label: 'Datum', format: 'date'}),
    updated: afe(fieldPolicy(z.coerce.date().optional(), 'shared'), {label: 'Aktualisiert am', format: 'date'}),
    tags: z.array(fieldPolicy(z.string(), 'shared')).default([]),
    cover: image.optional(),
    draft: fieldPolicy(z.boolean().default(false), 'shared'),
    // Herkunft für Nachvollziehbarkeit: Issue-Nummer des Intake, falls vorhanden.
    sourceIssue: fieldPolicy(z.number().int().positive().optional().meta({'x-afe':{group:'Herkunft'}}), 'shared'),
  }));

export const projectSchema = keyedSchema(z.object({
    ...translationMeta,
    title: afe(fieldPolicy(z.string().min(1), 'translatable'), {label: 'Projekttitel', help: 'Name der Referenz in Listen und Filtern'}),
    client: z.union([fieldPolicy(z.string(), 'translatable'),projectFactRefSchema]).optional().meta({'x-afe':{group:'Showdaten',label:'Auftraggeber',help:factHelp}}),
    showcase: projectShowcaseSchema.optional().meta({'x-afe':{group:'Fallstudie',label:'Fallstudie',help:'Eigene Seite mit Geschichte, Showbildern und Kennzahlen'}}),
    date: afe(z.union([projectFactRefSchema,fieldPolicy(z.coerce.date(), 'shared')]), {label: 'Showdatum', help: factHelp}),
    location: z.union([fieldPolicy(z.string(), 'translatable'),projectFactRefSchema]).optional().meta({'x-afe':{group:'Showdaten',label:'Spielort',help:factHelp}}),
    // Für den Referenzen-Filter; an jeder Referenz, nicht nur an Fallstudien. Unbekannt: weglassen.
    // Hauptanlass aus src/content/occasions.json: Referenzfilter, Fallstudien-CTA (Vorauswahl im Formular). Pflicht an jeder Referenz.
    occasion: afe(fieldPolicy(occasionEnum.describe('Hauptanlass (Kategorie)'), 'shared'), {label: 'Hauptanlass', help: 'Kategorie im Referenzfilter; wählt in der Anfrage den Anlass vor'}),
    moreOccasions: z.array(fieldPolicy(occasionEnum, 'shared')).optional().describe('Weitere Anlässe, unter denen die Show im Referenzfilter auch erscheint').meta({'x-afe':{label:'Weitere Anlässe'}}),
    drones: z.union([fieldPolicy(z.number().int().positive(), 'shared'),projectFactRefSchema]).optional().describe('Drohnen in der Show').meta({'x-afe':{label:'Drohnenzahl',help:factHelp}}),
    summary: fieldPolicy(z.string().min(30).max(200).meta({'x-afe':{group:'Projektkarte',label:'Kurzbeschreibung',help:'Zwei, drei Sätze auf der Projektkarte (30–200 Zeichen)'}}), 'translatable'),
    cover: image.optional(),
    featured: fieldPolicy(z.boolean().default(false).meta({'x-afe':{group:'Veröffentlichung',label:'Auf der Startseite hervorheben'}}), 'shared'),
    draft: fieldPolicy(z.boolean().default(false), 'shared'),
    sourceIssue: fieldPolicy(z.number().int().positive().optional().meta({'x-afe':{group:'Herkunft'}}), 'shared'),
  }));

export const faqSchema = keyedSchema(z.object({
    ...translationMeta,
    question: afe(fieldPolicy(z.string().min(5), 'translatable'), {label: 'Frage'}),
    tags: z.array(fieldPolicy(z.string(), 'shared')).default([]),
    order: afe(fieldPolicy(z.number().int().default(100), 'shared'), {label: 'Reihenfolge', help: 'Kleinere Zahlen stehen weiter oben', visibility: 'advanced'}),
    draft: fieldPolicy(z.boolean().default(false), 'shared'),
    sourceIssue: fieldPolicy(z.number().int().positive().optional().meta({'x-afe':{group:'Herkunft'}}), 'shared'),
  }));

export const contentSchemas = { pages: pageSchema, posts: postSchema, projects: projectSchema, faq: faqSchema };

// ---------------------------------------------------------------------------
// Editor-Präsentation (x-afe, AFE 0.7.0). Jedes Feld bekommt einen kurzen deutschen Namen: eine eigene Angabe am Feld,
// sonst eine kurze deutsche Beschreibung (.describe), sonst FIELD_LABELS nach Feldschlüssel. Längere Beschreibungen
// erscheinen dann als Hilfetext unter dem Namen statt als Name. Feldnamen und Prüfungen bleiben unverändert.
// ---------------------------------------------------------------------------
const WRAPPERS = new Set(['optional', 'default', 'nullable', 'prefault', 'readonly', 'catch']);
const coreOf = (schema) => { while (WRAPPERS.has(schema._def.type)) schema = schema._def.innerType; return schema; };
const isShort = (text) => !!text && [...text].length <= 40 && !/[;:()!?\n]|\.(?:\s|$)/u.test(text);
const isBoolean = (node) => coreOf(node)._def.type === 'boolean';
const isEnum = (node) => coreOf(node)._def.type === 'enum';
const choices = (labels) => Object.fromEntries(Object.entries(labels).map(([value, label]) => [value, { label }]));
const FIELD_LABELS = {
  headline: 'Überschrift', kicker: 'Dachzeile', eyebrow: 'Dachzeile', title: 'Titel', subtitle: 'Unterzeile',
  text: 'Text', body: 'Text', description: 'Beschreibung', note: 'Kleingedrucktes', question: 'Frage',
  label: 'Bezeichnung', name: (node) => isEnum(node) ? 'Paket' : 'Name', value: 'Wert', unit: 'Einheit',
  href: 'Linkziel', linkLabel: 'Linktext', ref: 'Referenz',
  cta: (node) => /^(Weiterführender Link|Textlink)/.test(node.description ?? '') ? 'Weiterführender Link' : 'Button',
  button: 'Button', secondary: (node) => isBoolean(node) ? 'Nachrangig' : 'Zweiter Button', more: 'Weiterer Link', download: 'Download',
  image: 'Bild', poster: 'Vorschaubild (Poster)', src: 'Bild', alt: 'Bildbeschreibung (Alt-Text)', caption: 'Bildunterschrift',
  width: { label: 'Breite (px)', visibility: 'advanced' }, height: { label: 'Höhe (px)', visibility: 'advanced' },
  photos: { label: 'Fotos', member: 'Foto' }, cover: 'Titelbild', proofImage: 'Belegbild', proofText: 'Belegtext',
  video: 'Video', videoLabel: 'Video-Beschriftung', show: 'Formations-Animation', scene: 'Szene', campaign: 'Kampagne',
  gallery: { label: 'Bildgalerie', choices: choices({ logos: 'Logos', willkommen: 'Willkommen', indoor: 'Indoor' }) },
  icon: 'Symbol', logo: 'Logo', file: 'Logo-Datei', logos: { label: 'Logos', member: 'Logo' }, customers: { label: 'Kunden', member: 'Kunde' },
  detail: { label: 'Dunkle Details behalten', visibility: 'advanced' }, tall: { label: 'Höher darstellen', visibility: 'hidden' },
  cleared: 'Logo freigegeben', knock: { label: 'Logo mit ausgesparter Schrift', visibility: 'advanced' },
  pressLabel: 'Zeile vor der Presse', pressHeadline: 'Überschrift Presse', pressItems: { label: 'Presse', member: 'Medium', visibility: 'advanced' },
  qualityHeadline: 'Überschrift Qualität & Sicherheit', quality: { label: 'Qualität & Sicherheit', member: 'Nachweis' },
  items: { label: 'Einträge', member: 'Eintrag' }, entries: { label: 'Einträge', member: 'Eintrag' },
  cards: { label: 'Karten', member: 'Karte' }, stats: { label: 'Kennzahlen', member: 'Kennzahl' }, facts: { label: 'Kennzahlen', member: 'Kennzahl' },
  points: { label: 'Kernpunkte', member: 'Punkt' }, words: { label: 'Wechselnde Wörter', member: 'Wort' },
  steps: { label: 'Schritte', member: 'Schritt' }, groups: { label: 'Gruppen', member: 'Gruppe' }, tags: 'Schlagwörter',
  columns: { label: 'Spalten', member: 'Spalte' }, rows: { label: 'Zeilen', member: 'Zeile' }, cells: { label: 'Zellen', member: 'Zelle' }, values: 'Werte',
  rowHeader: 'Erste Spalte', tone: { label: 'Bewertung', choices: choices({ y: 'Ja', n: 'Nein', p: 'Teilweise' }) },
  comparison: 'Vergleichstabelle', marks: { label: 'Stationen', member: 'Station' }, shortcut: 'Abkürzung (Express)',
  places: { label: 'Orte', member: 'Ort' }, address: { label: 'Anschrift', choices: choices({ visit: 'Besuchsadresse', post: 'Postanschrift' }) },
  lat: { label: 'Breitengrad', visibility: 'advanced' }, lon: { label: 'Längengrad', visibility: 'advanced' },
  occasion: 'Anlass', moreOccasions: 'Weitere Anlässe', category: 'Kategorie', season: 'Saison (Monate)',
  limit: 'Anzahl', order: 'Reihenfolge', filters: 'Filter', openFirst: 'Erste Frage geöffnet', closing: 'Abschluss',
  tiers: { label: 'Preisstufen', member: 'Preisstufe' }, badge: 'Etikett', highlight: 'Hervorheben', price: 'Preis',
  features: { label: 'Leistungen', member: 'Leistung' }, orb: 'Punktfigur', shape: { label: 'Form', choices: choices({ ring: 'Ring', sphere: 'Kugel', torus: 'Torus' }) }, color: 'Farbe (RGB)', count: 'Anzahl Punkte',
  packages: { label: 'Paketkarten', member: 'Paket' }, compact: 'Kurzfassung', loop: { label: 'Ablauf', choices: choices({ start: 'Startseite', marke: 'Marken & Werbung', hochzeit: 'Hochzeit' }) },
  customPrice: 'Eigener Preis', prefix: 'Vorsatz', amount: 'Betrag', bonus: 'Bonus',
  factors: { label: 'Preisfaktoren', member: 'Faktor' }, dots: { label: 'Punktfeld', choices: choices({ area: 'Fläche', drones: 'Drohnen', duration: 'Showdauer' }) },
  variant: { label: 'Variante', choices: choices({ outdoor: 'Outdoor', indoor: 'Indoor' }) },
  responsibilities: { label: 'Zuständigkeiten', member: 'Aufgabe' }, safeguards: { label: 'Schutzmaßnahmen', member: 'Maßnahme' },
  gate: 'Freigabe-Schritt', duration: 'Dauer', ownNumbers: 'Ohne automatische Nummer', lead: 'Hauptkachel',
  look: { label: 'Darstellung', choices: choices({ stages: 'Bühnen', sky: 'Himmel' }) },
  layout: { label: 'Darstellung', choices: choices({ collage: 'Porträt-Collage', photos: 'Fotocollage' }) },
  mediaSide: { label: 'Medienseite', choices: choices({ left: 'Links', right: 'Rechts' }) }, headAbove: 'Überschrift über voller Breite',
  members: { label: 'Teammitglieder', member: 'Person' }, memberTexts: { label: 'Eigene Rollen & Texte', member: 'Person' },
  personId: 'Person', role: 'Rolle', bio: 'Kurzvorstellung', people: 'Gesichter',
  visitNote: 'Hinweis zur Besuchsadresse', options: { label: 'Antwortmöglichkeiten', member: 'Antwort' },
  otherLabel: 'Beschriftung „Andere“', sendLabel: 'Beschriftung Senden-Button',
  featured: 'Hervorgehoben', date: 'Datum', drones: 'Drohnenzahl', projects: { label: 'Referenzen', member: 'Referenz' },
  client: 'Auftraggeber', location: 'Spielort', when: 'Zeitpunkt',
  id: (node) => /^Kennung/.test(node.description ?? '') ? 'Kennung' : 'Sprungmarke (Anker)',
  sections: { label: 'Abschnitte', member: 'Abschnitt' }, lines: { label: 'Titelzeilen (veraltet)', visibility: 'hidden' },
  draft: 'Entwurf (nicht sichtbar)', updated: 'Aktualisiert am', summary: 'Kurzbeschreibung (Projektkarte)',
  sourceIssue: { label: 'Herkunft (Issue-Nummer)', visibility: 'advanced' },
};
// Bei diesen Schlüsseln ist die Beschreibung am Feld eine Anleitung („Lucide-Name“, „Ein Satz“), kein Name: der Name kommt
// aus FIELD_LABELS, die Beschreibung erscheint als Hilfe darunter.
const NAME_FROM_KEY = new Set(['text', 'body', 'eyebrow', 'kicker', 'headline', 'title', 'label', 'value', 'icon', 'logo', 'image', 'cta', 'secondary', 'href', 'highlight', 'factors', 'closing', 'tags', 'note']);
// Pflege-Hinweise, die nicht zum Namen gehören: technische Felder liegen hinter „Erweitert“.
const ADVANCED_KEYS = new Set(['id', 'width', 'height', 'lat', 'lon', 'detail', 'knock', 'sourceIssue', 'surface']);

/** Gaps found while labelling (for checks): fields that still fall back to their key, and shared nodes with two names. */
export const editorLabelGaps = { missing: [], conflicts: [] };
const plans = new Map(), visited = new Set(), lists = new Set();
const hiddenNode = (node) => [node.meta()?.['x-afe'], coreOf(node).meta()?.['x-afe']].some(meta => meta?.visibility === 'hidden');
function planField(field, key, at) {
  const own = field.meta()?.['x-afe'] ?? {}, inner = coreOf(field).meta()?.['x-afe'] ?? {};
  if (hiddenNode(field) || coreOf(field)._def.type === 'literal' && key === 'type') return;
  if (own.label !== undefined || own.block || inner.label !== undefined || inner.block) return;
  const description = field.description || coreOf(field).description;
  const entry = FIELD_LABELS[key], spec = typeof entry === 'function' ? { label: entry(field) } : typeof entry === 'string' ? { label: entry } : { ...entry };
  // A short German description already is the name; writing it again as label would repeat it as help text.
  if (isShort(description) && (!NAME_FROM_KEY.has(key) || description === spec.label)) delete spec.label;
  else if (spec.label === undefined) { editorLabelGaps.missing.push(at); return; }
  if (ADVANCED_KEYS.has(key) && !spec.visibility && !own.visibility && !inner.visibility) spec.visibility = 'advanced';
  if (own.visibility || inner.visibility) delete spec.visibility;
  const previous = plans.get(field);
  if (previous && previous.label !== spec.label) editorLabelGaps.conflicts.push(`${at}: ${previous.label} ≠ ${spec.label}`);
  if (!previous && Object.keys(spec).length) plans.set(field, spec);
}
// Hidden subtrees (translation evidence, list keys, developer notes) keep their list policy but need no names.
function planTree(schema, key, at, hidden = false) {
  if (!schema?._def || visited.has(schema)) return;
  visited.add(schema);
  const def = schema._def, quiet = hidden || hiddenNode(schema);
  if (def.type === 'array') lists.add(schema);
  if (schema.shape) for (const [name, child] of Object.entries(schema.shape)) { if (!quiet) planField(child, name, `${at}.${name}`); planTree(child, name, `${at}.${name}`, quiet); }
  if (schema.options) schema.options.forEach((child, index) => planTree(child, key, `${at}<${child.shape?.type?.value ?? index}>`, quiet));
  if (def.innerType) planTree(def.innerType, key, at, quiet);
  if (def.element) planTree(def.element, key, `${at}[]`, quiet);
  if (def.items) def.items.forEach((child, index) => planTree(child, key, `${at}.${index}`, quiet));
}
const COLLECTIONS = { pages: 'Seiten', posts: 'Blogartikel', projects: 'Referenzen', faq: 'Häufige Fragen' };
for (const [directory, schema] of Object.entries(contentSchemas)) {
  z.globalRegistry.add(schema, { ...schema.meta(), 'x-afe': { ...schema.meta()?.['x-afe'], collection: { label: COLLECTIONS[directory], title: [directory === 'faq' ? 'question' : 'title'], operations: ['update'] } } });
  planTree(schema, '', directory);
}
// AFE merges a wrapper's x-afe shallowly over its list's, so the member name belongs to the list itself, beside its policy.
const members = new Map();
for (const [node, { member, ...spec }] of plans) {
  const meta = node.meta() ?? {};
  z.globalRegistry.add(node, { ...meta, 'x-afe': { ...meta['x-afe'], ...spec } });
  if (member) members.set(coreOf(node), member);
}
// Lists are edited through their existing Zod constraints: every present and future nested list gets the editor's
// capabilities without a second section/field catalogue.
for (const list of lists) {
  const meta = list.meta() ?? {}, array = meta['x-afe']?.array;
  z.globalRegistry.add(list, { ...meta, 'x-afe': { ...meta['x-afe'], array: { ...(list._def.element === sectionSchema ? { role: 'blocks', discriminator: 'type' } : {}), ...(members.has(list) ? { member: members.get(list) } : {}), insertable: true, removable: true, reorderable: true, ...array } } });
}
