// Verhalten der Hetzner-Kette (Front-Controller → Release-.htaccess) mit einem echten lokalen Apache 2.4:
// Legacy-Weiterleitungen mit Fragment, feste Sprache je URL und die Sperre
// von /apps/… auf der Hauptdomain, während eine App-Subdomain unverändert antwortet. Ohne lokalen Apache übersprungen.
import test from 'node:test';
import assert from 'node:assert/strict';
import {access,mkdtemp,mkdir,readFile,writeFile,copyFile,symlink,rm,utimes} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import net from 'node:net';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {brotliDecompressSync} from 'node:zlib';
import {precompress} from '../deploy/hetzner/kit/precompress.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const httpd=process.env.HTTPD_BIN||'/usr/sbin/httpd', modules=process.env.APACHE_MODULE_DIR||'/usr/libexec/apache2';
const freePort=()=>new Promise((resolve,reject)=>{const server=net.createServer();server.listen(0,'127.0.0.1',()=>{const {port}=server.address();server.close(()=>resolve(port));});server.on('error',reject);});
const request=(port,host,target,headers={})=>new Promise((resolve,reject)=>{
  const req=http.request({host:'127.0.0.1',port,path:target,method:'GET',headers:{Host:host,...headers}},res=>{const chunks=[];res.on('data',d=>chunks.push(d));res.on('end',()=>{const raw=Buffer.concat(chunks);resolve({status:res.statusCode,headers:res.headers,raw,body:raw.toString('utf8')});});});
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
  for(const locale of ['en','nl']){
    await mkdir(path.join(release,locale));
    await writeFile(path.join(release,locale,'index.html'),locale);
  }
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
  await mkdir(path.join(demo,'kontakt'));await writeFile(path.join(demo,'kontakt','index.html'),'<!doctype html><title>Kontakt Demo</title>');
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
  for(const name of ['filter','deflate','brotli'])try{await access(path.join(modules,`mod_${name}.so`));required.push(name);}catch{}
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
  for(let i=0;i<100;i++){try{await request(port,'flyingstars.art','/index.html');return {port,folder,previews};}catch{await new Promise(r=>setTimeout(r,50));}}
  throw Error('Apache startet nicht: '+stderr);
}

test('Legacy-Weiterleitungen mit Fragment: Fragment unkodiert, Query vor dem Fragment',async t=>{
  const apache=await startApache(t);if(!apache)return;
  const cases=[
    ['/show-konfigurator/','/drohnenshow-preise/#konfigurator'],
    ['/show-konfigurator','/drohnenshow-preise/#konfigurator'],
    ['/show-konfigurator/?src=review','/drohnenshow-preise/?src=review#konfigurator'],
    ['/en/show-konfigurator/?src=review&utm_source=x%20y','/en/prices/?src=review&utm_source=x%20y#konfigurator'],
    ['/nl/show-konfigurator/?src=review','/nl/prijzen/?src=review#konfigurator'],
    ['/nl/show-konfigurator/','/nl/prijzen/#konfigurator'],
    ['/projekte/?a=1','/referenzen/?a=1'],
  ];
  for(const [from,to] of cases) {
    const res=await request(apache.port,'flyingstars.art',from);
    assert.equal(res.status,301,from);
    assert.equal(res.headers.location,'http://flyingstars.art'+to,from);
  }
});

test('Startseiten bleiben unabhängig von Browsersprache und früherer Sprachwahl direkt erreichbar',async t=>{
  const apache=await startApache(t);if(!apache)return;
  for(const [target,body] of [['/','Startseite'],['/?utm_source=test','Startseite'],['/en/','en'],['/nl/','nl']]){
    for(const headers of [{},{'Accept-Language':'en-US,en;q=0.9'},{'Accept-Language':'nl-BE'},
      {'Accept-Language':'fr;q=1, nl;q=0.8,en;q=0.6'},{'Accept-Language':'en',Cookie:'fs-language-switched=1'}]){
      const res=await request(apache.port,'flyingstars.art',target,headers);
      assert.equal(res.status,200,target);
      assert.equal(res.headers.location,undefined);
      assert.ok(res.body.includes(body),target);
      assert.doesNotMatch(res.headers.vary??'',/Accept-Language|Cookie|Referer|Sec-Fetch-Site/i);
    }
  }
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
    // Ohne gültiges Cookie gibt es keine Datei des Branches, also auch nichts Cachebares (Weiterleitung zur Übersicht).
    ['/_astro/app.AbCdEf12.js',undefined,302,NO],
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

test('Vorab komprimierte Dateien: Brotli-Fassung mit richtigem Typ, sonst das Original; keine eigene Adresse, Fehlerstatus bleibt',async t=>{
  const apache=await startApache(t);if(!apache)return;
  const release=path.join(apache.folder,'www','_site','current.release-test'), text='Drohnenshow '.repeat(400);
  const files={'_astro/app.AbCdEf12.js':`/*${text}*/`,'_astro/stil.AbCdEf12.css':`/*${text}*/`,'brand/logo.svg':`<svg xmlns="http://www.w3.org/2000/svg"><!--${text}--></svg>`,
    'probeseite/index.html':`<!doctype html><title>Preise</title>${text}`,'daten.json':JSON.stringify({text}),'llms.txt':text,'404.html':`<!doctype html><title>Fehlt</title>${text}`};
  const old=new Date(2026,0,1);
  for(const [name,body] of Object.entries(files)){const file=path.join(release,name);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,body);await utimes(file,old,old);}
  assert.deepEqual(await precompress(release),{compressed:6,reused:0});
  const TYPES={js:/javascript/,css:/^text\/css/,svg:/^image\/svg/,html:/^text\/html/,json:/json/,txt:/^text\/plain/};
  for(const [target,name] of [['/_astro/app.AbCdEf12.js'],['/_astro/stil.AbCdEf12.css'],['/brand/logo.svg'],['/probeseite/','probeseite/index.html'],['/probeseite/index.html'],['/daten.json'],['/llms.txt?v=1','llms.txt']]) {
    const file=name??target.slice(1);
    const br=await request(apache.port,'flyingstars.art',target,{'Accept-Encoding':'gzip, deflate, br, zstd'});
    assert.equal(br.status,200,target);assert.equal(br.headers['content-encoding'],'br',target);
    assert.deepEqual(br.raw,await readFile(path.join(release,`${file}.br`)),target);
    assert.equal(brotliDecompressSync(br.raw).toString(),files[file],target);
    assert.match(br.headers['content-type'],TYPES[path.extname(file).slice(1)],target);
    assert.match(br.headers.vary??'',/Accept-Encoding/i,target);
    assert.equal(br.headers['content-length'],String(br.raw.length),target);
    const again=await request(apache.port,'flyingstars.art',target,{'Accept-Encoding':'br','If-None-Match':br.headers.etag});
    assert.equal(again.status,304,target);
    for(const accept of [undefined,'gzip','br;q=0, identity']) {
      const plain=await request(apache.port,'flyingstars.art',target,accept?{'Accept-Encoding':accept}:{});
      assert.equal(plain.status,200,target);assert.notEqual(plain.headers['content-encoding'],'br',`${target} ${accept}`);
      if(accept!=='gzip')assert.equal(plain.body,files[file],target);
      assert.equal(plain.headers['cache-control'],br.headers['cache-control'],target);
    }
  }
  const asset=await request(apache.port,'flyingstars.art','/_astro/app.AbCdEf12.js',{'Accept-Encoding':'br'});
  assert.equal(asset.headers['cache-control'],'public, max-age=31536000, immutable');
  for(const target of ['/_astro/app.AbCdEf12.js.br','/probeseite/index.html.br','/llms.txt.br?x=1'])
    assert.equal((await request(apache.port,'flyingstars.art',target,{'Accept-Encoding':'br'})).status,404,target);
  for(const target of ['/fehlt/','/_astro/fehlt.AbCdEf12.js','/brand/fehlt.svg']) {
    const missing=await request(apache.port,'flyingstars.art',target,{'Accept-Encoding':'br'});
    assert.equal(missing.status,404,target);assert.doesNotMatch(missing.headers['cache-control']??'',/immutable/,target);
  }
});

test('Bilder mit Inhalts-Hash im Namen sind immutable, Fassungen unter /assets/r/ laufen ab',async t=>{
  const apache=await startApache(t);if(!apache)return;
  const release=path.join(apache.folder,'www','_site','current.release-test'), hash='0123456789abcdef'.repeat(4);
  for(const [target,cache] of [[`/assets/${hash}.webp`,'public, max-age=31536000, immutable'],[`/media/wordpress/${hash}.jpg`,'public, max-age=31536000, immutable'],
    [`/assets/r/${hash}-480.webp`,'public, max-age=2592000'],['/assets/bild.webp','public, max-age=3600']]) {
    const file=path.join(release,target);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,'1');
    const res=await request(apache.port,'flyingstars.art',target);
    assert.equal(res.status,200,target);assert.equal(res.headers['cache-control'],cache,target);
  }
  assert.doesNotMatch((await request(apache.port,'flyingstars.art',`/assets/${hash.replace('0','f')}.webp`)).headers['cache-control']??'',/immutable/);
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

test('Previews: ohne gültiges Cookie zeigt der Standard-Branch (_standard), die Übersicht liegt unter /__branches',async t=>{
  const apache=await startApache(t);if(!apache)return;
  const get=(target,headers={})=>request(apache.port,'preview.flyingstars.art',target,headers);
  const ORIGIN='http://preview.flyingstars.art';
  // Ohne Standard: Übersicht unter / und /__branches, gleicher Inhalt.
  assert.match((await get('/__branches')).body,/Previews/);
  const slash=await get('/__branches/');assert.equal(slash.status,302);assert.equal(slash.headers.location,ORIGIN+'/__branches');
  await symlink('zwei',path.join(apache.previews,'_standard'));
  for(const cookie of [undefined,'fsb=none','fsb=weg','fsb=Demo']) {
    const headers=cookie?{Cookie:cookie}:{};
    for(const target of ['/','/index.html','/?x=1']) {
      const res=await get(target,headers);
      assert.equal(res.status,200,target+' '+cookie);assert.match(res.body,/Zweiter Branch/,target+' '+cookie);
      assert.equal(res.headers['cache-control'],'private, no-cache',target);assert.match(res.headers.vary??'',/\bCookie\b/,target);
    }
    // Was es im Standard-Branch nicht gibt, ist ein 404 des Branches, keine Weiterleitung zur Übersicht.
    assert.equal((await get('/kontakt/',headers)).status,404,cookie);
    // Die Übersicht bleibt erreichbar, mit und ohne Cookie.
    const list=await get('/__branches',headers);assert.equal(list.status,200);assert.match(list.body,/<title>Previews/,cookie);
  }
  assert.match((await get('/__branches',{Cookie:'fsb=demo'})).body,/<title>Previews/);
  // Ein gewählter Branch geht weiter vor.
  assert.match((await get('/kontakt/',{Cookie:'fsb=demo'})).body,/Kontakt Demo/);
  assert.match((await get('/',{Cookie:'fsb=demo'})).body,/<title>Demo/);
  // Zurücksetzen führt auf den Standard.
  const reset=await get('/__branch/',{Cookie:'fsb=demo'});
  assert.equal(reset.status,302);assert.match(String(reset.headers['set-cookie']),/^fsb=none;/);
  assert.match((await get(new URL(reset.headers.location).pathname,{Cookie:'fsb=none'})).body,/Zweiter Branch/);
  // Ein Standard ohne Preview (Branch entfernt) fällt auf die Übersicht zurück.
  await rm(path.join(apache.previews,'zwei'));
  assert.match((await get('/')).body,/<title>Previews/);
  // ACME bleibt erreichbar.
  assert.equal((await get('/.well-known/acme-challenge/tok123')).status,200);
});

test('Previews: Deep-Links über __branch/<slug>/<pfad>, ohne gültiges Cookie zur Übersicht mit Pfad',async t=>{
  const apache=await startApache(t);if(!apache)return;
  const get=(target,headers={})=>request(apache.port,'preview.flyingstars.art',target,headers);
  const NO='private, no-store', ORIGIN='http://preview.flyingstars.art';
  // Apache schreibt die Ziele absolut; Pfad und Query müssen auf demselben Host bleiben.
  const local=location=>{assert.ok(location.startsWith(ORIGIN+'/'),location);return location.slice(ORIGIN.length);};
  // Einstieg: Cookie wie bisher, Weiterleitung auf den Pfad, Query bleibt.
  for(const [from,to] of [
    ['/__branch/demo','/'],['/__branch/demo/','/'],['/__branch/demo/?x=1','/?x=1'],
    ['/__branch/demo/kontakt/','/kontakt/'],['/__branch/demo/kontakt','/kontakt'],
    ['/__branch/demo/kontakt/?show=1&a=b%20c','/kontakt/?show=1&a=b%20c'],
    ['/__branch/demo/en/prices/','/en/prices/'],
  ]) {
    const res=await get(from);
    assert.equal(res.status,302,from);assert.equal(local(res.headers.location),to,from);
    assert.match(String(res.headers['set-cookie']),/^fsb=demo;/,from);
    assert.equal(res.headers['cache-control'],NO,from);
  }
  // Ohne Slash: mit Cookie ergänzt der Router den Slash, sobald es den Ordner gibt.
  const brand=await get('/brand',{Cookie:'fsb=demo'});
  assert.equal(brand.status,301);assert.equal(local(brand.headers.location),'/brand/');
  // Unbekannter Branch oder Zurücksetzen: Cookie none, dann führt der Pfad zur Übersicht.
  for(const [from,to] of [['/__branch/weg/kontakt/?a=1','/kontakt/?a=1'],['/__branch/weg/','/'],['/__branch/none/kontakt/','/kontakt/'],
    ['/__branch/','/'],['/__branch','/']]) {
    const res=await get(from,{Cookie:'fsb=demo'});
    assert.equal(res.status,302,from);assert.equal(local(res.headers.location),to,from);
    assert.match(String(res.headers['set-cookie']),/^fsb=none;/,from);
  }
  // Open-Redirect-Versuche bleiben auf diesem Host.
  for(const from of ['/__branch/demo//evil.com','/__branch/demo//evil.com/','/__branch/x//evil.com','/__branch/demo/%5Cevil.com',
    '/__branch/demo/%5C%5Cevil.com','/__branch/demo/https://evil.com','/__branch/demo/%2F%2Fevil.com','/__branch//evil.com']) {
    const res=await get(from);
    if(res.status!==302){assert.equal(res.status,404,from);continue;}
    const location=local(res.headers.location);
    assert.match(location,/^\/(?![/\\])/,from+' → '+location);assert.doesNotMatch(location,/\\/,from);
    assert.equal(new URL(location,ORIGIN).host,'preview.flyingstars.art',from+' → '+location);
  }
  // Ohne gültiges Cookie (keins, none, Branch entfernt): jede Adresse außer der Übersicht leitet dorthin, mit Pfad und Query.
  for(const cookie of [undefined,'fsb=none','fsb=weg','fsb=Demo','other=1; fsb=../demo']) {
    const headers=cookie?{Cookie:cookie}:{};
    for(const [from,pfad] of [['/kontakt/','/kontakt/'],['/kontakt','/kontakt'],['/en/prices/?src=a&b=c%20d','/en/prices/?src=a&b=c%20d'],
      ['/_astro/app.AbCdEf12.js','/_astro/app.AbCdEf12.js'],['/a+b/?q=1+2','/a+b/?q=1+2'],['/x%20y/','/x y/']]) {
      const res=await get(from,headers);
      assert.equal(res.status,302,from+' '+cookie);
      const location=new URL(local(res.headers.location),ORIGIN);
      assert.equal(location.pathname,'/',from);assert.equal(location.host,'preview.flyingstars.art',from);
      assert.equal(location.searchParams.get('pfad'),pfad,from+' '+cookie);
      assert.deepEqual([...location.searchParams.keys()],['pfad'],from);
      assert.equal(res.headers['cache-control'],NO,from);
    }
    for(const target of ['/','/index.html','/?pfad=/kontakt/','/?pfad=//evil.com','/?pfad=https://evil.com']) {
      const res=await get(target,headers);
      assert.equal(res.status,200,target+' '+cookie);assert.match(res.body,/Previews/,target);
      assert.equal(res.headers['cache-control'],'private, no-cache',target);assert.match(res.headers.vary??'',/\bCookie\b/,target);
    }
  }
  // Danach: Cookie gesetzt, die Seite kommt aus dem Branch.
  assert.match((await get('/kontakt/',{Cookie:'fsb=demo'})).body,/Kontakt Demo/);
  // ACME und Hook bleiben ohne Cookie erreichbar.
  assert.equal((await get('/.well-known/acme-challenge/tok123')).status,200);
  assert.equal((await get('/_hook/deploy.php')).body,'hook');
  assert.equal((await get('/_hook/x.php')).status,404);
  // Andere Hosts auf derselben Docroot bleiben gesperrt, auch für Deep-Links.
  assert.equal((await request(apache.port,'www.preview.flyingstars.art','/__branch/demo/kontakt/')).status,404);
  assert.equal((await request(apache.port,'www.preview.flyingstars.art','/kontakt/')).status,404);
});
