// Motive der Partnerschaften auf /nachhaltigkeit/ (#referenzen), nach dem Titel des Eintrags (Moritz' Texte bleiben im
// YAML). photo = Showfoto aus dem Galerie-Manifest, formation = Kampagnenname als Drohnenformation (formations.json).
// Originalausschnitte verwenden dieselben Szenendateien wie die Fallstudien.
/** @typedef {{formation?: string, photo?: {slug: string, pos: string}, excerpt?: {src: string, scene: string}, caseRoute?: string}} PartnerVisual */
/** @type {Record<string, PartnerVisual | undefined>} */
const PARTNER_VISUALS = {
  'KEIN BOCK AUF NAZIS': {
    formation: 'KEIN BOCK AUF NAZIS',
    excerpt: { src: '/media/projekte/kein-bock-auf-nazis/showfolge.json', scene: 'k06' },
    caseRoute: '/referenzen/kein-bock-auf-nazis/',
  },
  '#BÖLLERCIAO': { photo: { slug: 'boellerciao-1', pos: '50% 40%' }, formation: '#BÖLLERCIAO', excerpt: { src: '/media/projekte/boellerciao/showfolge.json', scene: 'd04' } },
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
