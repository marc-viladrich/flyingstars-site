// Verhalten der Hetzner-Kette (Front-Controller → Release-.htaccess) mit einem echten lokalen Apache 2.4:
// echte Location-Kopfzeilen der Legacy-Weiterleitungen mit Fragment, Sprachweiche auf / gegen functions/index.ts
// (Fälle, die Apache an api/language.php gibt, entscheidet hier die PHP-CLI mit derselben Funktion), und die Sperre
// von /apps/… auf der Hauptdomain, während eine App-Subdomain unverändert antwortet. Ohne lokalen Apache übersprungen.
import test from 'node:test';
import assert from 'node:assert/strict';
import {access,mkdtemp,mkdir,readFile,writeFile,copyFile,symlink,rm,utimes} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import net from 'node:net';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {onRequestGet} from '../functions/index.ts';

const root=fileURLToPath(new URL('../',import.meta.url));
const httpd=process.env.HTTPD_BIN||'/usr/sbin/httpd', modules=process.env.APACHE_MODULE_DIR||'/usr/libexec/apache2';
const PHP=process.env.PHP_BIN||'php';
const freePort=()=>new Promise((resolve,reject)=>{const server=net.createServer();server.listen(0,'127.0.0.1',()=>{const {port}=server.address();server.close(()=>resolve(port));});server.on('error',reject);});
const request=(port,host,target,headers={})=>new Promise((resolve,reject)=>{
  const req=http.request({host:'127.0.0.1',port,path:target,method:'GET',headers:{Host:host,...headers}},res=>{let body='';res.setEncoding('utf8');res.on('data',d=>{body+=d;});res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));});
  req.on('error',reject);req.end();
});

