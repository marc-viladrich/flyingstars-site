import './test/register-browser-site.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createBrowserExtensionRegistry} from 'astro-frontend-editor/web/extensions.mjs';
import {extensions} from 'astro-frontend-editor/web/site-adapter.mjs';
import {NativeDraft} from 'astro-frontend-editor/web/native-draft.mjs';
import {createFlyingStarsAdapter} from './flyingstars-adapter.mjs';
import {sha256} from 'astro-frontend-editor/content';
const extension=(name,hooks={},extra={})=>({name,contractVersion:'1.0',hooks,...extra});

test('browser registration rejects bad versions, duplicate identities and undeclared capabilities before dispatch',()=>{
 let called=false;
 const valid=extension('fixture/valid',{navigation:()=>{called=true;}});
 for(const bad of [extension('invalid'),{...extension('fixture/bad'),contractVersion:'2.0'},extension('fixture/bad',{typo:()=>{}}),extension('fixture/bad',{navigation:true}),extension('fixture/bad',{}, {widgets:{plain:{table:true}}}),extension('fixture/bad',{}, {widgets:{'fixture/table':{render:1}}}),extension('fixture/bad',{}, {codecs:{'fixture/text':{decode:()=>''}}})])assert.throws(()=>createBrowserExtensionRegistry([valid,bad]));
 assert.throws(()=>createBrowserExtensionRegistry([valid,valid]),/Duplicate extension/);
 assert.throws(()=>createBrowserExtensionRegistry([extension('fixture/a',{}, {widgets:{'fixture/table':{table:true}}}),extension('fixture/b',{}, {widgets:{'fixture/table':{table:true}}})]),/duplicate/);
 assert.equal(called,false);
 const predicate=createBrowserExtensionRegistry([extension('fixture/a',{siteChange:()=>false}),extension('fixture/z',{siteChange:()=>true})]);assert.equal(predicate.some('siteChange'),true);
});

test('browser registry has server-equivalent resolver defaults, deterministic order, errors and recursion guards',async()=>{
 const calls=[];
 const registry=createBrowserExtensionRegistry([
  extension('fixture/z',{navigation:()=>{calls.push('z');return ['last'];}}),
  extension('fixture/a',{navigation:()=>{calls.push('a');return null;}}),
 ]);
 assert.deepEqual(registry.definitions.map(e=>e.name),['fixture/a','fixture/z']);
 assert.deepEqual(registry.first('navigation'),['last']);assert.deepEqual(calls,['a','z']);
 assert.deepEqual(registry.collect('navigation'),['last']);
 assert.equal(registry.some('isPage'),false);assert.equal(registry.first('query'),undefined);assert.deepEqual(registry.collect('normalize'),[]);
 registry.run('normalize');await registry.runAsync('restoreFrame');
 assert.throws(()=>registry.require('query'),/Required extension/);assert.throws(()=>registry.runRequired('query'),/Required extension/);assert.throws(()=>registry.first('typo'),/Unknown extension/);
 let recursive;recursive=createBrowserExtensionRegistry([extension('fixture/recursive',{navigation:()=>recursive.first('navigation')})]);
 assert.throws(()=>recursive.first('navigation'),/Recursive/);
 const badSnapshot=createBrowserExtensionRegistry([extension('fixture/snapshot',{snapshotFrame:async()=>({})})]);assert.throws(()=>badSnapshot.snapshotFrame({}),/runAsync/);
 const asyncRegistry=createBrowserExtensionRegistry([extension('fixture/async',{restoreFrame:async()=>{throw Error('restore failed');}})]);
 assert.throws(()=>asyncRegistry.first('restoreFrame'),/runAsync/);await assert.rejects(asyncRegistry.runAsync('restoreFrame'),/restore failed/);
 const stopped=createBrowserExtensionRegistry([extension('fixture/a',{normalize:()=>{throw Error('stop');}}),extension('fixture/z',{normalize:()=>assert.fail('must not run')})]);assert.throws(()=>stopped.run('normalize'),/stop/);
});

