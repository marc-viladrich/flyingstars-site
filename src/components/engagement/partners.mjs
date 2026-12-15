// Motive der Partnerschaften auf /nachhaltigkeit/ (#referenzen), nach dem Titel des Eintrags (Moritz' Texte bleiben im
// YAML). photo = Showfoto aus dem Galerie-Manifest, formation = Kampagnenname als Drohnenformation (formations.json),
// reel = Showfolge der Fallstudie; der Himmel (EngagementSky) spielt daraus NICHT die ganze Show, sondern den kurzen
// Highlight-Reel der Referenzkarten (teaser.fsb, reference-teasers.mjs; Marc 15.12.2026: „knapp und to the point“, wie
// auf Startseite und /referenzen/). teaser = { slug, src } davon, still = dasselbe Standbild wie auf der Referenzkarte.
// caseRoute = Fallstudie, zu der der ganze Eintrag führt.
import { referenceTeaserOf } from '../../content/reference-teasers.mjs';
/** @typedef {{formation?: string, photo?: {slug: string, pos: string}, reel?: string, caseRoute?: string}} PartnerSource */
/** @typedef {PartnerSource & {teaser?: {slug: string, src: string}, still?: string}} PartnerVisual */
/** @type {Record<string, PartnerSource | undefined>} */
const PARTNER_VISUALS = {
  'KEIN BOCK AUF NAZIS': {
    formation: 'KEIN BOCK AUF NAZIS',
    reel: '/media/projekte/kein-bock-auf-nazis/showfolge.json',
    caseRoute: '/referenzen/kein-bock-auf-nazis/',
  },
  '#BÖLLERCIAO': {
    photo: { slug: 'boellerciao-1', pos: '50% 40%' },
    formation: '#BÖLLERCIAO',
    reel: '/media/projekte/boellerciao/showfolge.json',
    caseRoute: '/referenzen/boellerciao/',
  },
};

/** @param {string} title @returns {PartnerVisual} */
export function partnerVisual(title) {
  const v = PARTNER_VISUALS[title.toUpperCase()] ?? {};
  const t = referenceTeaserOf(v.reel);
  return t ? { ...v, teaser: { slug: t.slug, src: t.src }, still: `/media/referenzen/${t.slug}.svg` } : v;
}

/** „seit 2025“ → { prefix: 'seit', year: '2025' }; andere Werte bleiben ungeteilt. */
export function splitSince(value) {
  if (typeof value !== 'string') return null;
  const m = /^(.*?)\s*(\d{4})$/.exec(value.trim());
  return m ? { prefix: m[1], year: m[2] } : null;
}