async function startApache(t) {
  try {await access(httpd);await access(path.join(modules,'mod_mpm_event.so'));}
  catch {t.skip('Lokaler Apache fehlt. Auf dem Host prüfen (docs/deployment.md).');return null;}
  const folder=await mkdtemp(path.join(os.tmpdir(),'flyingstars-apache-run-')), webroot=path.join(folder,'www');
  const kit=path.join(root,'deploy/hetzner/kit'), release=path.join(webroot,'_site','current.release-test');
  await mkdir(path.join(release,'api'),{recursive:true});
  await mkdir(path.join(webroot,'apps','intern'),{recursive:true});
  await mkdir(path.join(webroot,'_previews'),{recursive:true});
  const front=(await readFile(path.join(kit,'front.htaccess'),'utf8')).replaceAll('@HTTPS@','# ').replaceAll('@CANONICAL@','http://flyingstars.art');
  await writeFile(path.join(webroot,'.htaccess'),front);
  await copyFile(path.join(kit,'site.htaccess'),path.join(webroot,'_site','.htaccess'));
  await copyFile(path.join(root,'public/.htaccess'),path.join(release,'.htaccess'));
  await copyFile(path.join(root,'public/api/language.php'),path.join(release,'api','language.php'));
  await writeFile(path.join(release,'index.html'),'<!doctype html><title>Startseite</title>');
  await symlink('current.release-test',path.join(webroot,'_site','current'));
  // Wie die echten Apps: eigene Rewrite-Regeln (HTTPS-Umleitung) ersetzen die des Front-Controllers.
  await writeFile(path.join(webroot,'apps','intern','.htaccess'),'Options -Indexes\nRewriteEngine On\nRewriteCond %{HTTPS} off\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]\n');
  await writeFile(path.join(webroot,'apps','intern','intern.css'),'body{}');
  // Preview-Router mit einer Preview „demo“ (Release-.htaccess wie in Produktion).
  const previews=path.join(webroot,'_previews'), demo=path.join(previews,'.r','demo-1');
  await mkdir(path.join(demo,'_astro'),{recursive:true});await mkdir(path.join(previews,'.meta'));
  const router=(await readFile(path.join(kit,'previews.htaccess'),'utf8')).replaceAll('@HOSTRE@','preview\\.flyingstars\\.art').replaceAll('@BASE@','/').replaceAll('@TARGET@','').replaceAll('@DIR@',previews);
  await writeFile(path.join(previews,'.htaccess'),router);
  await writeFile(path.join(previews,'index.html'),'<!doctype html><title>Previews</title>');
  await copyFile(path.join(root,'public/.htaccess'),path.join(demo,'.htaccess'));
  await writeFile(path.join(demo,'index.html'),'<!doctype html><title>Demo</title>');
  await writeFile(path.join(demo,'_astro','app.AbCdEf12.js'),'1');
  await writeFile(path.join(demo,'_astro','bild_Z1AdmiE.webp'),'1');
  for(const dir of ['fonts','brand','media/video-lab','media/i18n'])await mkdir(path.join(demo,dir),{recursive:true});
  await writeFile(path.join(demo,'media','i18n','de.0123456789abcdef.js'),'1');
  await writeFile(path.join(demo,'fonts','space-grotesk-0.woff2'),'1');
  await writeFile(path.join(demo,'brand','logo.svg'),'<svg/>');
  await writeFile(path.join(demo,'media','video-lab','loop16-h264-1440-v9.mp4'),'0123456789');
  await symlink('.r/demo-1',path.join(previews,'demo'));
  // Zweiter Branch für den Wechsel per Cookie (gleiche URL, anderer Inhalt).
  const zwei=path.join(previews,'.r','zwei-1');await mkdir(zwei);
  await copyFile(path.join(root,'public/.htaccess'),path.join(zwei,'.htaccess'));
  await writeFile(path.join(zwei,'index.html'),'<!doctype html><title>Zweiter Branch</title>');
  await symlink('.r/zwei-1',path.join(previews,'zwei'));
  // Let's-Encrypt-Dateivalidierung (konsoleH legt die Dateien in .well-known/acme-challenge/ der Docroot ab).
  for(const dir of [previews,webroot]){await mkdir(path.join(dir,'.well-known','acme-challenge'),{recursive:true});await writeFile(path.join(dir,'.well-known','acme-challenge','tok123'),'tok123.key\n');}
  // Deploy-Hook im festen Ordner _previews/_hook/ (wie remote-setup.sh).
  await mkdir(path.join(previews,'_hook'));await copyFile(path.join(kit,'hook.htaccess'),path.join(previews,'_hook','.htaccess'));
  await writeFile(path.join(previews,'_hook','deploy.php'),'hook');
  const port=await freePort();
  const required=['mpm_event','unixd','authz_core','dir','headers','rewrite','mime'];
  // Komprimierung wie auf dem Host (mod_brotli fehlt im macOS-Apache, mod_deflate zeigt dasselbe ETag-Verhalten).
  for(const name of ['filter','deflate'])try{await access(path.join(modules,`mod_${name}.so`));required.push(name);}catch{}
  const vhost=(name,docroot)=>`<VirtualHost 127.0.0.1:${port}>\nServerName ${name}\nDocumentRoot "${docroot}"\n</VirtualHost>`;
  const config=[`ServerRoot "${folder}"`,'ServerName flyingstars.art',`Listen 127.0.0.1:${port}`,`PidFile "${folder}/httpd.pid"`,`ErrorLog "${folder}/error.log"`,
    ...required.map(name=>`LoadModule ${name}_module "${modules}/mod_${name}.so"`),
    `<Directory "${webroot}">`,'AllowOverride All','Options FollowSymLinks','Require all granted','</Directory>',
    vhost('flyingstars.art',webroot).replace('</VirtualHost>','ServerAlias www.flyingstars.art\n</VirtualHost>'),
    vhost('preview.flyingstars.art',path.join(webroot,'_previews')).replace('</VirtualHost>','ServerAlias www.preview.flyingstars.art\n</VirtualHost>'),vhost('intern.flyingstars.art',path.join(webroot,'apps','intern'))].join('\n');
  const conf=path.join(folder,'httpd.conf');await writeFile(conf,config);
  const child=spawn(httpd,['-f',conf,'-DFOREGROUND'],{stdio:['ignore','ignore','pipe']});
  let stderr='';child.stderr.on('data',d=>{stderr+=d;});
  t.after(async()=>{child.kill('SIGTERM');await new Promise(r=>child.exitCode!==null?r():child.on('exit',r));await rm(folder,{recursive:true,force:true});});
  for(let i=0;i<100;i++){try{await request(port,'flyingstars.art','/index.html');return {port,folder};}catch{await new Promise(r=>setTimeout(r,50));}}
  throw Error('Apache startet nicht: '+stderr);
}

