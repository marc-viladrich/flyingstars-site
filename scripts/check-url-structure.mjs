// Prüft einen Produktionsbuild gegen die URL-Struktur (docs/url-struktur.md):
// 1. jede URL der Sitemap ist eine Seite des Builds (wird mit 200 ausgeliefert) und keine Weiterleitungsquelle,
// 2. kein interner Link (href, auch absolut auf SITE) zeigt auf eine alte/umgeleitete URL oder eine fehlende Seite,
// 3. hreflang ist wechselseitig vollständig (jede Alternative nennt dieselbe Gruppe) und x-default zeigt auf DE,
// 4. jeder Sprachwechsler-Link zeigt auf eine vorhandene Seite.
//   node scripts/check-url-structure.mjs [dist] [origin]
import {readFileSync,readdirSync,existsSync,statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {deliveryRedirects} from './lib/public-delivery.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const dist=path.resolve(process.argv[2]??path.join(root,'dist'));
const origin=process.argv[3]??'https://flyingstars.art';
const redirects=new Map((await deliveryRedirects(root)).map(r=>[r.from,r.to]));
const htmlFiles=readdirSync(dist,{recursive:true}).filter(f=>f.endsWith('.html'));
const pageOf=p=>{const clean=decodeURI(p);if(clean.endsWith('.html'))return existsSync(path.join(dist,clean));const dir=path.join(dist,clean);return existsSync(path.join(dir,'index.html'));};
const fileExists=p=>{const f=path.join(dist,decodeURI(p));return existsSync(f)&&statSync(f).isFile();};
const pathOfFile=f=>f==='404.html'?'/404.html':'/'+f.replace(/index\.html$/,'');
const problems=[];const fail=(kind,where,detail)=>problems.push(`${kind}: ${where}: ${detail}`);

// 1. Sitemap
const sitemapFiles=readdirSync(dist).filter(f=>/^sitemap-\d+\.xml$/.test(f));
const sitemap=sitemapFiles.flatMap(f=>[...readFileSync(path.join(dist,f),'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]));
const sitemapAlternates=sitemapFiles.flatMap(f=>[...readFileSync(path.join(dist,f),'utf8').matchAll(/<xhtml:link[^>]*href="([^"]+)"/g)].map(m=>m[1]));
for(const url of [...sitemap,...sitemapAlternates]){const u=new URL(url);if(u.origin!==origin)fail('sitemap',url,'fremder Origin');if(!pageOf(u.pathname))fail('sitemap',url,'keine Seite im Build');if(redirects.has(u.pathname))fail('sitemap',url,'Weiterleitungsquelle');}

// 2.–4. HTML
let links=0,alternates=0,switchers=0;
const groups=new Map();
for(const file of htmlFiles){
  const html=readFileSync(path.join(dist,file),'utf8'),self=pathOfFile(file);
  const noindex=/<meta[^>]*name="robots"[^>]*content="[^"]*noindex/.test(html);
  for(const [,raw] of html.replace(/<link[^>]*rel="canonical"[^>]*>/g,noindex?"":"$&").matchAll(/\shref="([^"]+)"/g)){
    let href=raw.replace(/&amp;/g,'&');
    if(href.startsWith(origin+'/'))href=href.slice(origin.length);
    if(!href.startsWith('/')||href.startsWith('//'))continue;
    const p=href.replace(/[?#].*$/,'');
    if(/^\/(?:_astro|media|fonts|brand|api|assets)\//.test(p)||/\.[a-z0-9]+$/i.test(p)){if(/\.(?:svg|png|jpe?g|webp|avif|pdf|xml|ico|webmanifest|js|css|woff2|mp4|txt)$/i.test(p)&&!p.startsWith('/api/')&&!fileExists(p))fail('datei',file,href);continue;}
    links++;
    if(redirects.has(p.endsWith('/')?p:p+'/'))fail('link-auf-weiterleitung',file,`${href} → ${redirects.get(p.endsWith('/')?p:p+'/')}`);
    else if(!pageOf(p))fail('link-ohne-seite',file,href);
  }
  for(const [raw] of html.matchAll(/<a\b[^>]*data-language-link[^>]*>/g)){
    const href=/href="([^"]+)"/.exec(raw)?.[1]?.replace(/&amp;/g,'&');switchers++;
    if(!href||!pageOf(href.replace(/[?#].*$/,'')))fail('sprachwechsler',file,String(href));
  }
  if(noindex)continue;
  const canonical=/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/.exec(html)?.[1];
  if(canonical&&new URL(canonical).pathname!==self&&!file.endsWith('404.html'))fail('canonical',file,canonical);
  const alt=[...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(([,lang,href])=>[lang,new URL(href).pathname]);
  if(!alt.length)continue;
  alternates+=alt.length;
  groups.set(self,alt);
  for(const [lang,p] of alt)if(!pageOf(p))fail('hreflang-ziel',file,`${lang} ${p}`);
  if(!alt.some(([lang,p])=>lang!=='x-default'&&p===self))fail('hreflang-selbst',file,'Seite nennt sich nicht selbst');
}
const key=alt=>alt.map(([l,p])=>`${l}=${p}`).sort().join(' ');
for(const [self,alt] of groups)for(const [lang,p] of alt){
  if(lang==='x-default'){const de=alt.find(([l])=>l==='de')?.[1];if(de&&de!==p)fail('x-default',self,`${p} statt ${de}`);continue;}
  const other=groups.get(p);
  if(!other)fail('hreflang-wechselseitig',self,`${lang} ${p} hat keine Alternativen`);
  else if(key(other)!==key(alt))fail('hreflang-wechselseitig',self,`${p}: ${key(other)} ≠ ${key(alt)}`);
}
const summary={htmlFiles:htmlFiles.length,sitemapUrls:sitemap.length,sitemapAlternates:sitemapAlternates.length,internalLinks:links,hreflangLinks:alternates,hreflangPages:groups.size,languageSwitcherLinks:switchers,redirectSources:redirects.size,problems:problems.length};
console.log(JSON.stringify(summary,null,1));
const grouped=new Map();for(const p of problems){const [kind,,...rest]=p.split(": ");const key=`${kind}: ${rest.join(": ")}`;grouped.set(key,(grouped.get(key)??0)+1);}
for(const [key,count] of grouped)console.log(`${count}× ${key}`);
if(problems.length)process.exitCode=1;
