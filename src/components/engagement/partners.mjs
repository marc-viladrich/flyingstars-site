// Motive der Partnerschaften auf /nachhaltigkeit/ (#referenzen), nach dem Titel des Eintrags (Moritz' Texte bleiben im
// YAML). photo = Showfoto aus dem Galerie-Manifest, formation = Kampagnenname als Drohnenformation (formations.json),
// reel = Showfolge der Fallstudie: der Himmel (EngagementSky) spielt dieselbe Abfolge wie der Kopf der Fallstudie
// (show-sequence.js, Marc 15.12.2026: „die gleiche Highlight-Reel-Abfolge wie auf ihren Fallstudien-Seiten“).
// caseRoute = Fallstudie, zu der der ganze Eintrag führt.
/** @typedef {{formation?: string, photo?: {slug: string, pos: string}, reel?: string, caseRoute?: string}} PartnerVisual */
/** @type {Record<string, PartnerVisual | undefined>} */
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
  return PARTNER_VISUALS[title.toUpperCase()] ?? {};
}

/** „seit 2025“ → { prefix: 'seit', year: '2025' }; andere Werte bleiben ungeteilt. */
export function splitSince(value) {
  if (typeof value !== 'string') return null;
  const m = /^(.*?)\s*(\d{4})$/.exec(value.trim());
  return m ? { prefix: m[1], year: m[2] } : null;
}
