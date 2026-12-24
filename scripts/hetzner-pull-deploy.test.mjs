// Pull-Deploy auf Hetzner: der Deploy-Hook (deploy/hetzner/kit/deploy-hook.php) prüft Signatur, Alter und
// Startabstand und startet nur tick.sh; tick.sh (Abgleich mit GitHub) baut genau die Preview-Branches, die sich
// geändert haben, versucht gescheiterte Stände nicht endlos und entfernt Previews gelöschter Branches. Produktion
// bleibt ohne Freigabedatei unberührt. Der Hook braucht die PHP-CLI, tick.sh braucht flock (Linux, wie der Host).
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createHmac} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,readFile,readlink,readdir,rm,access,copyFile,stat,utimes} from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import {brotliDecompressSync} from 'node:zlib';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url)), kit=path.join(root,'deploy/hetzner/kit');
const PHP=process.env.PHP_BIN||'php';
const has=cmd=>spawnSync('sh',['-c',`command -v ${cmd}`],{encoding:'utf8'}).status===0;
const freePort=()=>new Promise((resolve,reject)=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>resolve(port));});s.on('error',reject);});
const until=async(check,ms=5000)=>{const end=Date.now()+ms;for(;;){if(await check())return;if(Date.now()>end)throw Error('Zeitüberschreitung');await new Promise(r=>setTimeout(r,50));}};
const exists=file=>access(file).then(()=>true,()=>false);

test('Deploy-Hook: nur POST mit gültiger, frischer Signatur startet tick.sh, höchstens einmal je 10 s',{skip:has(PHP)?false:'PHP-CLI fehlt'},async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'fs-hook-')), home=path.join(dir,'flyingstars'), docroot=path.join(dir,'www');
  await mkdir(path.join(home,'config'),{recursive:true});await mkdir(docroot);
  await copyFile(path.join(kit,'deploy-hook.php'),path.join(docroot,'deploy.php'));
  const ran=path.join(dir,'ran.log'), tick=path.join(dir,'tick.sh');
  await writeFile(tick,`echo run >> '${ran}'\n`);
  const port=await freePort();
  const server=spawn(PHP,['-S',`127.0.0.1:${port}`,'-t',docroot],{env:{...process.env,FLYINGSTARS_HOME:home,FLYINGSTARS_TICK:tick},stdio:'ignore'});
  const url=`http://127.0.0.1:${port}/deploy.php`;
  const secret='s'.repeat(40);
  const post=(body,signature)=>fetch(url,{method:'POST',body,headers:{'X-Hub-Signature-256':signature}});
  const sign=(body,key=secret)=>'sha256='+createHmac('sha256',key).update(body).digest('hex');
  const body=(ts=Math.floor(Date.now()/1000))=>JSON.stringify({ts});
  try {
    await until(async()=>{try{await fetch(url);return true;}catch{return false;}});
    assert.equal((await fetch(url)).status,405,'GET');
    assert.equal((await post(body(),sign(body()))).status,503,'ohne Geheimnis nicht eingerichtet');
    await writeFile(path.join(home,'config','deploy-hook-secret'),secret+'\n');
    const b=body();
    assert.equal((await post(b,sign(b,'x'.repeat(40)))).status,401,'falsches Geheimnis');
    assert.equal((await post(b+' ',sign(b))).status,401,'veränderter Body');
    const old=body(Math.floor(Date.now()/1000)-600);
    assert.equal((await post(old,sign(old))).status,401,'veraltetes Signal');
    assert.equal(await exists(ran),false,'kein Start ohne gültiges Signal');
    const first=await post(b,sign(b));
    assert.equal(first.status,202);assert.match(await first.text(),/gestartet/);
    await until(()=>exists(ran));
    const again=body();const second=await post(again,sign(again));
    assert.equal(second.status,202);assert.match(await second.text(),/bereits/);
    await new Promise(r=>setTimeout(r,300));
    assert.equal((await readFile(ran,'utf8')).trim().split('\n').length,1,'zweites Signal binnen 10 s startet nichts');
    assert.ok(await exists(path.join(home,'run','pending')),'Markierung für den laufenden Abgleich');
  } finally {server.kill();await rm(dir,{recursive:true,force:true});}
});

