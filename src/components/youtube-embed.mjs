// Markup des YouTube-Zwei-Klick-Players (YouTubeEmbed.astro, Blogartikel über post-links.mjs). EINE Quelle für beide, damit
// Fallstudie und Blog gleich aussehen und gleich reagieren (Marc, 16.12.2026: Blogvideos „genau wie auf den Referenzseiten“).
// Verhalten: src/scripts/youtube-embed.ts, Gestaltung: src/styles/youtube-embed.css.

/** @param {string} value */
const escape = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * @param {{ id: string, title: string, playLabel: string, note: string,
 *   poster?: { src: string, width: number, height: number, attributes?: Record<string, string> } }} options
 */
export function youtubeEmbedHtml({ id, title, playLabel, note, poster }) {
  if (!/^[a-z0-9_-]{11}$/i.test(id)) throw new Error(`Ungültige YouTube-ID: ${id}`);
  const extra = Object.entries(poster?.attributes ?? {}).map(([name, value]) => ` ${name}="${escape(value)}"`).join('');
  const image = poster
    ? `<img src="${escape(poster.src)}"${extra} width="${poster.width}" height="${poster.height}" alt="" loading="lazy" decoding="async">`
    : '';
  return `<div class="yt" data-yt="${id}" data-yt-title="${escape(title)}">`
    + `<a class="yt-poster" href="https://www.youtube.com/watch?v=${id}" data-yt-play aria-label="${escape(`${playLabel}: ${title}`)}">`
    + image
    + '<span class="yt-btn" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg></span>'
    + `</a><p class="yt-note">${escape(note)}</p></div>`;
}
