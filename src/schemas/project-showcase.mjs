import {keyedText} from '../i18n/list-keys.mjs';
import {fieldPolicy} from '../i18n/field-policy.mjs';
import {factText} from '../content/show-extras.mjs';
import {projectFactRefSchema} from './project-facts.mjs';
import { z } from 'zod';
import {imageSource,imageMetadata} from './media.mjs';
/** @template {import('zod').ZodType} T @param {string} group @param {T} schema @returns {T} */
const grouped=(group,schema)=>schema.meta({...schema.meta(),'x-afe':{...schema.meta()?.['x-afe'],group}});

// Project-specific presentation stays in the content collection, shared by
// the gallery, canonical case route and existing /projekte/ routes.
const photograph = z.object({
  src: imageSource,
  alt: fieldPolicy(z.string().min(1), 'translatable'),
  caption: fieldPolicy(z.string().min(1), 'translatable'),
}).meta(imageMetadata);

// Projektordner-Clips oder die registrierten Originale aus src/lib/videos.ts (/media/video/<key>-v1.mp4, seit 08.12.2026 lokal).
const localClip = /^\/media\/(?:projekte\/[a-z0-9-]+\/[a-z0-9-]+|video\/[a-z0-9-]+)\.mp4$/;
const clipSource = z.string().refine(value => localClip.test(value) || z.url().safeParse(value).success);
const caseLink = z.object({
  href: fieldPolicy(z.string().refine(value => localClip.test(value) || z.url({protocol:/^https$/}).safeParse(value).success), 'shared'),
  label: fieldPolicy(z.string().min(1), 'translatable'),
});

export const projectShowcaseSchema = z.object({
  route: grouped('Adresse', fieldPolicy(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), 'shared')),
  order: grouped('Adresse', fieldPolicy(z.number().int().positive(), 'shared')),
  name: grouped('Titel & Darstellung', fieldPolicy(z.string().min(1), 'translatable')),
  // Search/social title and description of the case page, without the site name.
  meta: z.object({ title: fieldPolicy(z.string().refine(v=>factText(v).length>0&&factText(v).length<=70), 'translatable'), description: fieldPolicy(z.string().refine(v=>factText(v).length>=50&&factText(v).length<=160), 'translatable') }),
  cardTitle: grouped('Titel & Darstellung', fieldPolicy(z.string().min(1), 'translatable')),
  category: grouped('Titel & Darstellung', fieldPolicy(z.string().min(1), 'translatable')),
  // Meta-Zeile über dem Titel (Anlass · Ort · Datum); optional
  kicker: grouped('Titel & Darstellung', fieldPolicy(z.string().min(1).optional(), 'translatable')),
  titleLines: grouped('Titel & Darstellung', z.array(keyedText(fieldPolicy(z.string().min(1), 'translatable'))).min(1).max(2)),
  titleChars: grouped('Titel & Darstellung', fieldPolicy(z.number().int().positive(), 'shared')),
  tagline: grouped('Titel & Darstellung', fieldPolicy(z.string().min(1), 'translatable')),
  accent: grouped('Titel & Darstellung', fieldPolicy(z.string().regex(/^#[a-fA-F0-9]{6}$/), 'shared')),
  drones: grouped('Showdaten', z.union([fieldPolicy(z.number().int().positive(), 'shared'),projectFactRefSchema]).optional()),
  heroVideo: grouped('Showdaten', fieldPolicy(clipSource.optional(), 'shared')),
  // A published film can be linked without inventing a self-hosted hero loop.
  videoLink: z.union([
    z.object({ href: fieldPolicy(z.url(), 'shared'), label: fieldPolicy(z.string().min(1), 'translatable') }),
    z.array(caseLink).min(1),
  ]).optional(),
  credits: z.array(z.object({ label: fieldPolicy(z.string().min(1), 'translatable'), value: z.union([fieldPolicy(z.string().min(1), 'translatable'),projectFactRefSchema]) })).min(1),
  numbers: z.array(z.object({ value: z.union([fieldPolicy(z.number().int().nonnegative(), 'shared'),projectFactRefSchema]), label: fieldPolicy(z.string().min(1), 'translatable') })).min(1),
  // Ein Schritt zeigt ein Foto oder, mit Showfolge, eine Szene daraus (scene = ID in showfolge.json, Marc 02.12.2026:
  // „an der Stelle, wo wir aktuell das Bild in and out faden, die unterschiedlichen Animationen“)
  story: z.array(z.object({
    kicker: fieldPolicy(z.string().min(1).optional(), 'translatable'),
    title: fieldPolicy(z.string().min(1), 'translatable'),
    text: fieldPolicy(z.string().min(1), 'translatable'),
    image: photograph.optional(),
    scene: fieldPolicy(z.string().regex(/^[a-z0-9]+( [a-z0-9]+)*$/).optional(), 'shared'),
  // Ein Schritt ohne Bild lässt das vorige stehen (Marc, 07.12.2026: dasselbe Bild mehrfach ist nicht veröffentlichbar);
  // der erste braucht eines, und eine Geschichte aus Szenen hat in jedem Schritt eine
  })).min(1).refine((steps) => !steps.length || steps[0].image || steps[0].scene, 'erster Schritt: image oder scene')
    .refine((steps) => !steps.some((step) => step.scene) || steps.every((step) => step.scene), 'scene in allen Schritten oder in keinem'),
  formation: z.object({
    src: fieldPolicy(z.string().regex(/^\/media\/projekte\/[a-z]+\/formation\.json$/), 'shared'),
    title: fieldPolicy(z.string().min(1), 'translatable'),
    text: fieldPolicy(z.string().min(1), 'translatable'),
  }).optional(),
  // Showfolge aus der echten Showdatei (scripts/showfolge-export.mjs): ersetzt die Liste „Was am Himmel zu sehen war“ durch
  // eine Bühne mit Karten. Die Namen der Bilder liefert die letzte Setlist-Gruppe, Eintrag für Eintrag (übersetzbar).
  sequence: z.object({
    src: fieldPolicy(z.string().regex(/^\/media\/projekte\/[a-z0-9-]+\/showfolge\.json$/), 'shared'),
    text: fieldPolicy(z.string().min(1), 'translatable'),
  }).optional(),
  gallery: z.array(photograph).default([]),
  portrait: grouped('Showdaten', fieldPolicy(z.boolean().default(false), 'shared')),
  setlist: z.array(z.object({ title: fieldPolicy(z.string().min(1), 'translatable'), items: z.array(keyedText(fieldPolicy(z.string().min(1), 'translatable'))).min(1) })).min(1),
  press: z.array(z.object({ publication: fieldPolicy(z.string().min(1), 'translatable'), date: fieldPolicy(z.string().min(1), 'translatable'), title: fieldPolicy(z.string().min(1), 'translatable'), text: fieldPolicy(z.string().min(1), 'translatable') })).default([]),
  nextRoute: grouped('Adresse', fieldPolicy(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), 'shared')),
  cta: z.object({ title: fieldPolicy(z.string().min(1), 'translatable'), text: fieldPolicy(z.string().min(1), 'translatable') }),
});

