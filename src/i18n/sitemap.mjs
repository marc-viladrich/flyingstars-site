import {LOCALES,localizedHref,sourcePath} from './routing.mjs';
/** Optionen für @astrojs/sitemap: hreflang-Alternativen aus der Slug-Tabelle (übersetzte Pfade), nur zu Seiten, die der
 * Build wirklich enthält. Der Filter sieht alle Seiten vor der Serialisierung; er sammelt sie und lässt alle durch. */
export function sitemapOptions(){
 const built=new Set();
 return {
  filter:page=>{built.add(new URL(page).pathname);return true;},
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
