import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

/** Lesbare Sitemap im Browser: hängt nach @astrojs/sitemap eine CSS-Verarbeitungsanweisung an jede sitemap*.xml.
 * CSS statt XSL (wie früher Yoast), weil Chrome XSLT seit Version 158 (17.11.2026) nicht mehr ausführt; die
 * xml-stylesheet-Anweisung mit CSS bleibt in allen Browsern unterstützt. Suchmaschinen ignorieren sie. Muss in
 * `integrations` nach sitemap() stehen, damit die Dateien schon geschrieben sind. */
export const SITEMAP_STYLESHEET='<?xml-stylesheet type="text/css" href="/sitemap.css"?>';
export function styleSitemapXml(xml){
 if(xml.includes(SITEMAP_STYLESHEET))return xml;
 const declaration=/^<\?xml[^?]*\?>/.exec(xml);
 return declaration?declaration[0]+SITEMAP_STYLESHEET+xml.slice(declaration[0].length):SITEMAP_STYLESHEET+xml;
}
export function sitemapStyle(){
 return {name:'flyingstars-sitemap-style',hooks:{'astro:build:done':({dir})=>{
  const root=fileURLToPath(dir);
  for(const file of readdirSync(root).filter(name=>/^sitemap.*\.xml$/.test(name))){
   const full=path.join(root,file);writeFileSync(full,styleSitemapXml(readFileSync(full,'utf8')));
  }
 }}};
}
