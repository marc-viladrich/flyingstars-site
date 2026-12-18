import { Marked } from 'marked';
import { localizeHtmlLinks } from '../i18n/localized-links.mjs';
import type { Locale } from '../i18n/routing.mjs';

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Safe link targets: local paths (not protocol-relative //), anchors, queries, http(s), mailto, tel.
const SAFE_HREF = /^(?:\/(?!\/)|#|\?|https?:\/\/|mailto:|tel:)/i;

// Escape single intraword asterisks (German Gendersternchen like „Besucher*innen“, „jede*n“)
// so CommonMark never pairs two gender stars in the same paragraph into <em>…</em>.
const prepareMarkdown = (value: string) => value.replace(/(?<=\p{L})\*(?=\p{L})/gu, '\\*');

const createRenderer = (allowLinks: boolean) => ({
  html({ raw }: { raw: string }) {
    return escapeHtml(raw);
  },
  link(this: { parser: { parseInline: (tokens: any[]) => string } }, { href, title, tokens }: { href: string; title?: string | null; tokens: any[] }) {
    const label = this.parser.parseInline(tokens);
    if (!allowLinks || !href || !SAFE_HREF.test(href.trim())) return label;
    const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
    return `<a href="${escapeHtml(href.trim())}"${titleAttr}>${label}</a>`;
  },
  image({ href, text }: { href: string; text: string }) {
    // Disallow arbitrary inline <img> injections in prose fields; fall back to alt text.
    return escapeHtml(text || href || '');
  },
});

const richMarked = new Marked({ async: false, gfm: true, breaks: false, renderer: createRenderer(true) });
const inlineNoLinksMarked = new Marked({ async: false, gfm: true, breaks: false, renderer: createRenderer(false) });

/**
 * Renders inline Markdown (**bold**, *italic*, ~~strikethrough~~, [links](...), hard line breaks)
 * without wrapping in <p>. Escapes raw HTML tags, blocks unsafe link schemes, preserves German
 * Gendersternchen, and localizes internal `/...` links for the active locale.
 */
export function renderInlineMarkdown(
  value: string,
  locale: Locale = 'de',
  options: { allowLinks?: boolean } = {},
): string {
  if (!value) return '';
  const allowLinks = options.allowLinks ?? true;
  const parser = allowLinks ? richMarked : inlineNoLinksMarked;
  const html = parser.parseInline(prepareMarkdown(value)) as string;
  return allowLinks ? localizeHtmlLinks(html, locale) : html;
}

/**
 * Renders multi-paragraph / block Markdown (paragraphs, lists, blockquotes, inline formatting)
 * for block containers (`<div>`). Escapes raw HTML tags, blocks unsafe link schemes, preserves
 * German Gendersternchen, and localizes internal `/...` links for the active locale.
 */
export function renderRichMarkdown(value: string, locale: Locale = 'de'): string {
  if (!value) return '';
  const html = richMarked.parse(prepareMarkdown(value)) as string;
  return localizeHtmlLinks(html, locale);
}

/** True when the string contains Markdown block syntax (lists, blockquotes, headings, code fences, rules). */
export function hasBlockMarkdown(value: string): boolean {
  return /(?:^|\n)[ \t]*(?:[-*+]\s|\d+\.\s|>\s|#{1,6}\s|```|---+[ \t]*(?:\n|$))/m.test(value);
}