test('Legacy-Weiterleitungen mit Fragment: Fragment unkodiert, Query vor dem Fragment',async t=>{
  const apache=await startApache(t);if(!apache)return;
  const cases=[
    ['/show-konfigurator/','/drohnenshow-preise/#konfigurator'],
    ['/show-konfigurator','/drohnenshow-preise/#konfigurator'],
    ['/show-konfigurator/?src=review','/drohnenshow-preise/?src=review#konfigurator'],
    ['/en/show-konfigurator/?src=review&utm_source=x%20y','/en/drohnenshow-preise/?src=review&utm_source=x%20y#konfigurator'],
    ['/nl/show-konfigurator/?src=review','/nl/drohnenshow-preise/?src=review#konfigurator'],
    ['/nl/show-konfigurator/','/nl/drohnenshow-preise/#konfigurator'],
    ['/projekte/?a=1','/referenzen/?a=1'],
  ];
  for(const [from,to] of cases) {
    const res=await request(apache.port,'flyingstars.art',from);
    assert.equal(res.status,301,from);
    assert.equal(res.headers.location,'http://flyingstars.art'+to,from);
  }
});

// Realistische Kopfzeilen: Gewichte, Leerzeichen, Regionen, Platzhalter, q=0, ungültige Gewichte.
const LANGUAGE_HEADERS=['','de','de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7','en-US,en;q=0.9','nl-NL,nl;q=0.9,en;q=0.8','nl-BE','EN-gb',
  'fr;q=1, nl;q=0.8,en;q=0.6','fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7','fr-FR,fr;q=0.9,nl;q=0.8,de;q=0.7','fr-CH, fr;q=0.9, en;q=0.8, de;q=0.7, *;q=0.5',
  '*','*, nl;q=0.5','en;q=0','en;q=0, nl;q=0.1','de;q=0.5, en;q=0.6','de;q=0.6, en;q=0.6','en;q=0.6, de;q=0.6','en;q=0.5,nl;q=0.9',
  'pl,en;q=0.9','es-ES,es;q=0.9','en;q=1.5,nl;q=0.2','en;q=abc,nl;q=0.3','  nl-be ;q=0.8, en ;q=0.9','en ,nl','da, en-gb;q=0.8, en;q=0.7',
  'en_US,nl;q=0.2','enx, nl;q=0.4','de-AT, nl'];

