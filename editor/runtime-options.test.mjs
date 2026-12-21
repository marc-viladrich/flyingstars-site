import test from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {environmentNames,NativeStore,git,NativePublisher,createTranslationCore,translationProvider} from 'astro-frontend-editor/runtime';
import {resolveRuntimeOptions,startNativeServers} from './server.mjs';
import {createFlyingStarsAdapter,compatibility} from './flyingstars-adapter.mjs';
import {manageAccounts} from './manage-accounts.mjs';
import {BUILD_PAIR_TIMEOUT,i18nFixture} from './i18n-test-fixture.mjs';
// Accounts in the private state of a test, created through the FlyingStars launcher like an operator would.
const addAccount=(state,name,secret)=>manageAccounts(['add','tester','--name',name,'--email','tester@example.invalid'],{runtime:resolveRuntimeOptions({env:{},args:['--site-root',siteRoot,'--state-dir',state]}),password:async()=>secret,print:()=>{}});

const run=promisify(execFile),siteRoot=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
async function temporary(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'afe-options-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));return dir;}

// FlyingStars launcher semantics. The generic resolution rules are tested in the astro-frontend-editor package.
test('The launcher edits the installed site by default, independent of cwd (node relaunch/server.mjs from the project folder)',()=>{
 const options=resolveRuntimeOptions({cwd:'/tmp',env:{},args:['--state-dir','private-state']});
 assert.equal(options.siteRoot,siteRoot);assert.equal(options.stateDir,'/tmp/private-state');
 assert.equal(resolveRuntimeOptions({cwd:'/tmp/site',env:{}}).siteRoot,siteRoot);
 assert.equal(resolveRuntimeOptions({cwd:'/tmp/site',env:{}}).stateDir,path.dirname(siteRoot));
 assert.equal(resolveRuntimeOptions({cwd:'/tmp',env:{AFE_SITE_ROOT:'/srv/clone'}}).siteRoot,'/srv/clone');
 assert.ok(Object.isFrozen(resolveRuntimeOptions({env:{}})));
});

test('Existing FlyingStars state keeps its names: locks, lease, rebase/deploy worktrees, session cookie, tool commands',()=>{
 const options=resolveRuntimeOptions({env:{}});
 assert.deepEqual(options.git.files,{operationLock:'flyingstars-operation.lock',draftLease:'flyingstars-draft-lease',rebasePrefix:'flyingstars-rebase-',deployPrefix:'flyingstars-deploy-'});
 assert.equal(options.auth.cookieName,'fs_editor');assert.equal(options.auth.file,path.join(path.dirname(siteRoot),'runtime-private/editor-accounts.json'));
 assert.equal(options.commands.accounts,'node editor/manage-accounts.mjs');assert.equal(options.commands.migrate,'node editor/migrate.mjs');
});

test('Every deprecated FlyingStars environment alias resolves identically; AFE names and CLI take precedence',()=>{
 const samples={siteRoot:'/tmp/site',stateDir:'/tmp/state',publicWebroot:'/tmp/www',editorOrigin:'https://editor.example.org',canonicalOrigin:'https://example.org',port:'6123',publicPort:'6124',preview:'0',previewOnlyRoutes:'off',previewPort:'6125',remote:'origin',draftBranch:'editor/draft',publishedBranch:'release',uploadRemote:'github',liveUrl:'https://live.example.org',auth:'on',accounts:'/tmp/accounts.json',sessionSecret:'x'.repeat(32),translationProvider:'fake',translationUrl:'https://translate.example.org',translationKey:'key',translationBudget:'1200',deeplKey:'deepl',translationEmail:'mail@example.org',offlineMedia:'1',mediaHost:'media.example.org',siteAdapter:'/tmp/adapter.mjs'};
 const names=environmentNames(compatibility);
 // The aliases this host and Marc's machine use.
 for(const [key,name] of [['stateDir','FLYINGSTARS_STATE_DIR'],['remote','FLYINGSTARS_GIT_REMOTE'],['offlineMedia','FLYINGSTARS_OFFLINE_MEDIA'],['publicWebroot','FLYINGSTARS_PUBLIC_WEBROOT'],['editorOrigin','EDITOR_ORIGIN'],['port','RELAUNCH_PORT'],['port','PORT'],['publicPort','RELAUNCH_PUBLIC_PORT'],['preview','RELAUNCH_PREVIEW'],['auth','EDITOR_AUTH'],['translationProvider','EDITOR_TRANSLATION_PROVIDER'],['translationUrl','EDITOR_TRANSLATION_URL'],['translationKey','EDITOR_TRANSLATION_KEY'],['translationBudget','EDITOR_TRANSLATION_BUDGET'],['canonicalOrigin','SITE_URL'],['deeplKey','DEEPL_API_KEY'],['newPassword','EDITOR_NEW_PASSWORD']])assert.ok(names[key].includes(name),name);
 for(const[key,list]of Object.entries(names))if(key!=='newPassword')for(const name of list){
  const canonical=resolveRuntimeOptions({cwd:'/tmp',env:{[list[0]]:samples[key]}});
  const {processEnv:actualEnv,...actual}=resolveRuntimeOptions({cwd:'/tmp',env:{[name]:samples[key]}});
  const {processEnv:expectedEnv,...expected}=canonical;assert.deepEqual(actual,expected,name);
 }
 const options=resolveRuntimeOptions({env:{AFE_STATE_DIR:'/tmp/generic',FLYINGSTARS_STATE_DIR:'/tmp/legacy',AFE_PORT:'6200',PORT:'6201',RELAUNCH_PORT:'6202'},args:['--state-dir=/tmp/cli','--port','6203']});
 assert.equal(options.stateDir,'/tmp/cli');assert.equal(options.port,6203);
 assert.equal(resolveRuntimeOptions({env:{AFE_GIT_REMOTE:'',FLYINGSTARS_GIT_REMOTE:'origin'}}).git.remote,'');
});

test('Resolved settings are snapshots; the offline media switch reaches the build as FLYINGSTARS_OFFLINE_MEDIA',()=>{
 const env={EDITOR_TRANSLATION_PROVIDER:'fake',FLYINGSTARS_OFFLINE_MEDIA:'1'};
 const options=resolveRuntimeOptions({env});env.EDITOR_TRANSLATION_PROVIDER='none';env.FLYINGSTARS_OFFLINE_MEDIA='0';
 assert.equal(options.translation.provider,'fake');assert.equal(options.buildEnv.FLYINGSTARS_OFFLINE_MEDIA,'1');
 assert.equal(resolveRuntimeOptions({env:{AFE_OFFLINE_MEDIA:'1'}}).buildEnv.FLYINGSTARS_OFFLINE_MEDIA,'1');
});

test('Messages name the FlyingStars variables too',async t=>{
 const root=await temporary(t),source=path.join(root,'source');
 await assert.rejects(startNativeServers({options:resolveRuntimeOptions({env:{},values:{siteRoot:source,stateDir:path.join(source,'private')}})}),/AFE_STATE_DIR \(FLYINGSTARS_STATE_DIR\) muss außerhalb des Repository-Klons liegen/);
});

test('Generic services contain no direct or dynamic site schema/lib imports',async()=>{
 const modules=['native-store','native-builder','native-publisher','preview/workspace','preview/proof','preview/live-driver','preview/static-driver','preview/service','git-sync','auth','native-media','media-upload','native-translation','translation-core','translation-providers'];
 const pkg=new URL('./src/runtime/',import.meta.resolve('astro-frontend-editor/package.json'));
 for(const name of modules){const text=await fs.readFile(new URL(name+'.mjs',pkg),'utf8');assert.doesNotMatch(text,/src\/(?:schemas|lib)(?:\/|['"])/,name);}
 const adapter=await fs.readFile(new URL('./flyingstars-adapter.mjs',import.meta.url),'utf8');
 assert.match(adapter,/src\/schemas\//);assert.match(adapter,/src\/i18n\/ui/);
});

test('Injected adapter controls routes and translation fields; custom branches reach store, publisher and sync',async t=>{
 const root=await temporary(t),source=path.join(root,'site');
 await git(siteRoot,['clone','--quiet','--no-hardlinks',siteRoot,source]);
 await git(source,['checkout','-B','editor/proposal']);await git(source,['branch','-f','release/live','HEAD']);
 await fs.symlink(await fs.realpath(path.join(siteRoot,'node_modules')),path.join(source,'node_modules'));
 const runtime=resolveRuntimeOptions({env:{PATH:process.env.PATH},values:{siteRoot:source,stateDir:path.join(root,'state'),draftBranch:'editor/proposal',publishedBranch:'release/live',remote:false}});
 const site={...await createFlyingStarsAdapter(source),recordRoute:()=>'/injected/',translatableFields:()=>[]};
 site.extensions=(await import('astro-frontend-editor/runtime/extensions')).createExtensionRegistry([{name:'aaa/injected',contractVersion:'1.0',hooks:{route:()=>'/injected/'}},...site.extensions.definitions]);
 const store=await new NativeStore(source,{runtime,site}).init();t.after(()=>store.sync.close());
 assert.equal(store.sync.draftBranch,'editor/proposal');
 const state=await store.state();assert.ok(state.records.every(record=>record.route==='/injected/'));
 assert.equal(createTranslationCore(site).plan({records:state.records,locale:'en',memory:{entries:{}}}).jobs.length,0);
 const publisher=new NativePublisher(store,{origin:'https://example.org'});
 assert.equal((await publisher.review()).publishedHead,await git(source,['rev-parse','release/live']));
 const pushes=[];store.sync.remote='test-remote';store.sync.git=async(_root,args)=>pushes.push(args);
 await store.sync.flush();assert.equal(pushes[0].at(-1),(await store.head())+':refs/heads/editor/proposal');
 const provider=translationProvider('deepl',{key:'test:fx',fetcher:async(url,request)=>{assert.equal(url,'https://api-free.deepl.com/v2/translate');assert.equal(request.headers.Authorization,'DeepL-Auth-Key test:fx');return{ok:true,json:async()=>({translations:[{text:'Hello'}]})};}});
 assert.deepEqual((await provider.translate({source:'de',target:'en',texts:['Hallo']})).texts,['Hello']);
});

async function freePort(){const server=net.createServer();await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});const port=server.address().port;await new Promise(resolve=>server.close(resolve));return port;}

test('Real CLI from /tmp builds WORKTREE and serves authenticated /editor/ with isolated private state', {timeout:BUILD_PAIR_TIMEOUT+30_000},async t=>{
 const root=await temporary(t),state=path.join(root,'state');
 const isolated=await i18nFixture(t),siteRoot=isolated.source,draftBranch='content/draft';isolated.store.sync.close();
 const password='Listener-Test äöü';
 await addAccount(state,'Listener Test',password);
 let port;try{port=await freePort();}catch(error){if(error.code==='EPERM'||error.code==='EACCES'){t.skip('Sandbox verweigert Loopback-Listener mit '+error.code+'; realer Socket-Nachweis ausstehend.');return;}throw error;}let publicPort=await freePort();while(publicPort===port)publicPort=await freePort();
 const origin='http://127.0.0.1:'+port;
 // Deliberately no inherited AFE_*, EDITOR_* or FLYINGSTARS_* settings.
 const env=Object.fromEntries(['PATH','HOME','TMPDIR','LANG'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
 const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url)),
  '--site-root',siteRoot,'--state-dir',state,'--port',String(port),'--public-port',String(publicPort),
  '--auth','on','--preview','off','--git-remote','off','--draft-branch',draftBranch,'--published-branch','main','--offline-media','1'],{cwd:os.tmpdir(),env,stdio:['ignore','pipe','pipe']});
 let output = '';
 const ready = new Promise(resolve => {
  child.stdout.on('data', bytes => {
   output += bytes;
   if (output.includes('(listening on ')) resolve();
  });
 });
 child.stderr.on('data', bytes => {output += bytes;});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await once(child,'exit');}});
 const exited=once(child,'exit').then(([code, signal])=>{throw Error('CLI exited '+(code ?? signal)+': '+output);});
 let readyTimer;
 const deadline = new Promise((_, reject) => {
  readyTimer = setTimeout(() => reject(Error('Listener timeout: '+output)), BUILD_PAIR_TIMEOUT);
 });
 try {await Promise.race([exited, ready, deadline]);}
 finally {clearTimeout(readyTimer);}
 const denied=await fetch(origin+'/editor/',{redirect:'manual'});assert.equal(denied.status,302);assert.match(denied.headers.get('location'),/^\/editor\/login/);
 const login=await fetch(origin+'/editor/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({username:'tester',password})});
 assert.equal(login.status,200);const cookie=login.headers.getSetCookie().find(value=>value.startsWith('fs_editor=')).split(';')[0];
 const page=await fetch(origin+'/editor/',{headers:{cookie}});assert.equal(page.status,200);assert.match(await page.text(),/editor\.js/);
 for(const route of ['/browser-site.mjs','/design/browser-site.mjs','/design/inline.mjs'])assert.equal((await fetch(origin+route,{headers:{cookie}})).status,200);
 const response=await fetch(origin+'/editor/api/state',{headers:{cookie}});assert.equal(response.status,200);assert.ok((await response.json()).records.length>0);
 assert.ok(JSON.parse(await fs.readFile(path.join(state,'runtime/active.json'),'utf8')).head);
 assert.ok(JSON.parse(await fs.readFile(path.join(state,'runtime-public/active.json'),'utf8')).head);
 assert.equal((await fetch('http://127.0.0.1:'+publicPort+'/')).status,200);
 child.kill('SIGTERM');await once(child,'exit');
 const bad=path.join(siteRoot,'src/private-must-not-exist');
 await assert.rejects(run(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url)),'--site-root',siteRoot,'--state-dir',bad,'--port',String(port)],{cwd:os.tmpdir(),env}),error=>error.code===1&&/außerhalb des Repository-Klons/.test(error.stderr));
 await assert.rejects(fs.access(bad));
});

