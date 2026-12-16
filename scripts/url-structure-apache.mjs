// Weiterleitungen gegen einen echten Apache 2.4 (Docker-Image httpd:2.4) in der Hetzner-Kette:
// Front-Controller (deploy/hetzner/kit/front.htaccess) → _site/.htaccess → Release = gebautes dist/ mit seiner .htaccess.
// Für jede Quelle (mit und ohne Schrägstrich, mit Query): genau ein 301 auf das Ziel, das Ziel antwortet 200.
// Dateien (alte Uploads, PDFs) nur exakt. WordPress-ID-Links (/?p=…): ein 301 ohne den ID-Parameter, weitere Parameter
// bleiben; /?gclid=… und /?utm_source=… antworten 200 ohne Weiterleitung, unbekannte IDs ebenso (Startseite).
// Dazu: jede Sitemap-URL antwortet 200. Schreibt docs/url-struktur-redirects.csv (alt, neu, Status, Herkunft).
//   node scripts/url-structure-apache.mjs [dist]
import {mkdtemp,mkdir,writeFile,readFile,copyFile,symlink,readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {deliveryRedirects,wordpressIdRedirects} from './lib/public-delivery.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const dist=path.resolve(process.argv[2]??path.join(root,'dist'));
const IMAGE='httpd:2.4', HOST='flyingstars.art';
const run=(cmd,args)=>{const r=spawnSync(cmd,args,{encoding:'utf8'});if(r.status!==0)throw Error(`${cmd} ${args.join(' ')}\n${r.stderr}`);return r.stdout.trim();};
const freePort=()=>new Promise((resolve,reject)=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>resolve(port));});s.on('error',reject);});
const get=(port,target)=>new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port,path:target.replace(/#.*$/,''),method:'GET',headers:{Host:HOST}},res=>{res.resume();res.on('end',()=>resolve({status:res.statusCode,location:res.headers.location}));});req.on('error',reject);req.end();});

const work=await mkdtemp(path.join(os.tmpdir(),'fs-url-struktur-apache-')),www=path.join(work,'www'),site=path.join(www,'_site');
await mkdir(path.join(site,'current.release-test'),{recursive:true});
const kit=path.join(root,'deploy/hetzner/kit');
await writeFile(path.join(www,'.htaccess'),(await readFile(path.join(kit,'front.htaccess'),'utf8')).replaceAll('@HTTPS@','# ').replaceAll('@CANONICAL@','https://'+HOST));
await copyFile(path.join(kit,'site.htaccess'),path.join(site,'.htaccess'));
await symlink('current.release-test',path.join(site,'current'));
const modules=['mpm_event','authz_core','unixd','dir','mime','headers','rewrite','filter','deflate','brotli','log_config'];
await writeFile(path.join(work,'httpd.conf'),[
  'ServerRoot "/usr/local/apache2"','Listen 8080',...modules.map(m=>`LoadModule ${m}_module modules/mod_${m}.so`),
  'User daemon','Group daemon',`ServerName ${HOST}`,'DocumentRoot "/www"','TypesConfig conf/mime.types','ErrorLog /proc/self/fd/2','LogLevel warn',
  '<Directory "/www">','AllowOverride All','Options FollowSymLinks','Require all granted','</Directory>',''].join('\n'));
const port=await freePort(), name=`fs-url-struktur-${process.pid}`;
run('docker',['run','-d','--rm','--name',name,'-p',`127.0.0.1:${port}:8080`,'-v',`${www}:/www`,'-v',`${dist}:/www/_site/current.release-test:ro`,'-v',`${path.join(work,'httpd.conf')}:/usr/local/apache2/conf/httpd.conf:ro`,IMAGE]);
try {
  for(let i=0;i<50;i++){try{await get(port,'/');break;}catch{await new Promise(r=>setTimeout(r,200));}}
  const pathOf=location=>{const u=new URL(location,`https://${HOST}`);return u.pathname+u.search+u.hash;};
  const redirects=await deliveryRedirects(root), rows=[], failures=[];
  const withQuery=(to,query)=>{const hash=to.indexOf('#');return hash<0?`${to}?${query}`:`${to.slice(0,hash)}?${query}${to.slice(hash)}`;};
  for(const {from,to,origin} of redirects){
    const query='gclid=test123&utm_source=google';
    const cases=from.endsWith('/')?[[from,to],[from.slice(0,-1),to],[`${from}?${query}`,withQuery(to,query)],[`${from.slice(0,-1)}?${query}`,withQuery(to,query)]]:[[from,to],[`${from}?${query}`,withQuery(to,query)]];
    let ok=true;
    for(const [source,expected] of cases){
      const [p,q]=source.split('?'), request=encodeURI(p)+(q?'?'+q:'');
      const first=await get(port,request);
      const landed=first.location&&pathOf(first.location);
      if(first.status!==301||decodeURI(landed)!==expected){ok=false;failures.push(`${source}: ${first.status} ${landed??''} (erwartet 301 ${expected})`);continue;}
      const second=await get(port,landed);
      if(second.status!==200){ok=false;failures.push(`${source} → ${landed}: ${second.status} ${second.location??''} (erwartet 200)`);}
    }
    rows.push([from,to,ok?(from.endsWith('/')?'301 → 200 (1 Sprung; mit/ohne Slash; Query erhalten)':'301 → 200 (1 Sprung; Datei exakt; Query erhalten)'):'FEHLER',origin]);
  }
  const ids=wordpressIdRedirects(root);let idRequests=0;
  for(const {query:id,to} of ids){
    let ok=true;
    for(const [source,expected] of [[`/?${id}`,to],[`/?${id}&utm_source=google`,`${to}?utm_source=google`],[`/index.html?${id}`,to]]){
      idRequests++;
      const first=await get(port,source),landed=first.location&&pathOf(first.location);
      if(first.status!==301||landed!==expected){ok=false;failures.push(`${source}: ${first.status} ${landed??''} (erwartet 301 ${expected})`);continue;}
      const second=await get(port,landed);
      if(second.status!==200){ok=false;failures.push(`${source} → ${landed}: ${second.status} (erwartet 200)`);}
    }
    rows.push([`/?${id}`,to,ok?'301 → 200 (1 Sprung; ID-Parameter entfällt, weitere bleiben)':'FEHLER','wordpress-id']);
  }
  // Startseite mit Kampagnenparametern, unbekannten IDs und ähnlichen Parametern: 200 ohne Weiterleitung
  const untouched=['/?gclid=x','/?utm_source=google&utm_medium=cpc','/?gclid=x&p=1378','/?p=123','/?page_id=123','/?p=13780','/?page_id=7612','/?pp=1378'];
  for(const source of untouched){const r=await get(port,source);if(r.status!==200)failures.push(`${source}: ${r.status} ${r.location??''} (erwartet 200 ohne Weiterleitung)`);}
  const sitemaps=(await readdir(dist)).filter(f=>/^sitemap-\d+\.xml$/.test(f));
  const urls=(await Promise.all(sitemaps.map(f=>readFile(path.join(dist,f),'utf8')))).flatMap(x=>[...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).pathname));
  let sitemapOk=0;
  for(const u of urls){const r=await get(port,u);if(r.status===200)sitemapOk++;else failures.push(`Sitemap ${u}: ${r.status} ${r.location??''}`);}
  const csv=['alt,neu,status,herkunft',...rows.map(r=>r.map(v=>/[",\n]/.test(v)?`"${v.replaceAll('"','""')}"`:v).join(','))].join('\n')+'\n';
  await writeFile(path.join(root,'docs/url-struktur-redirects.csv'),csv);
  console.log(JSON.stringify({apache:run('docker',['exec',name,'httpd','-v']).split('\n')[0],redirectSources:redirects.length,requests:redirects.reduce((n,r)=>n+(r.from.endsWith('/')?8:4),0)+idRequests*2,wordpressIds:ids.length,rootUntouched:untouched.length,redirectsOk:rows.filter(r=>r[2]!=='FEHLER').length,sitemapUrls:urls.length,sitemap200:sitemapOk,failures:failures.length,work},null,1));
  for(const f of failures.slice(0,60))console.log(f);
  if(failures.length)process.exitCode=1;
} finally {
  spawnSync('docker',['logs',name],{stdio:['ignore','ignore','ignore']});
  spawnSync('docker',['stop',name],{stdio:'ignore'});
}