const pagesLocation=header=>{
  const headers=new Headers(header?{'accept-language':header}:{});
  const response=onRequestGet({request:new Request('https://flyingstars.art/?q=1',{headers}),next:()=>null});
  return response?response.headers.get('location'):null;
};
const phpLocale=header=>{
  const result=spawnSync(PHP,['-r','require $argv[1]; echo fs_preferred_locale($argv[2]);',path.join(root,'public/api/language.php'),header],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  return result.stdout;
};

test('Sprachweiche auf / entscheidet wie functions/index.ts (Apache-Schnellweg + api/language.php)',async t=>{
  const php=spawnSync(PHP,['-r','echo PHP_VERSION;'],{encoding:'utf8'});
  if(php.status!==0){t.skip('PHP fehlt');return;}
  const apache=await startApache(t);if(!apache)return;
  const languageSource=await readFile(path.join(root,'public/api/language.php'),'utf8');
  let viaPhp=0;
  for(const header of LANGUAGE_HEADERS) {
    const res=await request(apache.port,'flyingstars.art','/?q=1',header?{'Accept-Language':header}:{});
    let location;
    if(res.status===302)location=new URL(res.headers.location).pathname+new URL(res.headers.location).search;
    else if(res.status===200&&res.body===languageSource){viaPhp++;const locale=phpLocale(header);location=locale==='de'?null:`/${locale}/?q=1`;}
    else {assert.equal(res.status,200,header);assert.match(res.body,/Startseite/,header);location=null;}
    assert.equal(location,pagesLocation(header),`Accept-Language: ${JSON.stringify(header)}`);
    assert.match(res.headers.vary??'',/Accept-Language/,header);
    if(res.status===302)assert.equal(res.headers['cache-control'],'private, no-store',header);
  }
  assert.ok(viaPhp>=5,'gemischte Gewichte gehen an api/language.php');
  // Bewusste Wahl und interne Navigation: keine Weiche.
  for(const headers of [{Cookie:'fs-language-switched=1'},{'Sec-Fetch-Site':'same-origin'},{Referer:'http://flyingstars.art/en/'}]) {
    const res=await request(apache.port,'flyingstars.art','/',{'Accept-Language':'fr;q=1, nl;q=0.8,en;q=0.6',...headers});
    assert.equal(res.status,200,JSON.stringify(headers));assert.match(res.body,/Startseite/);
  }
  // Der Helfer ist keine öffentliche Adresse.
  assert.equal((await request(apache.port,'flyingstars.art','/api/language.php')).status,404);
});

test('/apps/… nur über die App-Subdomains: Hauptdomain und www gesperrt, Subdomain unverändert',async t=>{
  const apache=await startApache(t);if(!apache)return;
  for(const host of ['flyingstars.art','www.flyingstars.art'])
    for(const target of ['/apps','/apps/','/apps/intern/intern.css','//apps/intern/intern.css','/apps/intern/'])
      assert.equal((await request(apache.port,host,target)).status,403,host+target);
  const sub=await request(apache.port,'intern.flyingstars.art','/intern.css');
  assert.equal(sub.status,301);assert.equal(sub.headers.location,'https://intern.flyingstars.art/intern.css');
  const subApps=await request(apache.port,'intern.flyingstars.art','/apps/');
  assert.equal(subApps.status,301);assert.equal(subApps.headers.location,'https://intern.flyingstars.art/apps/');
  assert.equal((await request(apache.port,'flyingstars.art','/appsx')).status,404);
});

test('Previews: HTML und Dateien ohne Hash no-cache, mit Hash oder Version immutable, Fehler no-store',async t=>{
  const apache=await startApache(t);if(!apache)return;
  const entry=await request(apache.port,'preview.flyingstars.art','/__branch/demo/');
  assert.equal(entry.status,302);assert.match(String(entry.headers['set-cookie']),/fsb=demo/);
  assert.equal(entry.headers['cache-control'],'private, no-store');
  const REVALIDATE='private, no-cache', NO='private, no-store', ASTRO='public, max-age=31536000, immutable', MEDIA='public, max-age=31536000, immutable, no-transform';
  for(const [target,cookie,status,cache,headers] of [
    ['/','fsb=demo',200,REVALIDATE],['/index.html','fsb=demo',200,REVALIDATE],['/',undefined,200,REVALIDATE],
    ['/brand/logo.svg','fsb=demo',200,REVALIDATE],
    // Astro-Bilder mit kurzem Options-Hash (nicht Inhalt) bleiben wie in Produktion nicht immutable.
    ['/_astro/bild_Z1AdmiE.webp','fsb=demo',200,REVALIDATE],
    ['/fehlt/','fsb=demo',404,NO],['/_astro/fehlt.AbCdEf12.js','fsb=demo',404,NO],
    ['/brand','fsb=demo',301,NO],
    ['/_astro/app.AbCdEf12.js','fsb=demo',200,ASTRO],
    ['/fonts/space-grotesk-0.woff2','fsb=demo',200,ASTRO],
    ['/media/i18n/de.0123456789abcdef.js','fsb=demo',200,ASTRO],
    ['/media/video-lab/loop16-h264-1440-v9.mp4','fsb=demo',200,MEDIA],
    ['/media/video-lab/loop16-h264-1440-v9.mp4','fsb=demo',206,MEDIA,{Range:'bytes=0-1'}],
    // Ohne gültiges Cookie gibt es keine Datei des Branches, also auch nichts Cachebares.
    ['/_astro/app.AbCdEf12.js',undefined,404,NO],
  ]) {
    const res=await request(apache.port,'preview.flyingstars.art',target,{...(cookie?{Cookie:cookie}:{}),...headers});
    assert.equal(res.status,status,target);
    assert.equal(res.headers['cache-control'],cache,target+' '+cookie);
    if(cache===REVALIDATE)assert.match(res.headers.vary??'',/\bCookie\b/,target);
    // Antworten aus dem Release (nicht die Weiterleitungen des Routers): nosniff wie auf Cloudflare.
    if(cookie&&status!==301)assert.equal(res.headers['x-content-type-options'],'nosniff',target);
  }
  assert.match((await request(apache.port,'preview.flyingstars.art','/',{Cookie:'fsb=demo'})).body,/Demo/);
});

test('Previews: Rückfrage liefert 304 im selben Branch und den neuen Inhalt nach dem Branchwechsel',async t=>{
  const apache=await startApache(t);if(!apache)return;
  const first=await request(apache.port,'preview.flyingstars.art','/',{Cookie:'fsb=demo'});
  assert.equal(first.status,200);assert.ok(first.headers.etag);
  const same=await request(apache.port,'preview.flyingstars.art','/',{Cookie:'fsb=demo','If-None-Match':first.headers.etag});
  assert.equal(same.status,304);assert.equal(same.headers['cache-control'],'private, no-cache');
  const switched=await request(apache.port,'preview.flyingstars.art','/',{Cookie:'fsb=zwei','If-None-Match':first.headers.etag});
  assert.equal(switched.status,200);assert.match(switched.body,/Zweiter Branch/);
});

test('Komprimierte Antworten: ETag mit -gzip/-br wird bei If-None-Match wiedererkannt (304)',async t=>{
  const apache=await startApache(t);if(!apache)return;
  // Eigene Probedateien: groß genug zum Komprimieren und älter als eine Sekunde (sonst ist das ETag schwach).
  const www=path.join(apache.folder,'www'), body='<!doctype html><title>Probe</title>'+'<p>Drohnenshow</p>'.repeat(200);
  const probes=[['flyingstars.art','/probe.html',path.join(www,'_site','current.release-test','probe.html'),{}],
    ['preview.flyingstars.art','/probe.svg',path.join(www,'_previews','.r','demo-1','probe.svg'),{Cookie:'fsb=demo'}]];
  for(const [,,file] of probes){await writeFile(file,file.endsWith('.svg')?'<svg xmlns="http://www.w3.org/2000/svg">'+'<g/>'.repeat(500)+'</svg>':body);await utimes(file,new Date(2026,0,1),new Date(2026,0,1));}
  for(const [host,target,,headers] of probes) {
    const first=await request(apache.port,host,target,{'Accept-Encoding':'gzip',...headers});
    assert.equal(first.status,200,target);
    if(first.headers['content-encoding']!=='gzip'){t.skip('mod_deflate fehlt');return;}
    assert.match(first.headers.etag,/^"[^"]+-gzip"$/,target);
    const again=await request(apache.port,host,target,{'Accept-Encoding':'gzip','If-None-Match':first.headers.etag,...headers});
    assert.equal(again.status,304,host+target);
    // Ein geändertes Dokument bleibt 200.
    const changed=await request(apache.port,host,target,{'Accept-Encoding':'gzip','If-None-Match':'"0-0-gzip"',...headers});
    assert.equal(changed.status,200,host+target);
  }
});

test("Let's-Encrypt-Dateivalidierung: acme-challenge direkt aus der Docroot, auf Preview, www.preview und der Hauptdomain",async t=>{
  const apache=await startApache(t);if(!apache)return;
  for(const [host,headers] of [['preview.flyingstars.art',{}],['preview.flyingstars.art',{Cookie:'fsb=demo'}],['www.preview.flyingstars.art',{}],['flyingstars.art',{}],['www.flyingstars.art',{}]]) {
    const res=await request(apache.port,host,'/.well-known/acme-challenge/tok123',headers);
    assert.equal(res.status,200,host+JSON.stringify(headers));assert.equal(res.body,'tok123.key\n',host);
    assert.equal(res.headers.location,undefined,host);
  }
  assert.equal((await request(apache.port,'preview.flyingstars.art','/.well-known/acme-challenge/fehlt')).status,404);
  // Sonst bleibt www.preview gesperrt.
  assert.equal((await request(apache.port,'www.preview.flyingstars.art','/')).status,404);
});

test('Deploy-Hook: fester Ordner _previews/_hook, unabhängig vom Branch-Cookie, nur deploy.php erreichbar',async t=>{
  const apache=await startApache(t);if(!apache)return;
  for(const headers of [{},{Cookie:'fsb=demo'}]) {
    const res=await request(apache.port,'preview.flyingstars.art','/_hook/deploy.php',headers);
    assert.equal(res.status,200,JSON.stringify(headers));assert.equal(res.body,'hook');
  }
  for(const target of ['/_hook/','/_hook/.htaccess','/_hook/x.php'])assert.equal((await request(apache.port,'preview.flyingstars.art',target)).status,404,target);
  // Auf der Hauptdomain gibt es den Hook nicht (Front-Controller leitet in den Release).
  assert.equal((await request(apache.port,'flyingstars.art','/_hook/deploy.php')).status,404);
});
