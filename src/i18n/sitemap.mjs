import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse} from 'yaml';
import {LOCALES,entryPath,localizedHref,sourcePath} from './routing.mjs';
import {BOOKING_PATH} from '../content/mail-links.mjs';

/** Öffentliche Pfade der Seiten mit `noindex: true` (Danke-Seiten u. a.). Sie gehören nicht in die Sitemap: Die Sitemap
 * nennt nur Seiten, die Suchmaschinen aufnehmen sollen. Nur Seiten (`src/content/pages/**.yaml`) kennen `noindex`. */
export function noindexPaths(pagesDir=fileURLToPath(new URL('../content/pages/',import.meta.url))){
 return new Set(readdirSync(pagesDir,{recursive:true}).filter(file=>file.endsWith('.yaml'))
  .filter(file=>parse(readFileSync(path.join(pagesDir,file),'utf8'))?.noindex===true)
  .map(file=>entryPath(file.replace(/\.yaml$/,'').replaceAll('\\','/'))));
}

/** Optionen für @astrojs/sitemap: hreflang-Alternativen aus der Slug-Tabelle (übersetzte Pfade), nur zu Seiten, die der
 * Build wirklich enthält. Der Filter sieht alle Seiten vor der Serialisierung; er sammelt sie und lässt alle durch außer
 * `noindex`-Seiten, den Fehlerseiten der Sprachen (/en/404/, /nl/404/; die Integration filtert nur /404/ selbst) und der
 * Zwischenseite /termin/ vor der Buchung (src/content/mail-links.mjs). */
export function sitemapOptions(){
 const built=new Set(),hidden=noindexPaths();
 return {
  filter:page=>{const pathname=new URL(page).pathname;if(hidden.has(pathname)||/\/404\/$/.test(pathname)||sourcePath(pathname)===BOOKING_PATH)return false;built.add(pathname);return true;},
  serialize:item=>{
   const url=new URL(item.url),key=sourcePath(url.pathname);
   const versions=LOCALES.map(lang=>({lang,path:localizedHref(key,lang)})).filter(({path})=>built.has(path));
   if(versions.length<2||!versions.some(({path})=>path===url.pathname)){const {links:_,...rest}=item;return rest;}
   const links=versions.map(({lang,path})=>({lang,url:new URL(path,url).href}));
   const fallback=versions.find(({lang})=>lang==='de');
   if(fallback)links.push({lang:'x-default',url:new URL(fallback.path,url).href});
   return {...item,links};
  },
 };
}
