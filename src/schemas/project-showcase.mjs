import {keyedText} from '../i18n/list-keys.mjs';
import {fieldPolicy} from '../i18n/field-policy.mjs';
import {factText} from '../content/show-extras.mjs';
import {projectFactRefSchema} from './project-facts.mjs';
import { z } from 'zod';
import {imageSource,imageMetadata} from './media.mjs';
/** @template {import('zod').ZodType} T @param {string} group @param {T} schema @param {Record<string, unknown>} [afe] @returns {T} */
const grouped=(group,schema,afe={})=>schema.meta({...schema.meta(),'x-afe':{...schema.meta()?.['x-afe'],group,...afe}});
/** Redaktioneller Name und Hilfe im Editor (x-afe); Feldname und Prüfung bleiben unverändert.
 * @template {import('zod').ZodType} T @param {T} schema @param {Record<string, unknown>} afe @returns {T} */
const named=(schema,afe)=>schema.meta({...schema.meta(),'x-afe':{...schema.meta()?.['x-afe'],...afe}});
const factHelp='Kann ein Projektfakt sein: Er kommt aus „Website-Daten › Projektfakten“ und ändert sich dort für alle Stellen.';

// Project-specific presentation stays in the content collection, shared by
// the gallery, canonical case route and existing /projekte/ routes.
const photograph = z.object({
  src: named(imageSource,{label:'Bild'}),
  alt: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Bildbeschreibung (Alt-Text)',help:'Beschreibt das Bild für Screenreader und Suchmaschinen'}),
  caption: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Bildunterschrift'}),
}).meta(imageMetadata);

// Projektordner-Clips oder die registrierten Originale aus src/lib/videos.ts (/media/video/<key>-v1.mp4, seit 08.12.2026 lokal).
const localClip = /^\/media\/(?:projekte\/[a-z0-9-]+\/[a-z0-9-]+|video\/[a-z0-9-]+)\.mp4$/;
const clipSource = z.string().refine(value => localClip.test(value) || z.url().safeParse(value).success);
const caseLink = named(z.object({
  href: named(fieldPolicy(z.string().refine(value => localClip.test(value) || z.url({protocol:/^https$/}).safeParse(value).success), 'shared'),{label:'Linkziel',format:'url'}),
  label: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Linktext'}),
}),{label:'Video-Link'});
const setlistItem = keyedText(fieldPolicy(z.string().min(1), 'translatable')).extend({
  sceneId: named(fieldPolicy(z.string().min(1).optional(), 'shared'), {
    label: 'Szenen-ID',
    help: 'Feste Zuordnung zur Szene in der Showfolge (bleibt beim Umsortieren erhalten)',
    visibility: 'advanced',
  }),
}).strict();