test('tick.sh: baut geänderte Preview-Branches einmal, merkt Fehlschläge, entfernt gelöschte Branches, Produktion nur mit Freigabe',{skip:has('flock')?false:'flock fehlt (nur Linux, auf dem Host ausführen)'},async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'fs-tick-')), home=path.join(dir,'home'), base=path.join(home,'flyingstars');
  const webroot=path.join(dir,'www'), previews=path.join(webroot,'_previews'), origin=path.join(dir,'origin.git'), dev=path.join(dir,'dev');
  const git=(cwd,...args)=>{const r=spawnSync('git',args,{cwd,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
  try {
    await mkdir(path.join(previews,'.r'),{recursive:true});await mkdir(path.join(previews,'.meta'));await mkdir(path.join(base,'config'),{recursive:true});
    await mkdir(path.join(webroot,'_site'),{recursive:true});
    git(dir,'init','--quiet','--bare',origin);
    git(dir,'init','--quiet','-b','main',dev);git(dev,'config','user.email','t@example.invalid');git(dev,'config','user.name','t');
    // hetzner/old: Stand vor dem Kit, bekommt keine Preview.
    await writeFile(path.join(dev,'build.txt'),'ok\n');git(dev,'add','.');git(dev,'commit','--quiet','-m','vor dem Kit');git(dev,'branch','hetzner/old');
    await mkdir(path.join(dev,'deploy/hetzner/kit'),{recursive:true});await writeFile(path.join(dev,'deploy/hetzner/kit/preview-host.sh'),'');
    git(dev,'add','.');git(dev,'commit','--quiet','-m','a');
    for(const b of ['release/x','hetzner/y','feature/z','preview/p'])git(dev,'branch',b);
    git(dev,'push','--quiet',origin,'main','release/x','hetzner/y','feature/z','hetzner/old','preview/p');
    const builds=path.join(dir,'builds.log');
    // Test-Build: schreibt dist/ aus build.txt; „fail“ in build.txt lässt den Build scheitern.
    const build=`grep -qx ok build.txt && mkdir -p dist && cp build.txt dist/index.html && touch dist/.htaccess && git rev-parse HEAD >> '${builds}'`;
    const env={...process.env,HOME:home,FLYINGSTARS_REPO:origin,FLYINGSTARS_WEBROOT:webroot,FLYINGSTARS_PREVIEWS_ROOT:previews,
      FLYINGSTARS_PREVIEW_BUILD:build,AFE_SITE_ROOT:path.join(dir,'kein-klon')};
    const tick=(...args)=>{const r=spawnSync('sh',[path.join(kit,'tick.sh'),...args],{encoding:'utf8',env});assert.equal(r.status,0,r.stderr);};
    const slug=b=>spawnSync('sh',[path.join(kit,'preview-slug.sh'),b],{encoding:'utf8'}).stdout.trim();
    const meta=async b=>(await readFile(path.join(previews,'.meta',slug(b)+'.txt'),'utf8'));
    const built=async()=>(await exists(builds))?(await readFile(builds,'utf8')).trim().split('\n').length:0;
    const log=()=>readFile(path.join(base,'logs','tick.log'),'utf8');

    tick();
    const a=git(dev,'rev-parse','HEAD');
    assert.match(await meta('release/x'),new RegExp(`branch=release/x\nsha=${a}`));
    assert.match(await meta('hetzner/y'),/branch=hetzner\/y/);
    assert.match(await meta('preview/p'),/branch=preview\/p/,'preview/* bekommt eine Preview');
    assert.equal(await exists(path.join(previews,'.meta',slug('feature/z')+'.txt')),false,'Branch ohne Preview-Muster');
    assert.equal(await exists(path.join(previews,'.meta',slug('hetzner/old')+'.txt')),false,'Branch ohne Kit');
    assert.match(await log(),/übersprungen: hetzner\/old/);
    assert.equal(await readFile(path.join(previews,slug('release/x'),'index.html'),'utf8'),'ok\n');
    assert.equal(await built(),3);
    assert.doesNotMatch(await log(),/Produktion/,'ohne Freigabedatei kein Produktionsdeploy');
    const status=JSON.parse(await readFile(path.join(base,'run','status.json'),'utf8'));
    assert.equal(status.targets['preview-'+slug('release/x')].ok,a);

    tick();
    assert.equal(await built(),3,'unveränderte Branches werden nicht neu gebaut');
    assert.equal((await log()).match(/übersprungen/g).length,1,'übersprungener Stand wird nicht erneut geholt');

    // Neuer Commit auf release/x, der nicht baut: alter Stand bleibt, kein zweiter Versuch ohne neuen Commit.
    git(dev,'switch','--quiet','release/x');await writeFile(path.join(dev,'build.txt'),'fail\n');git(dev,'commit','--quiet','-am','b');
    git(dev,'push','--quiet',origin,'release/x');
    const before=await readlink(path.join(previews,slug('release/x')));
    tick();tick();
    assert.equal(await readlink(path.join(previews,slug('release/x'))),before,'Fehlschlag schaltet nicht um');
    assert.equal((await log()).match(/FEHLER Preview/g).length,1,'gescheiterter Stand wird nicht wiederholt');
    tick('--retry');
    assert.equal((await log()).match(/FEHLER Preview/g).length,2,'--retry versucht erneut');
    await writeFile(path.join(dev,'build.txt'),'ok\n');git(dev,'commit','--quiet','-am','c');git(dev,'push','--quiet',origin,'release/x');
    tick();
    assert.match(await meta('release/x'),new RegExp(`sha=${git(dev,'rev-parse','HEAD')}`));

    // Gelöschter Branch: Preview weg, die anderen bleiben.
    git(dev,'push','--quiet',origin,'--delete','hetzner/y');
    tick();
    assert.equal(await exists(path.join(previews,slug('hetzner/y'))),false);
    assert.equal(await exists(path.join(previews,'.meta',slug('hetzner/y')+'.txt')),false);
    assert.ok(await exists(path.join(previews,slug('release/x'),'index.html')));
    assert.match(await readFile(path.join(previews,'index.html'),'utf8'),new RegExp(slug('release/x')));

    // GitHub nicht erreichbar: nichts wird entfernt.
    spawnSync('sh',[path.join(kit,'tick.sh')],{encoding:'utf8',env:{...env,FLYINGSTARS_REPO:path.join(dir,'fehlt.git')}});
    assert.ok(await exists(path.join(previews,slug('release/x'),'index.html')),'ls-remote-Fehler löscht keine Preview');
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('tick.sh: Produktion aus sauberer Arbeitskopie von main, Editor-Abgleich danach als best effort',{skip:has('flock')?false:'flock fehlt (nur Linux, auf dem Host ausführen)'},async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'fs-prod-')), home=path.join(dir,'home'), base=path.join(home,'flyingstars');
  const webroot=path.join(dir,'www'), origin=path.join(dir,'origin.git'), dev=path.join(dir,'dev'), hostClone=path.join(dir,'host-klon');
  const git=(cwd,...args)=>{const r=spawnSync('git',args,{cwd,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
  try {
    await mkdir(path.join(webroot,'_previews','.meta'),{recursive:true});await mkdir(path.join(base,'config'),{recursive:true});
    await writeFile(path.join(base,'config','production-auto-deploy'),'');
    git(dir,'init','--quiet','--bare',origin);
    git(dir,'init','--quiet','-b','main',dev);git(dev,'config','user.email','t@example.invalid');git(dev,'config','user.name','t');
    await writeFile(path.join(dev,'build.txt'),'ok 1\n');git(dev,'add','.');git(dev,'commit','--quiet','-m','eins');git(dev,'push','--quiet',origin,'main');
    // Host-Klon des Editors: verschmutzt und mit einem Entwurf, der nicht rebasen würde. Für Produktion egal.
    git(dir,'clone','--quiet',origin,hostClone);await writeFile(path.join(hostClone,'build.txt'),'Entwurf, ungespeichert\n');
    const hostUpdates=path.join(dir,'host-update.log'), lockHeld=path.join(dir,'lock-held.log');
    const lock=path.join(base,'run','astro-build.lock');
    // Test-Build: schreibt dist/ aus build.txt („fail…“ scheitert); prüft, dass er unter der gemeinsamen Build-Sperre läuft.
    const build=`exec 7>>'${lock}'; if flock -n 7; then echo frei >> '${lockHeld}'; fi; exec 7>&-; case "$(cat build.txt)" in fail*) exit 1 ;; esac; mkdir -p dist && cp build.txt dist/index.html && touch dist/.htaccess`;
    const env={...process.env,HOME:home,FLYINGSTARS_REPO:origin,FLYINGSTARS_WEBROOT:webroot,FLYINGSTARS_PREVIEWS_ROOT:path.join(webroot,'_previews'),
      FLYINGSTARS_PRODUCTION_BUILD:build,AFE_SITE_ROOT:hostClone,FLYINGSTARS_HOST_UPDATE:`echo "$DEPLOY_EXPECTED_MAIN" >> '${hostUpdates}'; exit 1`};
    const tick=(extra={},...args)=>{const r=spawnSync('sh',[path.join(kit,'tick.sh'),...args],{encoding:'utf8',env:{...env,...extra}});assert.equal(r.status,0,r.stderr);};
    const live=async()=>{const target=await readlink(path.join(webroot,'_site','current'));return {sha:/current\.release-([0-9a-f]{40})-/.exec(target)?.[1],html:await readFile(path.join(target,'index.html'),'utf8')};};
    const status=async()=>JSON.parse(await readFile(path.join(base,'run','status.json'),'utf8')).targets;
    const log=()=>readFile(path.join(base,'logs','tick.log'),'utf8');
    const lines=async file=>(await exists(file))?(await readFile(file,'utf8')).trim().split('\n'):[];

    tick();
    const one=git(dev,'rev-parse','HEAD');
    assert.deepEqual(await live(),{sha:one,html:'ok 1\n'},'main aus der sauberen Arbeitskopie, nicht aus dem Host-Klon');
    assert.equal((await status()).production.ok,one,'Produktion gilt als erfolgreich, obwohl der Editor-Abgleich scheitert');
    assert.equal((await status())['editor-sync'].failed,one);
    assert.deepEqual(await lines(hostUpdates),[one],'host-update.mjs läuft nach der Aktivierung mit dem aktiven Stand');
    assert.match(await log(),/WARNUNG Editor-Abgleich/);
    assert.deepEqual(await lines(lockHeld),[],'Build läuft unter astro-build.lock');
    const probe=spawnSync('sh',['-c',`exec 7>>'${lock}'; flock -n 7`]);assert.equal(probe.status,0,'Build-Sperre nach dem Lauf frei');

    tick();
    assert.deepEqual(await lines(hostUpdates),[one],'gescheiterter Abgleich wird ohne neuen Stand nicht wiederholt');
    tick({FLYINGSTARS_HOST_UPDATE:`echo "$DEPLOY_EXPECTED_MAIN" >> '${hostUpdates}'`},'--retry');
    assert.equal((await status())['editor-sync'].ok,one,'--retry holt den Abgleich nach');

    // Neuer main-Stand, der nicht baut: alter Release bleibt aktiv, kein Editor-Abgleich für den kaputten Stand.
    await writeFile(path.join(dev,'build.txt'),'fail\n');git(dev,'commit','--quiet','-am','kaputt');git(dev,'push','--quiet',origin,'main');
    tick();
    assert.deepEqual(await live(),{sha:one,html:'ok 1\n'});
    assert.equal((await status()).production.failed,git(dev,'rev-parse','HEAD'));
    assert.equal((await lines(hostUpdates)).length,2,'kein Abgleich ohne neuen aktiven Stand');

    await writeFile(path.join(dev,'build.txt'),'ok 2\n');git(dev,'commit','--quiet','-am','zwei');git(dev,'push','--quiet',origin,'main');
    tick({FLYINGSTARS_HOST_UPDATE:'true'});
    const two=git(dev,'rev-parse','HEAD');
    assert.deepEqual(await live(),{sha:two,html:'ok 2\n'});
    assert.match(await readlink(path.join(webroot,'_site','current.previous')),new RegExp(`current\\.release-${one}-`),'voriger Stand bleibt als current.previous');
    assert.equal((await status())['editor-sync'].ok,two);
    assert.equal(await readFile(path.join(hostClone,'build.txt'),'utf8'),'Entwurf, ungespeichert\n','Host-Klon unangetastet');

    // Inhaltsfreigabe aus dem Editor: er aktiviert den neuen main-Stand selbst. Kein Neubau, kein Editor-Abgleich (Neustart).
    await writeFile(path.join(dev,'build.txt'),'ok 3\n');git(dev,'commit','--quiet','-am','Inhalt');git(dev,'push','--quiet',origin,'main');
    const three=git(dev,'rev-parse','HEAD'), release=path.join(webroot,'_site',`current.release-${three}-editor`);
    await mkdir(release);await writeFile(path.join(release,'index.html'),'vom Editor\n');
    spawnSync('sh',['-c',`ln -s '${release}' '${release}.lnk' && mv -f${process.platform==='darwin'?'h':'T'} '${release}.lnk' '${path.join(webroot,'_site','current')}'`]);
    tick({FLYINGSTARS_HOST_UPDATE:`echo "$DEPLOY_EXPECTED_MAIN" >> '${hostUpdates}'`});
    assert.deepEqual(await live(),{sha:three,html:'vom Editor\n'},'vom Editor aktivierter Stand bleibt');
    assert.equal((await lines(hostUpdates)).length,2,'kein Editor-Abgleich nach einer Inhaltsfreigabe');
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('activate-release.mjs: Hardlinks für gleiche Dateien, rollierende 7-Tage-Aufbewahrung und Schutz von current/previous/active.json',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'fs-activate-')), siteDir=path.join(dir,'_site');
  const dist=path.join(dir,'dist'), target=path.join(siteDir,'current');
  const activate=(sha,extraEnv={})=>{
    const r=spawnSync(process.execPath,[path.join(kit,'activate-release.mjs'),dist,target,sha],{encoding:'utf8',env:{...process.env,...extraEnv}});
    assert.equal(r.status,0,r.stderr);
    return r.stdout.trim();
  };
  const h1='1'.repeat(40), h2='2'.repeat(40), h3='3'.repeat(40), hOld='4'.repeat(40), hActive='5'.repeat(40), hRecent='6'.repeat(40);
  try {
    await mkdir(path.join(dist,'assets'),{recursive:true});
    await writeFile(path.join(dist,'index.html'),'v1\n');
    await writeFile(path.join(dist,'.htaccess'),'# rules\n');
    await writeFile(path.join(dist,'assets','shared.bin'),'gleich-bleibender-inhalt-'.repeat(4000));

    const out1=activate(h1);
    assert.match(out1,/0 Hardlinks, 3 Kopien/);
    const rel1=await readlink(target);
    const ino1Shared=(await stat(path.join(rel1,'assets','shared.bin'))).ino;
    const ino1Index=(await stat(path.join(rel1,'index.html'))).ino;

    // Zweiter Release: shared.bin und .htaccess bleiben identisch (Hardlink), index.html ändert sich (neue Kopie).
    await writeFile(path.join(dist,'index.html'),'v2-geändert\n');
    const out2=activate(h2);
    assert.match(out2,/2 Hardlinks, 1 Kopien/);
    const rel2=await readlink(target);
    assert.equal((await stat(path.join(rel2,'assets','shared.bin'))).ino,ino1Shared,'identische Datei wird per Hardlink geteilt');
    assert.notEqual((await stat(path.join(rel2,'index.html'))).ino,ino1Index,'geänderte Datei bekommt eine eigene Kopie');
    assert.equal(await readFile(path.join(rel1,'index.html'),'utf8'),'v1\n','voriger Stand bleibt unverändert');

    // Rollierende 7-Tage-Regel: alter Stand (>7 Tage) fliegt, frischer (<7 Tage) bleibt, active.json + previous bleiben selbst wenn alt.
    const oldDate=new Date(Date.now()-10*86_400_000);
    const recentDate=new Date(Date.now()-2*86_400_000);
    const staleDir=path.join(siteDir,`current.release-${hOld}-stale`);
    const activeDir=path.join(siteDir,`current.release-${hActive}-kept`);
    const recentDir=path.join(siteDir,`current.release-${hRecent}-recent`);
    for(const d of [staleDir,activeDir,recentDir])await mkdir(d,{recursive:true});
    await utimes(staleDir,oldDate,oldDate);
    await utimes(activeDir,oldDate,oldDate);
    await utimes(recentDir,recentDate,recentDate);
    await utimes(rel2,oldDate,oldDate); // wird gleich current.previous — muss trotz Alter bleiben
    await writeFile(path.join(siteDir,'active.json'),JSON.stringify({head:hActive}));

    await writeFile(path.join(dist,'index.html'),'v3\n');
    activate(h3,{FLYINGSTARS_RELEASE_RETENTION_DAYS:'7',FLYINGSTARS_RELEASE_MAX_KEEP:'30'});

    const remaining=await readdir(siteDir);
    assert.ok(!remaining.includes(path.basename(staleDir)),'Release älter als 7 Tage ohne Schutz wird gelöscht');
    assert.ok(remaining.includes(path.basename(recentDir)),'Release jünger als 7 Tage bleibt erhalten');
    assert.ok(remaining.includes(path.basename(activeDir)),'Release aus active.json bleibt trotz Alter geschützt');
    assert.ok(remaining.includes(path.basename(rel2)),'current.previous bleibt trotz Alter geschützt');
    assert.equal(await readlink(path.join(siteDir,'current.previous')),rel2);
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('editor/server.mjs: AFE_STOP_FILE beendet den Editor geordnet über PID-Namespace-Grenzen hinweg',async()=>{
  const {installStopFileWatcher}=await import('../editor/server.mjs');
  const dir=await mkdtemp(path.join(os.tmpdir(),'fs-stopfile-'));
  const stopFile=path.join(dir,'editor.stop');
  let shutdownCalled=0, exitCode=null;
  const dispose=installStopFileWatcher(
    {shutdown:async()=>{shutdownCalled++;}},
    stopFile,
    {intervalMs:25,exit:code=>{exitCode=code;}},
  );
  try {
    await new Promise(r=>setTimeout(r,60));
    assert.equal(shutdownCalled,0,'ohne Stop-Datei läuft der Editor weiter');
    await writeFile(stopFile,'12345\n');
    await until(()=>exitCode!==null,2000);
    assert.equal(shutdownCalled,1,'shutdown() genau einmal aufgerufen');
    assert.equal(exitCode,0,'sauberer Exit 0');
    assert.equal(await exists(stopFile),false,'Stop-Datei nach Auslösung aufgeräumt');
  } finally {dispose();await rm(dir,{recursive:true,force:true});}
});

test('activate-release.mjs: Brotli-Fassungen für größere Textdateien, unveränderte aus dem vorigen Release, Fehlerseite ohne',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'fs-brotli-')), dist=path.join(dir,'dist'), target=path.join(dir,'_site','current');
  const activate=sha=>{const r=spawnSync(process.execPath,[path.join(kit,'activate-release.mjs'),dist,target,sha],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,'');return r.stdout;};
  const page=text=>`<!doctype html><title>${text}</title>${'<p>Drohnenshow</p>'.repeat(200)}`;
  try {
    await mkdir(path.join(dist,'_astro'),{recursive:true});
    await writeFile(path.join(dist,'index.html'),page('eins'));await writeFile(path.join(dist,'404.html'),page('fehlt'));
    await writeFile(path.join(dist,'.htaccess'),'# rules\n');await writeFile(path.join(dist,'klein.txt'),'kurz');
    await writeFile(path.join(dist,'_astro','app.AbCdEf12.js'),'let a=1;'.repeat(400));
    assert.match(activate('1'.repeat(40)),/2 Brotli-Fassungen neu, 0 übernommen/);
    const one=await readlink(target), js=path.join('_astro','app.AbCdEf12.js.br');
    assert.equal(brotliDecompressSync(await readFile(path.join(one,'index.html.br'))).toString(),page('eins'));
    for(const name of ['404.html.br','klein.txt.br','.htaccess.br','index.html.br.tmp'])await assert.rejects(stat(path.join(one,name)),{code:'ENOENT'},name);

    await writeFile(path.join(dist,'index.html'),page('zwei'));
    assert.match(activate('2'.repeat(40)),/1 Brotli-Fassungen neu, 1 übernommen/);
    const two=await readlink(target);
    assert.equal((await stat(path.join(two,js))).ino,(await stat(path.join(one,js))).ino);
    assert.equal(brotliDecompressSync(await readFile(path.join(two,'index.html.br'))).toString(),page('zwei'));
    assert.equal(brotliDecompressSync(await readFile(path.join(one,'index.html.br'))).toString(),page('eins'));
  } finally {await rm(dir,{recursive:true,force:true});}
});
