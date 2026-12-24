import {readFile} from 'node:fs/promises';
import {readFileSync,existsSync,statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {publicRouteEntries,previousPublicPath,LEGACY_SECTION_ALIASES,CONSOLIDATED_POST_ALIASES} from '../../src/i18n/public-routes.mjs';
import {LOCALES,localeFromPath,localizedHref,sourcePath} from '../../src/i18n/routing.mjs';
import {SECTION_SLUGS} from '../../src/i18n/url-slugs.mjs';
import {readEditorialRecords} from '../seo-fallback-report.mjs';

/** Alle 301 der Auslieferung, jeweils in EINEM Sprung auf die öffentliche URL der neuen Struktur (docs/url-struktur.md):
 * - alte WordPress-URLs aus docs/legacy-url-inventory.json (redirect/retained) und docs/legacy-url-additions.json,
 * - jede bisherige URL der neuen Seite (deutsche Quellpfade mit Sprachpräfix, datierte Blogpfade, /referenzen/<route>/),
 * - Abschnittsaliase (/projekte/, /warum-wir/, /drohnenshow/ …) und zusammengelegte Artikel,
 * - alte WordPress-Uploads mit byte-gleicher neuer Datei (docs/wordpress-media-migration.json, sha256) → diese Datei.
 * Ziele dürfen als Quellschlüssel oder als alte Pfade notiert sein; localizedHref setzt die neue URL der Zielsprache ein.
 * Jedes Ziel muss eine Route des Builds oder eine Datei unter public/ sein, keine Quelle darf eine Route sein.
 * WordPress-ID-Links (/?p=…) sind Query-Regeln auf / und stehen getrennt: wordpressIdRedirects(). */
export async function deliveryRedirects(root) {
  const inventory=JSON.parse(await readFile(path.join(root,'docs/legacy-url-inventory.json'),'utf8'));
  const additions=JSON.parse(await readFile(path.join(root,'docs/legacy-url-additions.json'),'utf8'));
  const records=await readEditorialRecords(root);
  const entries=prefix=>records.filter(r=>r.id.startsWith(prefix+'/')).map(r=>({id:r.id.slice(prefix.length+1),data:r.data}));
  const routes=publicRouteEntries({pages:entries('page'),projects:entries('project'),posts:entries('post')});
  const candidates=[];
  const add=(from,to,origin)=>candidates.push({from,to:localizedHref(to,localeFromPath(to)),origin});
  for(const entry of inventory.entries)if(['redirect','retained'].includes(entry.status))add(entry.path,entry.target,'wordpress');
  for(const entry of additions.entries)add(entry.path,entry.target,'wordpress');
  for(const route of routes){
    if(route.kind==='404')continue;
    const locale=localeFromPath(route.path),previous=previousPublicPath(sourcePath(route.path),locale);
    if(previous!==route.path)add(previous,route.path,'bisherige-url');
  }
  for(const locale of LOCALES)for(const [from,to] of Object.entries(LEGACY_SECTION_ALIASES)){
    const target=localizedHref(to,locale);
    add(previousPublicPath(from,locale),target,'abschnitt');
    // Auch die übersetzte Form des Abschnitts (/en/drone-show/, /nl/droneshow/) hat keine eigene Seite.
    const section=Object.values(SECTION_SLUGS).find(slugs=>`/${slugs.de}/`===from);
    if(section&&section[locale]!==section.de)add(`${locale==='de'?'':'/'+locale}/${section[locale]}/`,target,'abschnitt');
  }
  for(const [from,to] of Object.entries(CONSOLIDATED_POST_ALIASES))add(from,localizedHref(to,localeFromPath(from)),'zusammengelegt');
  for(const {source,delivered} of JSON.parse(await readFile(path.join(root,'docs/wordpress-media-migration.json'),'utf8')))candidates.push({from:new URL(source).pathname,to:delivered,origin:'datei'});
  const resolved=resolveRedirects(candidates.filter(({from,to})=>normalizeSource(from)!==to));
  assertRedirectRoutes(resolved,routes);
  assertRedirectTargets(resolved,routes,root);
  assertRedirectTargets(wordpressIdRedirects(root).map(({query,to})=>({from:'/?'+query,to})),routes,root);
  return resolved;
}

/** Alte WordPress-ID-Links (docs/legacy-wp-ids.json): Query `p=<ID>` bzw. `page_id=<ID>` auf / → öffentliche URL des
 * Ziels. Nur belegte IDs; synchron, weil htaccessText die Regeln selbst einsetzt (wie headerCacheRules). */
export function wordpressIdRedirects(root=fileURLToPath(new URL('../../',import.meta.url))){
  const {entries}=JSON.parse(readFileSync(path.join(root,'docs/legacy-wp-ids.json'),'utf8')),seen=new Set();
  return entries.map(({query,target})=>{
    if(!/^(?:p|page_id)=\d+$/.test(query))throw Error('Ungültige WordPress-ID: '+query);
    if(seen.has(query))throw Error('Doppelte WordPress-ID: '+query);seen.add(query);
    return {query,to:localizedHref(target,localeFromPath(target))};
  });
}

export function assertRedirectRoutes(redirects,routes){const content=new Set(routes.map(r=>r.path));for(const {from}of redirects)if(content.has(from))throw Error('Redirect überschreibt öffentliche Inhaltsroute: '+from);}
/** Jedes Ziel ist eine Route des Builds (Pfad ohne Query/Fragment) oder, mit root, eine ausgelieferte Datei: unter
 * public/ oder ein mitgeliefertes WordPress-Bild (/media/wordpress/<sha256>.<ext> aus src/assets/wordpress). */
export function assertRedirectTargets(redirects,routes,root){const content=new Set(routes.map(r=>r.path));for(const {from,to}of redirects){const target=to.replace(/[?#].*$/,'');if(content.has(target)||root&&deliveredFile(root,target))continue;throw Error(`Redirect-Ziel ist keine Route: ${from} → ${to}`);}}
// Dateien, die erst der Build erzeugt (nicht unter public/): die Sitemap von @astrojs/sitemap.
const GENERATED_FILES=new Set(["/sitemap-index.xml"]);
const deliveredFile=(root,target)=>{if(GENERATED_FILES.has(target))return true;if(!isFilePath(target))return false;const bundled=/^\/media\/wordpress\/([a-f0-9]{64}\.(?:jpg|png|webp))$/.exec(target);const file=bundled?path.join(root,'src/assets/wordpress',bundled[1]):path.join(root,'public',target);return existsSync(file)&&statSync(file).isFile();};

const isFilePath=value=>/\.[a-z0-9]+$/i.test(value);
const normalizeSource=value=>{if(/[?#]/.test(value)||!value.startsWith('/')||value.startsWith('//'))throw Error('Ungültige Redirect-Quelle: '+value);return value.endsWith('/')||isFilePath(value)?value:value+'/';};
export function resolveRedirects(redirects){
 const targetKey=value=>/[?#]/.test(value)?null:normalizeSource(value);
 const unique=new Map();for(const {from,to,origin}of redirects){const key=normalizeSource(from);if(unique.has(key)&&unique.get(key).to!==to)throw Error(`Widersprüchlicher Redirect: ${key} → ${unique.get(key).to} / ${to}`);if(!unique.has(key))unique.set(key,{to,origin});}
 return [...unique].map(([from,{to:initial,origin}])=>{let to=initial;const seen=new Set([from]);while(unique.has(targetKey(to))){const key=targetKey(to);if(seen.has(key))throw Error('Redirect cycle: '+from);seen.add(key);to=unique.get(key).to;}return origin?{from,to,origin}:{from,to};}).sort((a,b)=>a.from.localeCompare(b.from,'en'));
}

const escapeRegex=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replaceAll(' ','\\x20');

/** Cache rules of public/_headers (Cloudflare) for paths, grouped by Cache-Control value; `*` matches within the path. */
export function headerCacheRules(text=readFileSync(new URL('../../public/_headers',import.meta.url),'utf8')) {
  const groups=new Map();let current=null;
  for(const line of text.split('\n')) {
    if(!line.trim()||line.startsWith('#')){if(!line.trim())current=null;continue;}
    if(!/^\s/.test(line)){current=line.trim().startsWith('/')?line.trim():null;continue;}
    const match=/^\s+Cache-Control:\s*(.+)$/i.exec(line);
    if(current&&match){const value=match[1].trim();groups.set(value,[...(groups.get(value)||[]),current]);}
  }
  return [...groups].map(([value,paths])=>({value,pattern:paths.map(p=>escapeRegex(p).replaceAll('\\*','[^ ?]*')).join('|')}));
}

/** RewriteRule for one legacy mapping. Targets with a fragment keep it unencoded ([NE]); an incoming query goes
 * before the fragment (Apache would append it after `#`, where the browser treats it as part of the fragment). */
export function redirectRule({from,to}) {
  // Seiten mit und ohne Schrägstrich, Dateien (/wp-content/…/bild.jpg, /_files/…pdf) nur exakt.
  const source=from.endsWith('/')?`^${escapeRegex(from.slice(1,-1))}/?$`:`^${escapeRegex(from.slice(1))}$`, hash=to.indexOf('#');
  if(hash<0)return `RewriteRule ${source} ${to} [R=301,L]`;
  const pathPart=to.slice(0,hash), fragment=to.slice(hash);
  if(/[\s?]/.test(to))throw Error('Ungültiges Redirect-Ziel: '+to);
  return `RewriteCond %{QUERY_STRING} ^$
RewriteRule ${source} ${to} [R=301,L,NE]
RewriteRule ${source} ${pathPart}?%{QUERY_STRING}${fragment} [R=301,L,NE]`;
}

/** Cloudflare-Pages-Fassung derselben Weiterleitungen (Preview ohne Apache): je Seitenquelle mit und ohne Schrägstrich,
 * Dateien exakt. Quellen mit Leerzeichen oder Nicht-ASCII-Zeichen stehen prozentkodiert; die Query bleibt
 * (Cloudflare-Standard). Ohne Quellen, die sich vom Ziel nur in der Schreibweise unterscheiden (/AGB/ → /agb/), falls
 * Cloudflare Groß-/Kleinschreibung nicht unterscheidet (sonst Schleife). WordPress-ID-Links (Query) kann _redirects nicht. */
export function pagesRedirectsText(redirects){
 const encode=value=>encodeURI(value);
 return redirects.filter(({from,to})=>from.toLowerCase()!==to.toLowerCase()).flatMap(({from,to})=>from.endsWith('/')?[`${encode(from.slice(0,-1))} ${to} 301`,`${encode(from)} ${to} 301`]:[`${encode(from)} ${to} 301`]).join('\n')+'\n';
}

/** RewriteRule für einen WordPress-ID-Link auf /: genau dieser Parameter am Anfang der Query, optional gefolgt von
 * weiteren (gclid, utm_*), die erhalten bleiben; der ID-Parameter entfällt. `/?p=1378` → `/referenzen/…/`,
 * `/?p=1378&utm_source=x` → `/referenzen/…/?utm_source=x`. Endet die Ersetzung auf `?`, verwirft Apache die Query. */
export function wordpressIdRule({query,to}) {
  if(/[\s?#]/.test(to))throw Error('Ungültiges Ziel für WordPress-ID: '+to);
  return `RewriteCond %{QUERY_STRING} ^${escapeRegex(query)}(?:&(.*))?$
RewriteRule ^(?:index\\.html)?$ ${to}?%1 [R=301,L,NE]`;
}

// Ordner, in denen nur Dateien des Builds liegen. Anfragen dorthin überspringen die Weiterleitungen (über 500 Regeln je Datei).
const ASSET_DIRS='_astro|assets|fonts|brand';
export function assertAssetDirs(redirects){for(const {from}of redirects)if(new RegExp(`^/(?:${ASSET_DIRS})(?:/|$)`).test(from))throw Error('Redirect liegt in einem Dateiordner und würde übersprungen: '+from);}
// Vorab komprimierte Fassungen (deploy/hetzner/kit/precompress.mjs).
const PACKED='html|css|js|svg|json|xml|txt';
const acceptsBrotli=String.raw`RewriteCond %{HTTP:Accept-Encoding} \bbr\b
RewriteCond %{HTTP:Accept-Encoding} !\bbr\s*;\s*q=0(?:\.0+)?(?:\s*,|$)`;

/** Release .htaccess. Host-neutral: on Hetzner the front controller (public_html/.htaccess) or the preview router
 * rewrites into the release folder, so %{REQUEST_URI} is internal; public paths are read from %{THE_REQUEST}. */
export function htaccessText(redirects,ids=wordpressIdRedirects()) {
  assertAssetDirs(redirects);
  const rules=redirects.map(redirectRule).join('\n'), idRules=ids.map(wordpressIdRule).join('\n');
  const media=headerCacheRules().map(({value,pattern})=>`Header always set Cache-Control "${value}" "expr=%{REQUEST_STATUS} < 400 && %{THE_REQUEST} =~ m#^\\S+ (?:${pattern})[? ]#"`).join('\n');
  return `# Generated by node scripts/generate-public-delivery.mjs. Public static webroot only.
# Never install this file on the separate Node editor subdomain.
# Host redirects (HTTPS, www) live in the Hetzner front controller (deploy/hetzner/), not here: the same release
# serves flyingstars.art and the previews at preview.flyingstars.art.
Options -Indexes -MultiViews
DirectoryIndex index.html
ErrorDocument 404 /404.html

<IfModule mod_mime.c>
AddType font/woff2 .woff2
AddType video/mp4 .mp4
AddType application/manifest+json .webmanifest
AddCharset UTF-8 .txt
</IfModule>

<IfModule mod_rewrite.c>
RewriteEngine On
# Hetzner releases (/_site/…, /_previews/…) are reachable only through the front controller or the preview router.
RewriteCond %{ENV:REDIRECT_STATUS} ^$
RewriteCond %{THE_REQUEST} ^\\S+\\ /+_(?:site|previews)(?:[/?\\ ]|$)
RewriteRule ^ - [R=404,L]
# Precompressed variants have no public address of their own; the internal request for one needs no further rules.
RewriteCond %{THE_REQUEST} ^\\S+\\ [^?\\ ]+\\.(?:${PACKED})\\.br[?\\ ]
RewriteRule ^ - [R=404,L]
RewriteRule \\.br$ - [L]
# Build files: precompressed variant if present, then skip all redirects below.
<IfModule mod_mime.c>
${acceptsBrotli}
RewriteCond %{REQUEST_FILENAME}\\.br -f
RewriteRule ^((?:${ASSET_DIRS})/.+\\.(?:${PACKED}))$ /$1.br [L]
</IfModule>
RewriteRule ^(?:${ASSET_DIRS})/ - [L]

# Exact legacy mappings and removed project aliases, with optional trailing slash (files exact).
${rules}

# Old WordPress ID links on / (docs/legacy-wp-ids.json): known IDs only. The ID
# parameter is dropped, further parameters (gclid, utm_*) stay. Unknown IDs and other queries on / are untouched.
${idRules}

# Contact form: PHP endpoint on Apache (functions/api/contact.ts on Cloudflare), same public URL, no redirect.
RewriteRule ^api/contact$ api/contact.php [L]
</IfModule>

<IfModule mod_headers.c>
# As on Cloudflare Pages: browsers must not guess a MIME type (scripts, styles, .fsb data).
Header always set X-Content-Type-Options "nosniff"
# mod_brotli/mod_deflate append -br/-gzip to the ETag of a compressed response and then never match it in
# If-None-Match: HTML (no-cache) and expired SVG/JSON/JS came back as full 200 on every revalidation, never 304.
# *AlterETag is server config only; offering the base ETag as well restores 304 (Cloudflare answers 304 here).
RequestHeader edit "If-None-Match" '^"((.*)-(?:br|gzip))"$' '"$1", "$2"'
# Unversioned files can change at the same URL.
Header onsuccess unset Cache-Control
Header always set Cache-Control "public, max-age=3600"
# Keep all Cache-Control decisions in the same context, in override order.
Header always set Cache-Control "no-cache, max-age=0, must-revalidate" "expr=%{CONTENT_TYPE} =~ m#^text/html(?:;|$)#"
# Only hashed Astro build files qualify for immutable, never arbitrary public assets.
Header always set Cache-Control "public, max-age=31536000, immutable" "expr=%{REQUEST_STATUS} < 400 && %{THE_REQUEST} =~ m#^\\S+ /_astro/[^/ ?]+[._][A-Za-z0-9_-]{8,}\\.[a-zA-Z0-9]+[? ]#"
# Images named by the SHA-256 of their content never change at the same URL. Renditions (/assets/r/) carry the hash of
# their source: a new encoder setting keeps the URL, so they expire.
Header always set Cache-Control "public, max-age=31536000, immutable" "expr=%{REQUEST_STATUS} < 400 && %{THE_REQUEST} =~ m#^\\S+ /(?:assets|media/wordpress)/[0-9a-f]{64}\\.(?:webp|avif|jpe?g|png)[? ]#"
Header always set Cache-Control "public, max-age=2592000" "expr=%{REQUEST_STATUS} < 400 && %{THE_REQUEST} =~ m#^\\S+ /assets/r/[^/ ?]+\\.(?:webp|avif)[? ]#"
# Versioned media and fonts (public/_headers on Cloudflare).
${media}
# Error responses and accidental editor/API paths must not enter a public cache.
Header always set Cache-Control "no-store" "expr=%{REQUEST_STATUS} >= 400 || %{THE_REQUEST} =~ m#^\\S+ /(editor|api)[/? ]#"
<FilesMatch "(?i)\\.(html?|css|js|mjs|json|xml|svg|txt)$">
Header merge Vary Accept-Encoding
</FilesMatch>
</IfModule>

# Text and packed show clips. Missing optional compression extensions must not break delivery.
<IfModule mod_filter.c>
<IfModule mod_brotli.c>
AddOutputFilterByType BROTLI_COMPRESS text/html text/plain text/css text/javascript application/javascript application/json application/xml text/xml image/svg+xml
</IfModule>
<IfModule mod_deflate.c>
AddOutputFilterByType DEFLATE text/html text/plain text/css text/javascript application/javascript application/json application/xml text/xml image/svg+xml
</IfModule>
</IfModule>

<IfModule mod_rewrite.c>
<IfModule mod_headers.c>
RewriteEngine On
${acceptsBrotli}
RewriteCond %{REQUEST_FILENAME}\\.br -f
RewriteRule ^(.+\\.fsb)$ /$1.br [L,E=no-gzip:1,E=no-brotli:1]
<IfModule mod_mime.c>
# Pages and data outside the build folders, after all redirects. Error documents keep their status: never rewritten.
RewriteCond %{ENV:REDIRECT_STATUS} !^[45]
${acceptsBrotli}
RewriteCond %{REQUEST_FILENAME}\\.br -f
RewriteRule ^(.+\\.(?:${PACKED}))$ /$1.br [L]
RewriteCond %{ENV:REDIRECT_STATUS} !^[45]
${acceptsBrotli}
RewriteCond %{REQUEST_FILENAME}/index.html.br -f
RewriteRule ^((?:.+/)?)$ /$1index.html.br [L]
</IfModule>
</IfModule>
</IfModule>

# The media type comes from the inner extension (page.html.br is text/html), the encoding from .br; mod_deflate
# and mod_brotli leave encoded responses alone.
<IfModule mod_mime.c>
<FilesMatch "(?i)\\.(?:${PACKED})\\.br$">
AddEncoding br .br
<IfModule mod_headers.c>
Header merge Vary Accept-Encoding
</IfModule>
</FilesMatch>
</IfModule>

<FilesMatch "(?i)\\.fsb\\.br$">
ForceType application/octet-stream
<IfModule mod_headers.c>
Header set Content-Encoding br
Header merge Vary Accept-Encoding
</IfModule>
</FilesMatch>

<FilesMatch "(?i)\\.fsb$">
ForceType application/octet-stream
<IfModule mod_headers.c>
Header merge Vary Accept-Encoding
</IfModule>
<IfModule mod_filter.c>
<IfModule mod_brotli.c>
AddOutputFilterByType BROTLI_COMPRESS application/octet-stream
</IfModule>
<IfModule mod_deflate.c>
AddOutputFilterByType DEFLATE application/octet-stream
</IfModule>
</IfModule>
</FilesMatch>
`;
}