test('registered widgets/codecs are copied and frozen, and unrelated sites register without pilot imports',()=>{
 const codec={decode:s=>s,encode:s=>s,plainText:s=>s,marks:{custom:'fixture-mark'}};
 const definition=extension('bakery/cards',{createRecord:(_prefix,template,name)=>({...template,caption:name}),query:name=>name==='bakery/bakes'?{list:({records})=>records.map(r=>r.id)}:undefined},{widgets:{'bakery/grid':{choices:()=>({options:[]})}},codecs:{'bakery/short':codec}});
 const registry=createBrowserExtensionRegistry([definition]);
 codec.marks.custom='changed';definition.hooks.createRecord=()=>assert.fail('registration mutated');
 assert.equal(registry.codecs['bakery/short'].marks.custom,'fixture-mark');
 assert.throws(()=>{registry.widgets['bakery/grid'].choices=null;},TypeError);
 assert.deepEqual(registry.require('createRecord','bake/',{oven:3},'Brot'),{oven:3,caption:'Brot'});
 assert.deepEqual(registry.require('query','bakery/bakes').list({records:[{id:'bake/rye'}]}),['bake/rye']);
 assert.equal(registry.first('query','unknown'),undefined);
});

test('all frame lifecycles snapshot/restore their own state in deterministic order, with only a registry bridge',async()=>{
 const calls=[];
 const registry=createBrowserExtensionRegistry(['z','a'].map(name=>extension('fixture/'+name,{snapshotFrame:context=>({value:context[name]}),async restoreFrame(state){await Promise.resolve();calls.push([name,state.value]);},ownsTransientInput:(node,state)=>node===name&&state.value>0})));
 const snapshot=registry.snapshotFrame({a:1,z:2});assert.deepEqual(Object.keys(snapshot),['fixture/a','fixture/z']);
 await registry.restoreFrame(snapshot,{});assert.deepEqual(calls,[['a',1],['z',2]]);
 assert.equal(registry.ownsTransientInput('z',snapshot),true);assert.equal(registry.ownsTransientInput('missing',snapshot),false);
 const frame={flush:()=>[]};registry.connect({frame});assert.equal(registry.frame,frame);
 assert.throws(()=>registry.connect({frame}),/duplicate bridge/);assert.throws(()=>registry.connect({other:{}}),/Invalid/);
});

test('generic browser modules contain no pilot identities, record IDs, selectors or content-field semantics',async()=>{
 // "tone" ist seit AFE 0.6.0 ein generisches Feld jeder Auswahl-Option (x-afe.choices), "member" seit AFE 0.7.0 ein
 // generisches Feld für Listen-Eintragsnamen (x-afe.array.member); verboten bleiben die Pilot-Selektoren (data-tone, .packs, .crew, .portrait).
 const files=(await readdir(new URL('./web/',import.meta.resolve('astro-frontend-editor/package.json')))).filter(file=>/\.(?:mjs|js)$/.test(file));
 const forbidden=[/flyingstars/i,/\b(?:SPARK|HORIZON|ODYSSEY)\b/,/\b(?:packageId|featureIds|memberIds|clientIds|featureGroups|assetId|defaultAlt|altOverride|showOrb|sourceId|sourceHash)\b/,/["'](?:page|package|extra|screen|post|project|faq|client|team|media|site|translation)\//,/\^\((?:page|package|screen|post|project|faq|client|team)\|/,/data-tone|t-outline|t-caps|\.packs|\.crew|\.portrait|#cfg|data-card|cfg-field/,/["'](?:pricing|logoBar|projectGrid|postList|showreelHero|sustainability|contactForm|testimonials)["']/];
 for(const file of files){const source=await readFile(new URL('./web/'+file,import.meta.resolve('astro-frontend-editor/package.json')),'utf8');for(const pattern of forbidden)assert.doesNotMatch(source,pattern,file);}
});

