// Kuratierte Kurz-Schnitte für die Hover-Vorschau auf der Referenzen-Seite.
// Jeder Eintrag wählt gezielt prägnante Einstellungen (Index in die jeweilige Hero-Schnittliste
// aus src/content/show-reels.mjs) aus, die als eine einzige kompakte FSB-Datei je Show
// unter /media/projekte/<slug>/showfolge/teaser.fsb (+ .fsb.br) vorliegen.
import { cuts } from './show-reels.mjs';

export const TEASER_SHOTS = {
  bokkenrijders: [0, 2, 5, 8, 9],
  'extraschicht-duisburg': [0, 2, 5, 8, 9],
  'fruehlingsshow-triple-z': [0, 1, 4, 8, 9],
  nfl: [0, 3, 5, 6, 7],
  'statia-oranjestad': [2, 3, 4, 7, 10],
  'eon-hamburg': [0, 2, 6, 7, 9],
  'ruhrorter-hafenfest': [1, 2, 4, 5, 7],
  'fruehlingsfest-essen': [0, 2, 4, 5, 7],
  'hochzeit-recklinghausen': [0, 2, 5, 8, 9],
  'heiratsantrag-hugenpoet': [0, 1, 2, 3, 4, 5],
  boellerciao: [0, 2, 4, 6, 8],
  'kein-bock-auf-nazis': [0, 1, 3, 6, 7],
};

export const TEASER_SLUGS = Object.keys(TEASER_SHOTS);

/**
 * Extrahiert den Show-Slug aus showcase.sequence.src (z. B. /media/projekte/nfl/showfolge.json → nfl).
 * @param {string | null | undefined} sequenceSrc
 * @returns {string | null}
 */
export function teaserSlugOf(sequenceSrc) {
  if (typeof sequenceSrc !== 'string') return null;
  const slug = sequenceSrc.split('/').at(-2);
  return slug && Object.hasOwn(cuts, slug) && Object.hasOwn(TEASER_SHOTS, slug) ? slug : null;
}

/**
 * Liefert URL und Schnittzahl für die Referenzen-Karte oder null, wenn keine Showfolge vorliegt.
 * @param {string | null | undefined} sequenceSrc
 * @returns {{ slug: string, src: string, shots: number } | null}
 */
export function referenceTeaserOf(sequenceSrc) {
  const slug = teaserSlugOf(sequenceSrc);
  if (!slug) return null;
  return {
    slug,
    src: `/media/projekte/${slug}/showfolge/teaser.fsb`,
    shots: TEASER_SHOTS[slug].length,
  };
}

/** Kurze, barrierefreie Beschriftungen für den Vorschau-Schalter auf den Referenzen-Karten (DE/EN/NL). */
const LABELS = {
  de: {
    idle: 'Vorschau',
    playing: 'Pause',
    playAria: (/** @type {string} */ title) => `Show-Vorschau abspielen: ${title}`,
    pauseAria: (/** @type {string} */ title) => `Show-Vorschau anhalten: ${title}`,
  },
  en: {
    idle: 'Preview',
    playing: 'Pause',
    playAria: (/** @type {string} */ title) => `Play show preview: ${title}`,
    pauseAria: (/** @type {string} */ title) => `Pause show preview: ${title}`,
  },
  nl: {
    idle: 'Voorbeeld',
    playing: 'Pauze',
    playAria: (/** @type {string} */ title) => `Showvoorbeeld afspelen: ${title}`,
    pauseAria: (/** @type {string} */ title) => `Showvoorbeeld pauzeren: ${title}`,
  },
};

/**
 * @param {string} locale
 * @param {string} title
 */
export function teaserLabels(locale, title) {
  const dict = LABELS[/** @type {keyof typeof LABELS} */ (locale)] ?? LABELS.de;
  return {
    idle: dict.idle,
    playing: dict.playing,
    playAria: dict.playAria(title),
    pauseAria: dict.pauseAria(title),
  };
}