export const projectShowcaseSchema = z.object({
  route: grouped('Adresse', fieldPolicy(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), 'shared'),{label:'Webadresse (Slug)',help:'Letzter Teil der Adresse, z. B. eon-hamburg für /referenzen/eon-hamburg/'}),
  order: grouped('Adresse', fieldPolicy(z.number().int().positive(), 'shared'),{label:'Reihenfolge',help:'Position unter den Fallstudien',visibility:'advanced'}),
  name: grouped('Titel & Darstellung', fieldPolicy(z.string().min(1), 'translatable'),{label:'Projektname'}),
  // Search/social title and description of the case page, without the site name.
  meta: named(z.object({ title: named(fieldPolicy(z.string().refine(v=>factText(v).length>0&&factText(v).length<=70), 'translatable'),{label:'Seitentitel (SEO)',help:'Titel in Suchmaschinen und Browser-Tab, höchstens 70 Zeichen, ohne „FlyingStars“'}), description: named(fieldPolicy(z.string().refine(v=>factText(v).length>=50&&factText(v).length<=160), 'translatable'),{label:'Kurzbeschreibung (SEO)',help:'Text unter dem Titel in Suchmaschinen, 50–160 Zeichen'}) }),{label:'Suchmaschinen (SEO)'}),
  cardTitle: grouped('Titel & Darstellung', fieldPolicy(z.string().min(1), 'translatable'),{label:'Kartentitel',help:'Titel auf der Referenzkarte'}),
  category: grouped('Titel & Darstellung', fieldPolicy(z.string().min(1), 'translatable'),{label:'Kategorie'}),
  // Meta-Zeile über dem Titel (Anlass · Ort · Datum); optional
  kicker: grouped('Titel & Darstellung', fieldPolicy(z.string().min(1).optional(), 'translatable'),{label:'Dachzeile',help:'Zeile über dem Titel, z. B. Anlass · Ort · Datum'}),
  titleLines: grouped('Titel & Darstellung', z.array(keyedText(named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Titelzeile'}))).min(1).max(2),{label:'Titelzeilen',help:'Der große Titel der Fallstudie in ein oder zwei Zeilen'}),
  titleChars: grouped('Titel & Darstellung', fieldPolicy(z.number().int().positive(), 'shared'),{label:'Titelbreite (Zeichen)',help:'Längste Titelzeile in Zeichen; bestimmt die Schriftgröße',visibility:'advanced'}),
  tagline: grouped('Titel & Darstellung', fieldPolicy(z.string().min(1), 'translatable'),{label:'Untertitel'}),
  accent: grouped('Titel & Darstellung', fieldPolicy(z.string().regex(/^#[a-fA-F0-9]{6}$/), 'shared'),{label:'Akzentfarbe',help:'Hex-Farbe, z. B. #FF6A00',visibility:'advanced'}),
  drones: grouped('Showdaten', z.union([fieldPolicy(z.number().int().positive(), 'shared'),projectFactRefSchema]).optional(),{label:'Drohnenzahl',help:factHelp}),
  heroVideo: grouped('Showdaten', fieldPolicy(clipSource.optional(), 'shared'),{label:'Hero-Video',help:'Kurzer Clip im Seitenkopf',visibility:'advanced'}),
  // A published film can be linked without inventing a self-hosted hero loop.
  videoLink: named(z.union([
    named(z.object({ href: named(fieldPolicy(z.url(), 'shared'),{label:'Linkziel',format:'url'}), label: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Linktext'}) }),{label:'Video-Link'}),
    named(z.array(caseLink).min(1),{label:'Video-Links',array:{member:'Video-Link'}}),
  ]).optional(),{label:'Video-Links',help:'Veröffentlichter Film zur Show'}),
  credits: named(z.array(z.object({ label: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Bezeichnung'}), value: named(z.union([fieldPolicy(z.string().min(1), 'translatable'),projectFactRefSchema]),{label:'Wert',help:factHelp}) })).min(1),{label:'Eckdaten',help:'Auftraggeber, Ort, Datum und weitere Angaben',array:{member:'Angabe'}}),
  numbers: named(z.array(z.object({ value: named(z.union([fieldPolicy(z.number().int().nonnegative(), 'shared'),projectFactRefSchema]),{label:'Zahl',help:factHelp}), label: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Bezeichnung'}) })).min(1),{label:'Kennzahlen',array:{member:'Kennzahl'}}),
  // Ein Schritt zeigt ein Foto oder, mit Showfolge, eine Szene daraus (scene = ID in showfolge.json, Marc 02.12.2026:
  // „an der Stelle, wo wir aktuell das Bild in and out faden, die unterschiedlichen Animationen“)
  story: named(z.array(z.object({
    kicker: named(fieldPolicy(z.string().min(1).optional(), 'translatable'),{label:'Dachzeile'}),
    title: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Titel'}),
    text: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Text',format:'markdown'}),
    image: named(photograph.optional(),{label:'Bild'}),
    scene: named(fieldPolicy(z.string().regex(/^[a-z0-9]+( [a-z0-9]+)*$/).optional(), 'shared'),{label:'Szene der Showfolge',help:'Statt eines Fotos eine Szene aus der Showfolge',visibility:'advanced'}),
  // Ein Schritt ohne Bild lässt das vorige stehen (Marc, 07.12.2026: dasselbe Bild mehrfach ist nicht veröffentlichbar);
  // der erste braucht eines, und eine Geschichte aus Szenen hat in jedem Schritt eine
  })).min(1).refine((steps) => !steps.length || steps[0].image || steps[0].scene, 'erster Schritt: image oder scene')
    .refine((steps) => !steps.some((step) => step.scene) || steps.every((step) => step.scene), 'scene in allen Schritten oder in keinem'),{label:'Geschichte',help:'Die Show Schritt für Schritt, je Schritt ein Foto',array:{member:'Schritt'}}),
  formation: named(z.object({
    src: named(fieldPolicy(z.string().regex(/^\/media\/projekte\/[a-z]+\/formation\.json$/), 'shared'),{label:'Formationsdatei',visibility:'advanced'}),
    title: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Titel'}),
    text: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Text',format:'markdown'}),
  }).optional(),{label:'Interaktive Formation'}),
  // Showfolge aus der echten Showdatei (scripts/showfolge-export.mjs): ersetzt die Liste „Was am Himmel zu sehen war“ durch
  // eine Bühne mit Karten. Die Namen der Bilder liefert die letzte Setlist-Gruppe, Eintrag für Eintrag (übersetzbar).
  sequence: named(z.object({
    src: named(fieldPolicy(z.string().regex(/^\/media\/projekte\/[a-z0-9-]+\/showfolge\.json$/), 'shared'),{label:'Showfolge-Datei'}),
    text: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Text'}),
  }).optional(),{label:'Showfolge',help:'Bühne mit den Bildern aus der echten Showdatei',visibility:'advanced'}),
  gallery: named(z.array(photograph).default([]),{label:'Showbilder',array:{role:'blocks',member:'Showbild',create:'pick',reorderable:true,insertable:true,removable:true,itemLabel:['caption']}}),
  portrait: grouped('Showdaten', fieldPolicy(z.boolean().default(false), 'shared'),{label:'Hochformat-Bilder',help:'Bilder der Fallstudie im Hochformat zeigen',visibility:'advanced'}),
  setlist: named(z.array(named(z.object({ title: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Titel'}), items: named(z.array(setlistItem).min(1),{label:'Motive',array:{member:'Motiv'}}) }),{label:'Motivgruppe'})).min(1),{label:'Show-Motive (Setlist)',help:'Was am Himmel zu sehen war, in Gruppen',array:{member:'Gruppe'}}),
  press: named(z.array(z.object({ publication: named(fieldPolicy(z.string().min(1), 'shared'),{label:'Medium'}), date: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Datum'}), title: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Titel'}), text: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Text',format:'markdown'}) })).default([]),{label:'Presse',array:{member:'Beitrag'}}),
  nextRoute: grouped('Adresse', fieldPolicy(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), 'shared'),{label:'Nächste Fallstudie (Slug)',help:'Webadresse der Fallstudie, auf die am Ende verlinkt wird',visibility:'advanced'}),
  cta: named(z.object({ title: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Überschrift'}), text: named(fieldPolicy(z.string().min(1), 'translatable'),{label:'Text',format:'markdown'}) }),{label:'Anfrage-Aufruf'}),
});