test('actual browser graphs link under editor- and adapter-served URLs and startup registers exactly one instance',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const site=await createFlyingStarsAdapter(root);
 // Link the real HTTP module graph in a browser-like realm. This detects missing served modules,
 // relative URL mistakes, Node imports and missing exports without requiring a TCP listener.
 const script=`
 import {SourceTextModule,SyntheticModule,createContext} from 'node:vm';
 import {fileURLToPath} from 'node:url';
 import path from 'node:path';
 import {serveFile,EDITOR_BROWSER_MODULES,BROWSER_IMPORTS} from 'astro-frontend-editor/runtime';
 import assert from 'node:assert/strict';
 const root=${JSON.stringify(root)},files=${JSON.stringify(site.browserFiles)};
 // The editor server's three bases: package modules (allowlist) and marked from the package, site files from
 // the adapter, everything else under /editor/ from the package's web/ directory.
 const packageRoot=fileURLToPath(new URL('./',import.meta.resolve('astro-frontend-editor/package.json'))),marked=fileURLToPath(import.meta.resolve('marked'));
 for(const entry of ['/editor/editor.js','/editor/frame.js','/editor/site-adapter.mjs']){
  const window={},context=createContext({window,TextEncoder,structuredClone}),cache=new Map();
  const resolve=(specifier,parent)=>Object.hasOwn(BROWSER_IMPORTS,specifier)?new URL(BROWSER_IMPORTS[specifier],parent).href:new URL(specifier,parent).href;
  async function load(url){
   if(cache.has(url))return cache.get(url);
   const pathname=new URL(url).pathname;
   let bytes,status;
   const own=EDITOR_BROWSER_MODULES.includes(pathname);
   const base=pathname==='/editor/marked.mjs'?path.dirname(marked):own?packageRoot:files[pathname]?root:packageRoot+'web/';
   const relative=pathname==='/editor/marked.mjs'?'/'+path.basename(marked):own?pathname:files[pathname]||pathname.slice('/editor/'.length);
   try{await serveFile({writeHead(code){status=code;},end(body){bytes=body;}},base,relative);}catch(error){throw Error(url+': '+error.message);}
   assert.equal(status,200,url);
   if(pathname.endsWith('.json')){const data=JSON.parse(bytes.toString()),module=new SyntheticModule(['default'],function(){this.setExport('default',data);},{context,identifier:url});cache.set(url,module);return module;}
   const module=new SourceTextModule(bytes.toString(),{context,identifier:url,importModuleDynamically:async(specifier,parent)=>{const child=await load(resolve(specifier,parent.identifier));await link(child);await child.evaluate();return child;}});cache.set(url,module);return module;
  }
  const link=module=>module.status==='unlinked'?module.link((specifier,parent)=>{assert.ok(!specifier.startsWith('node:'),specifier);return load(resolve(specifier,parent.identifier));}):undefined;
  const module=await load('http://fixture.invalid'+entry);
  await link(module);
  const registration=cache.get('http://fixture.invalid/editor/site-adapter.mjs');
  await registration.evaluate();
  assert.equal(window.afeExtensions,registration.namespace.extensions);
  assert.deepEqual(Object.keys(window),['afeExtensions']);
  assert.ok(window.afeExtensions.widgets['flyingstars/image']);
  assert.ok(window.afeExtensions.codecs['flyingstars/design-plain']);
 }
 `;
 execFileSync(process.execPath,['--experimental-vm-modules','--input-type=module'],{input:script,cwd:root,stdio:['pipe','pipe','pipe']});
});

test('locale synchronization and edits share one undo operation in the real draft',async()=>{const {seedTranslation}=await import('../src/i18n/transaction.mjs');const {z}=await import('zod');const {fieldPolicy}=await import('../src/i18n/field-policy.mjs');const model=z.object({sections:z.array(z.object({_key:fieldPolicy(z.string(),'shared'),type:fieldPolicy(z.string(),'shared'),headline:fieldPolicy(z.string(),'translatable')}))});const draft=new NativeDraft();draft.reset([{id:'page/test',data:{sections:[{_key:'key_first',type:'hero',headline:'Hallo'},{_key:'key_second',type:'cta',headline:'Welt'}]}},{id:'page/en/test',data:{sections:[{_key:'key_first',type:'hero',headline:'Hello'},{_key:'key_second',type:'cta',headline:'World'}]}}]);const before=draft.get('page/test').data;draft.group(()=>{const next={sections:[...before.sections].reverse()};draft.set('page/test',[],next);draft.set('page/en/test',[],seedTranslation(model,next,draft.get('page/en/test').data));});assert.equal(draft.get('page/en/test').data.sections[0].headline,'World');assert.equal(draft.history.length,1);draft.undo();assert.equal(draft.size,0);});

test('Async review and media resolution await completion and propagate cancellation without changing the draft',async()=>{
 const calls=[],draft={text:'Unsaved'};
 const registry=createBrowserExtensionRegistry([extension('fixture/a',{beforeSave:async({draft})=>{await Promise.resolve();calls.push(draft.text);},selectedMedia:async()=>{await Promise.resolve();return {src:'/assets/confirmed.png'};}})]);
 await registry.runAsync('beforeSave',{draft});assert.deepEqual(calls,['Unsaved']);assert.deepEqual(await registry.firstAsync('selectedMedia'),{src:'/assets/confirmed.png'});
 const cancelled=createBrowserExtensionRegistry([extension('fixture/cancel',{beforeSave:async()=>{throw Error('Review cancelled');}})]);
 await assert.rejects(cancelled.runAsync('beforeSave',{draft}),/Review cancelled/);assert.equal(draft.text,'Unsaved');
});
