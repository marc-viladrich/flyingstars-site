// Branch-Previews auf Hetzner: eindeutige Preview-Namen (deploy/hetzner/kit/preview-slug.sh) und der Lebenszyklus in
// preview-host.sh (Sperre, Umschalten, alte Namen desselben Branches, abgebrochene Uploads). Der Lebenszyklus braucht
// flock (Linux, wie auf dem Host und in Actions); ohne flock wird er übersprungen.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import {mkdtemp,mkdir,writeFile,readFile,readdir,readlink,rm,symlink,access,chmod} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const kit=fileURLToPath(new URL('../deploy/hetzner/kit/',import.meta.url));
const slug=branch=>{const r=spawnSync('sh',[path.join(kit,'preview-slug.sh'),branch],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
const VALID=/^[a-z0-9][a-z0-9-]{0,62}$/;

test('Preview-Namen sind gültig und je Branch eindeutig',()=>{
  const long='feature/'+'x'.repeat(70);
  const branches=['hetzner-pipeline','hetzner/pipeline','Hetzner/Pipeline','release/launch-2026-12','release-launch-2026-12',
    long,long+'-2','none','feat/a_b','feat/a-b','---',''+'a'.repeat(63),'a'.repeat(64)];
  const slugs=branches.map(slug);
  for(const [i,s] of slugs.entries()){assert.match(s,VALID,branches[i]);assert.notEqual(s,'none');}
  assert.equal(new Set(slugs).size,slugs.length,JSON.stringify(slugs));
  assert.equal(slug('hetzner-pipeline'),'hetzner-pipeline','gültige Namen bleiben lesbar');
  assert.match(slug('release/launch-2026-12'),/^release-launch-2026-12-[0-9a-f]{8}$/);
  assert.equal(slug('release/launch-2026-12'),slug('release/launch-2026-12'),'deterministisch');
});

const hasFlock=spawnSync('sh',['-c','command -v flock'],{encoding:'utf8'}).status===0;

test('preview-host.sh: Umschalten unter Sperre, alter Name desselben Branches und abgebrochene Uploads werden entfernt',{skip:hasFlock?false:'flock fehlt (nur Linux)'},async()=>{
  const home=await mkdtemp(path.join(os.tmpdir(),'fs-preview-host-')), root=path.join(home,'public_html','_previews');
  try {
    await mkdir(path.join(root,'.r'),{recursive:true});await mkdir(path.join(root,'.meta'));
    const env={...process.env,HOME:home,FLYINGSTARS_WEBROOT:path.join(home,'public_html'),FLYINGSTARS_PREVIEWS_ROOT:root};
    const run=(...args)=>{const r=spawnSync('sh',[path.join(kit,'preview-host.sh'),...args],{encoding:'utf8',env});assert.equal(r.status,0,r.stderr+r.stdout);return r;};
    // Preview nach altem Schema (gleicher Branch) und ein abgebrochener, alter Upload eines anderen Branches.
    await mkdir(path.join(root,'.r','release-launch-2026-12-1-1'));await writeFile(path.join(root,'.r','release-launch-2026-12-1-1','index.html'),'alt');
    await symlink('.r/release-launch-2026-12-1-1',path.join(root,'release-launch-2026-12'));
    await writeFile(path.join(root,'.meta','release-launch-2026-12.txt'),'branch=release/launch-2026-12\nsha=1\ndate=x\npr=\n');
    const stale=path.join(root,'.r','other-2-2');await mkdir(stale);
    spawnSync('touch',['-t','202001010000',stale]);
    const fresh=path.join(root,'.r','other-3-3');await mkdir(fresh);

    const name=slug('release/launch-2026-12');
    const plan=run('prepare',name).stdout;
    const incoming=/^INCOMING=(.+)$/m.exec(plan)[1];
    await assert.rejects(access(stale),'alter abgebrochener Upload entfernt');
    await access(fresh);
    await writeFile(path.join(incoming,'index.html'),'neu');await writeFile(path.join(incoming,'.htaccess'),'');
    run('activate',name,incoming,'release/launch-2026-12','abcdef0123');
    assert.equal(await readlink(path.join(root,name)),'.r/'+path.basename(incoming));
    await assert.rejects(access(path.join(root,'release-launch-2026-12')),'alter Name entfernt');
    await assert.rejects(access(path.join(root,'.r','release-launch-2026-12-1-1')));
    const index=await readFile(path.join(root,'index.html'),'utf8');
    assert.match(index,new RegExp(`__branch/${name}/`));assert.doesNotMatch(index,/__branch\/release-launch-2026-12\//);
    run('remove',name,'release/launch-2026-12');
    assert.deepEqual((await readdir(root)).filter(f=>!f.startsWith('.')).sort(),['index.html']);
    assert.match(await readFile(path.join(root,'index.html'),'utf8'),/Keine Previews/);
  } finally {await rm(home,{recursive:true,force:true});}
});

// Übersicht mit ?pfad=… (Router leitet Aufrufe ohne gültiges Cookie dorthin): die Branch-Links führen direkt auf die
// angefragte Seite, unsichere Werte lassen die Links unverändert. Die Sperre spielt für den Inhalt keine Rolle, ohne
// flock läuft index deshalb mit einem Ersatz, der sofort zurückkehrt.
test('preview-host.sh index: Branch-Links übernehmen den angefragten Pfad, nur sichere relative Pfade',async()=>{
  const home=await mkdtemp(path.join(os.tmpdir(),'fs-preview-index-')), root=path.join(home,'public_html','_previews');
  try {
    await mkdir(path.join(root,'.r','demo-1'),{recursive:true});await mkdir(path.join(root,'.meta'));
    await writeFile(path.join(root,'.r','demo-1','index.html'),'x');await symlink('.r/demo-1',path.join(root,'demo'));
    await writeFile(path.join(root,'.meta','demo.txt'),'branch=feat/<demo>\nsha=abcdef0123\ndate=08.12.2026 10:00\npr=7\n');
    let PATH=process.env.PATH;
    if(!hasFlock){await mkdir(path.join(home,'bin'));await writeFile(path.join(home,'bin','flock'),'#!/bin/sh\nexit 0\n');await chmod(path.join(home,'bin','flock'),0o755);PATH=path.join(home,'bin')+':'+PATH;}
    const env={...process.env,PATH,HOME:home,FLYINGSTARS_WEBROOT:path.join(home,'public_html'),FLYINGSTARS_PREVIEWS_ROOT:root};
    const r=spawnSync('sh',[path.join(kit,'preview-host.sh'),'index'],{encoding:'utf8',env});assert.equal(r.status,0,r.stderr);
    const html=await readFile(path.join(root,'index.html'),'utf8');
    assert.match(html,/<a data-branch href="__branch\/demo\/">feat\/&lt;demo&gt;<\/a>/);
    const script=/<script>([\s\S]*?)<\/script>/.exec(html)[1];
    const run=search=>{
      const link={href:'__branch/demo/',getAttribute(){return this.href;},setAttribute(_,v){this.href=v;}};
      const box={hidden:true,code:{textContent:''},querySelector(){return this.code;}};
      const document={getElementById:()=>box,querySelectorAll:()=>[link]};
      vm.runInNewContext(script,{document,location:{search},URLSearchParams});
      return {href:link.href,shown:!box.hidden,text:box.code.textContent};
    };
    assert.deepEqual(run(''),{href:'__branch/demo/',shown:false,text:''});
    assert.deepEqual(run('?pfad=/kontakt/'),{href:'__branch/demo/kontakt/',shown:true,text:'/kontakt/'});
    // So schreibt der Router Pfad und Query hinein (B, BNE=/-._~).
    assert.equal(run('?pfad=/en/x/?src%3da%26b%3dc%2520d').href,'__branch/demo/en/x/?src=a&b=c%20d');
    assert.equal(run('?pfad=/%c3%bcber/').href,'__branch/demo/über/');
    for(const evil of ['?pfad=//evil.com','?pfad=https://evil.com','?pfad=/\\evil.com','?pfad=%5C%5Cevil.com','?pfad=javascript:alert(1)','?pfad=/a%0Ab','?pfad=evil.com','?pfad=/'])
      assert.deepEqual(run(evil),{href:'__branch/demo/',shown:false,text:''},evil);
    // Kein release/*-Branch: kein Standard. Mit einem: _standard zeigt auf ihn, die Übersicht nennt ihn.
    await assert.rejects(readlink(path.join(root,'_standard')));
    await mkdir(path.join(root,'.r','rel-1'));await writeFile(path.join(root,'.r','rel-1','index.html'),'x');await symlink('.r/rel-1',path.join(root,'rel'));
    await writeFile(path.join(root,'.meta','rel.txt'),'branch=release/x\nsha=1\ndate=x\npr=\n');
    const index=extra=>{const r=spawnSync('sh',[path.join(kit,'preview-host.sh'),'index'],{encoding:'utf8',env:{...env,...extra}});assert.equal(r.status,0,r.stderr);};
    index();
    assert.equal(await readlink(path.join(root,'_standard')),'rel');
    assert.match(await readFile(path.join(root,'index.html'),'utf8'),/Ohne Auswahl zeigt die Domain <b>release\/x<\/b>/);
    // Ausdrücklich gewählter Branch hat Vorrang; einer ohne Preview führt zu keinem Standard.
    index({FLYINGSTARS_PREVIEW_DEFAULT:'feat/<demo>'});assert.equal(await readlink(path.join(root,'_standard')),'demo');
    index({FLYINGSTARS_PREVIEW_DEFAULT:'feat/weg'});await assert.rejects(readlink(path.join(root,'_standard')));
  } finally {await rm(home,{recursive:true,force:true});}
});
