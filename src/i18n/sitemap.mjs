import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse} from 'yaml';
import {LOCALES,entryPath,localizedHref,sourcePath} from './routing.mjs';
import {BOOKING_PATH} from '../content/mail-links.mjs';
import {sourceParsers} from './content-sources.mjs';
import {contentRoute} from './public-routes.mjs';

// Veröffentlichte Beiträge können je nach Sprache unterschiedliche Änderungsstände haben.
function articleDates() {
  const directory = fileURLToPath(new URL('../content/posts/', import.meta.url));
  const dates = new Map();
  for (const file of readdirSync(directory, { recursive: true })) {
    if (!file.endsWith('.md')) continue;
    const post = sourceParsers.markdown(readFileSync(path.join(directory, file), 'utf8'));
    if (post.draft) continue;
    const id = file.slice(0, -3).replaceAll('\\', '/');
    dates.set(contentRoute('posts', id), new Date(post.updated ?? post.date).toISOString());
  }
  return dates;
}

/** Öffentliche Pfade der Seiten mit `noindex: true` (Danke-Seiten u. a.). Sie gehören nicht in die Sitemap: Die Sitemap
 * nennt nur Seiten, die Suchmaschinen aufnehmen sollen. Nur Seiten (`src/content/pages/**.yaml`) kennen `noindex`. */
function pageMetadata(pagesDir = fileURLToPath(new URL('../content/pages/', import.meta.url))) {
  const hidden = new Set();
  const dates = new Map();
  for (const file of readdirSync(pagesDir, { recursive: true })) {
    if (!file.endsWith('.yaml')) continue;
    const page = parse(readFileSync(path.join(pagesDir, file), 'utf8'));
    const route = entryPath(file.slice(0, -5).replaceAll('\\', '/'));
    if (page?.noindex) hidden.add(route);
    if (page?.updated) dates.set(route, new Date(page.updated).toISOString());
  }
  return { hidden, dates };
}

export const noindexPaths = (pagesDir) => pageMetadata(pagesDir).hidden;

/** Optionen für @astrojs/sitemap: hreflang-Alternativen aus der Slug-Tabelle (übersetzte Pfade), nur zu Seiten, die der
 * Build wirklich enthält. Der Filter sieht alle Seiten vor der Serialisierung; er sammelt sie und lässt alle durch außer
 * `noindex`-Seiten, den Fehlerseiten der Sprachen (/en/404/, /nl/404/; die Integration filtert nur /404/ selbst) und der
 * Zwischenseite /termin/ vor der Buchung (src/content/mail-links.mjs). */
export function sitemapOptions(){
 const built = new Set();
 const { hidden, dates } = pageMetadata();
 const posts = articleDates();
 return {
  filter:page=>{const pathname=new URL(page).pathname;if(hidden.has(pathname)||/\/404\/$/.test(pathname)||sourcePath(pathname)===BOOKING_PATH)return false;built.add(pathname);return true;},
  serialize:item=>{
   const url=new URL(item.url),key=sourcePath(url.pathname);
   const lastmod = dates.get(url.pathname) ?? posts.get(url.pathname);
   if (lastmod) item = { ...item, lastmod };
   const versions=LOCALES.map(lang=>({lang,path:localizedHref(key,lang)})).filter(({path})=>built.has(path));
   if(versions.length<2||!versions.some(({path})=>path===url.pathname)){const {links:_,...rest}=item;return rest;}
   const links=versions.map(({lang,path})=>({lang,url:new URL(path,url).href}));
   const fallback=versions.find(({lang})=>lang==='de');
   if(fallback)links.push({lang:'x-default',url:new URL(fallback.path,url).href});
   return {...item,links};
  },
 };
}
