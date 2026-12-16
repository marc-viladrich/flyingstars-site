import { sourcePath } from '../../i18n/routing.mjs';
/** @param {string} href */
export function youtubeId(href) {
  const url = URL.parse(href.replace(/&amp;/g, '&'));
  if (!url || !['https:', 'http:'].includes(url.protocol)) return;
  const [, first, second] = url.pathname.split('/');
  let id;
  if (url.hostname === 'youtu.be') id = first;
  else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
    id = first === 'watch' ? url.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(first) ? second : undefined;
  }
  return id && /^[a-z0-9_-]{11}$/i.test(id) ? id : undefined;
}

const linkOrHeading = /<h([2-6])\b([^>]*)>([\s\S]*?)<\/h\1>|<p>\s*<a\b([^>]*\bhref="([^"]+)"[^>]*)>((?:(?!<\/?a\b|<\/?p\b)[\s\S])+)<\/a>\s*<\/p>/g;
const contact = { test: (/** @type {string} */ href) => /^\/kontakt\/?(?:[?#]|$)/.test(sourcePath(href.replace(/&amp;/g, '&'))) };
const entities = /** @type {Record<string, string>} */ ({ amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", nbsp: ' ' });
/** Klartext eines HTML-Schnipsels (für Titel und Bedienname des Players, die beim Einsetzen neu maskiert werden). */
const text = (/** @type {string} */ html) => html.replace(/<[^>]+>/g, '')
  .replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (entity, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : entities[name.toLowerCase()] ?? entity)
  .replace(/\s+/g, ' ').trim();

/**
 * Eigenständige Links eines Artikels (allein im Absatz): YouTube-Filme werden zum Zwei-Klick-Player der Referenzseiten,
 * die Anfrage bleibt der Hauptknopf, alle anderen (z. B. „Preise ansehen“) sind Textlinks mit Pfeil wie überall auf der
 * Site (.link, Marc 16.12.2026: Knopfstil gibt es sonst nirgends). Links im Fließtext und Bildlinks bleiben unverändert.
 * @param {string} html
 * @param {{ poster: (id: string) => { src: string, width: number, height: number } | undefined,
 *   embed: (video: { id: string, title: string, poster: { src: string, width: number, height: number } }) => string }} video
 */
export function renderPostLinks(html, video) {
  /** @type {string | undefined} */
  let heading;
  return html.replace(linkOrHeading, (tag, _level, _headingAttributes, headingHtml, attributes, href, label) => {
    if (!href) {
      heading = text(headingHtml);
      return tag;
    }
    // Retain linked illustrations and pre-styled HTML links.
    if (/<img\b/i.test(label) || /\bclass=/.test(attributes)) return tag;
    const id = youtubeId(href);
    const poster = id ? video.poster(id) : undefined;
    if (id && poster) return video.embed({ id, title: heading || text(label), poster });
    if (contact.test(href)) return `<p><a${attributes} class="btn primary">${label}</a></p>`;
    return `<p><a${attributes} class="link">${label} <span aria-hidden="true">→</span></a></p>`;
  });
}

/** @param {string} html */
export function brandedShowSection(html) {
  const headings = [...html.matchAll(/<h2\b([^>]*)>([^<]*)<\/h2>/gi)];
  const branded = /^(?:Drohnenshows von Flying\s?Stars|Droneshows van Flying\s?Stars|Drone shows by Flying\s?Stars|FlyingStars (?:[–—] (?:Experts in Drone Light Shows|For Unforgettable Events)|für unvergessliche Events))$/i;
  const index = headings.findLastIndex(([, , title]) => branded.test(title.trim()));
  if (index === -1) return;
  const heading = headings[index];
  const id = /\sid="([^"]+)"/.exec(heading[1])?.[1];
  return {
    id,
    start: heading.index,
    content: heading.index + heading[0].length,
    end: headings[index + 1]?.index ?? html.length,
  };
}
