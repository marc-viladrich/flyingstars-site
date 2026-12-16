// Markup des YouTube-Zwei-Klick-Players (YouTubeEmbed.astro, Blogartikel über post-links.mjs). EINE Quelle für beide, damit
// Fallstudie und Blog gleich aussehen und gleich reagieren (Marc, 16.12.2026: Blogvideos „genau wie auf den Referenzseiten“).
// Verhalten: src/scripts/youtube-embed.ts, Gestaltung: src/styles/youtube-embed.css.

/**
 * Filme, die YouTube nur auf YouTube selbst abspielt: der eingebettete Player meldet „Dieses Video ist nicht verfügbar“
 * (im Browser geprüft am 16.12.2026; die oEmbed-Schnittstelle antwortet trotzdem mit 200, taugt also nicht als Prüfung).
 * Für sie öffnet derselbe Vorschau-Knopf YouTube in einem neuen Tab, damit der Artikel offen bleibt (Marc, 16.12.2026: „besser, als dass YouTube den aktuellen Tab übernimmt“).
 */
export const NO_EMBED = new Set(['-UwEbkCbgi8', 'gS22Hjtd4RA', 'd8DzW5xIMkc']);

/** @param {string} value */
const escape = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * @param {{ id: string, title: string, playLabel: string, note: string, openLabel: string, openNote: string,
 *   poster?: { src: string, width: number, height: number, attributes?: Record<string, string> } }} options
 */
export function youtubeEmbedHtml({ id, title, playLabel, note, openLabel, openNote, poster }) {
  if (!/^[a-z0-9_-]{11}$/i.test(id)) throw new Error(`Ungültige YouTube-ID: ${id}`);
  const extra = Object.entries(poster?.attributes ?? {}).map(([name, value]) => ` ${name}="${escape(value)}"`).join('');
  const image = poster
    ? `<img src="${escape(poster.src)}"${extra} width="${poster.width}" height="${poster.height}" alt="" loading="lazy" decoding="async">`
    : '';
  const href = `https://www.youtube.com/watch?v=${id}`;
  const external = NO_EMBED.has(id);
  const link = external
    ? `<a class="yt-poster" href="${href}" target="_blank" rel="noopener" aria-label="${escape(`${openLabel}: ${title}`)}">`
    : `<a class="yt-poster" href="${href}" data-yt-play aria-label="${escape(`${playLabel}: ${title}`)}">`;
  return (external ? '<div class="yt is-external">' : `<div class="yt" data-yt="${id}" data-yt-title="${escape(title)}">`)
    + link
    + image
    + '<span class="yt-btn" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg></span>'
    + `</a><p class="yt-note">${escape(external ? openNote : note)}</p></div>`;
}