test('Composition from /tmp initializes both builds and authenticated editor handlers without sockets', {timeout:BUILD_PAIR_TIMEOUT+30_000},async t=>{
 const root=await temporary(t),state=path.join(root,'state');
 const isolated=await i18nFixture(t),siteRoot=isolated.source,draftBranch='content/draft';isolated.store.sync.close();
 const password='Handler-Test äöü';
 await addAccount(state,'Handler Test',password);
 const script=`
 import assert from 'node:assert/strict';
 import {startNativeServers,resolveRuntimeOptions} from ${JSON.stringify(new URL('./server.mjs',import.meta.url).href)};
 import {handlerRequest} from ${JSON.stringify(new URL('./deploy/handler-smoke.mjs',import.meta.url).href)};
 const options=resolveRuntimeOptions({args:process.argv.slice(1),authDefault:true});
 const app=await startNativeServers({options,listen:false});
 try {
  const denied=await handlerRequest(app.editor,app.origin,'/editor/');assert.equal(denied.status,302);
  const login=await app.auth.action('login',{username:'tester',password:${JSON.stringify(password)}},{headers:{origin:app.origin},socket:{remoteAddress:'127.0.0.1'}});
  assert.equal(login.status,200);const headers={cookie:login.cookies.find(value=>value.startsWith('fs_editor=')).split(';')[0]};
  const page=await handlerRequest(app.editor,app.origin,'/editor/',headers);assert.equal(page.status,200);assert.match(page.body,/editor\\.js/);
  for(const route of ['/editor/api/state','/browser-site.mjs','/design/browser-site.mjs','/design/inline.mjs'])assert.equal((await handlerRequest(app.editor,app.origin,route,headers)).status,200);
  assert.ok(app.builder.current.head);assert.ok(app.publisher.builder.current.head);
  console.log('Authenticated /editor/ and source services from '+process.cwd()+'; both builds active.');
 } finally {app.store.sync.close();app.editor.close();app.publicServer.close();}
 `;
 const env=Object.fromEntries(['PATH','HOME','TMPDIR','LANG'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
 const result=await run(process.execPath,['--input-type=module','--eval',script,'--',
  '--site-root',siteRoot,'--state-dir',state,'--auth','on','--preview','off','--git-remote','off','--draft-branch',draftBranch,'--published-branch','main','--offline-media','1'],{cwd:os.tmpdir(),env,timeout:BUILD_PAIR_TIMEOUT,maxBuffer:1000000});
 assert.match(result.stdout,/Authenticated \/editor\//);
});

test('Deploy smoke reads a detached candidate under the old and new hooks and rejects an incorrect pin',async t=>{
 const {root,source,store}=await i18nFixture(t);
 store.sync.close();
 const previous=await git(source,['rev-parse','HEAD']);
 await git(source,['checkout','--detach','--quiet']);
 await git(source,['-c','user.name=Fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','-qm','Candidate','--allow-empty']);
 const head=await git(source,['rev-parse','HEAD']);
 assert.notEqual(head,previous);
 const refs=()=>git(source,['show-ref','--heads']);
 const before=await refs();
 const smoke=extra=>run(process.execPath,[path.join(source,'editor/deploy/handler-smoke.mjs'),source,path.join(root,'state')],{
  cwd:os.tmpdir(),env:{PATH:process.env.PATH,AFE_DRAFT_BRANCH:'content/draft',AFE_PUBLISHED_BRANCH:'main',...extra},timeout:30_000,
 });
 await smoke({});
 await smoke({AFE_DEPLOY_SMOKE:'1',AFE_DEPLOY_SMOKE_HEAD:head});
 await assert.rejects(smoke({AFE_DEPLOY_SMOKE:'1',AFE_DEPLOY_SMOKE_HEAD:previous}),e=>/AFE_SMOKE_HEAD_MISMATCH/.test(e.stderr));
 assert.equal(await refs(),before);
});
