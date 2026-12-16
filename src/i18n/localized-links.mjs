import {localizedHref} from './routing.mjs';
/** Interne Links in gerendertem Markdown-HTML auf die öffentliche URL der Sprache setzen. Inhalte schreiben deutsche
 * Quellpfade (oder frühere Sprachpfade); Astros Markdown (Sätteri) und marked geben sie unverändert aus. */
export const localizeHtmlLinks=(html,locale)=>html.replace(/(<a\b[^>]*?\bhref=")(\/[^"]*)"/g,(_,head,href)=>`${head}${localizedHref(href.replace(/&amp;/g,'&'),locale).replace(/&/g,'&amp;')}"`);
