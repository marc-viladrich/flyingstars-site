import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {z} from 'zod';
import {sectionMedia,HOME_SHOT_IDS} from '../src/lib/section-media.mjs';
import {HOME_REEL} from '../src/scripts/himmel/home-reel.js';
import {buttonClass,BUTTON_VARIANTS} from '../src/lib/button-variant.mjs';
import {logoDisplay} from '../src/lib/logo-display.mjs';
import {createContentSources,sourceParsers} from '../src/i18n/content-sources.mjs';
import {localeTransactions} from './design/locale-transactions.mjs';
import {fieldPolicy} from '../src/i18n/field-policy.mjs';

test('mode switches preserve selections and only expose the active media',async()=>{
 const site=await createContentSources(process.cwd()), {schema,file}=site.sourceFor('page/index');
 const page=sourceParsers.yaml(readFileSync(file,'utf8'));
 const media=page.sections.find(s=>s.id==='warum-drohnen');
 assert.equal(media.mediaMode,'reel');
 assert.deepEqual(sectionMedia(media).order,Object.keys(HOME_REEL));
 assert.deepEqual(HOME_SHOT_IDS,Object.keys(HOME_REEL));
 Object.assign(media,{gallery:'indoor',mediaSide:'left',reel:{order:['gt','logo']}});
 for(const mode of ['gallery','none','reel']){
  media.mediaMode=mode;
  const parsed=schema.parse(page).sections.find(s=>s.id===media.id);
  const resolved=sectionMedia(parsed);
  assert.deepEqual(parsed.reel.order,['gt','logo']);
  assert.equal(resolved.mode,mode);assert.equal(resolved.side,'left');
  assert.equal(resolved.gallery,mode==='gallery'?'indoor':undefined);
  assert.deepEqual(resolved.order,mode==='reel'?['gt','logo']:undefined);
 }
 media.reel.order=['unknown'];assert.equal(schema.safeParse(page).success,false);
 media.reel.order=[];assert.equal(schema.safeParse(page).success,false);
 assert.equal(sectionMedia({image:{src:'a'}}).mode,'image');
 assert.equal(sectionMedia({image:{src:'a'},gallery:'indoor'}).mode,'gallery');
 assert.equal(sectionMedia({mediaMode:'none',image:{src:'a'}}).image,undefined);
});
test('existing button defaults are retained and each explicit style is distinct',()=>{
 assert.equal(buttonClass({},'legacy'),'legacy');
 assert.deepEqual(BUTTON_VARIANTS.map(variant=>buttonClass({variant})),['btn primary','btn secondary','btn outline','link']);
 for(const path of ['sections/FlightHero','landing/LandingHero']){
  const source=readFileSync('src/components/'+path+'.astro','utf8');
  assert.match(source,/class="lead" data-afe-source=\{m.on \? text : undefined\}/);
  assert.match(source,/tel \? <a [^>]+m.panel\(\['secondary','href'\]\)[^>]+><Icon name="phone"[^>]+\/>.*?m.text\(\['secondary','label'\]\)/);
 }
 // Chromium draws no text-stroke inside ::selection, so global.css keeps .o hollow natively while AFE frame.js injects the Safari/WebKit-only ::selection rule.
 assert.match(readFileSync('src/styles/global.css','utf8'),/\.o\s*\{\s*-webkit-text-fill-color: transparent; -webkit-text-stroke:/);
 assert.doesNotMatch(readFileSync('src/styles/global.css','utf8'),/\.o::selection/);
});
test('Amazon and McKinsey use intrinsic SVG dimensions, fallbacks have reasons',async()=>{
 for(const [name,width,height] of [['amazon',603,182],['mckinsey',360,45]]){
  const {logo:{src}}=JSON.parse(readFileSync('src/content/customers/'+name+'.json','utf8'));
  assert.deepEqual(await logoDisplay(src),{display:'logo',asset:{src,width,height}});
 }
 const missing=await logoDisplay('/brand/logos/no-such-logo.svg');
 assert.equal(missing.display,'unavailable');assert.ok(missing.reason);
 const text=await logoDisplay('/unused.svg',{cleared:false});assert.equal(text.display,'text');assert.ok(text.reason);
});
test('preview reads its supplied head and null overlays stay deleted',()=>{
 const schema=z.object({amount:fieldPolicy(z.number(),'shared')});
 const {previewFiles}=localeTransactions('/no-disk-access',()=>({schema,format:'yaml'}));
 const de='src/content/pages/home.yaml',en='src/content/pages/en/home.yaml';
 const readView=new Map([[de,'amount: 1'],[en,'amount: 1']]);
 const options={driver:'live',route:'/en/',readView};
 const extra=previewFiles({...options,files:new Map([[de,'amount: 3']])});
 assert.equal(extra[0][0],en);assert.equal(sourceParsers.yaml(extra[0][1]).amount,3);
 assert.deepEqual(previewFiles({...options,files:new Map([[de,null]])}),[]);
 assert.throws(()=>previewFiles({...options,files:new Map([[en,null]])}),/Sprachfassung fehlt/);
});

test('inspector reads the SSR eligibility verdict across frame boundaries',async()=>{
 const {logoStatus,presentPreview}=await import('./extensions/flyingstars/web/preview.mjs');
 const status={src:'/a.svg',display:'unavailable',reason:'nicht lesbar'};
 const frame={querySelectorAll:()=>[{dataset:{logoStatus:JSON.stringify([status])}}]};
 assert.deepEqual(logoStatus(status.src,{getElementById:()=>({contentDocument:frame})}),{display:'unavailable',reason:status.reason});
 const calls=[];
 const document={querySelectorAll:()=>[{}],defaultView:{flyingStarsPosters:async context=>calls.push(context.snapshotId)}};
 assert.equal(await presentPreview({document,mode:'edit',snapshotId:'a'}),'ready');
 assert.equal(await presentPreview({document,mode:'preview',snapshotId:'b'}),'ready');
 assert.deepEqual(calls,['a']);
 assert.equal(await presentPreview({document:{...document,defaultView:{}},mode:'edit'}),'document');
});

test('reel space and motion belong only to an active section in all locales',()=>{
 const css=readFileSync('src/styles/himmel.css','utf8');
 const component=readFileSync('src/components/sections/TextMedia.astro','utf8');
 const sky=readFileSync('src/scripts/himmel/schwarm.ts','utf8');
 assert.match(component,/data-reel-order=\{reel \? order\.join\(','\) : undefined\}/);
 assert.match(component,/\{reel && <div class="tm-stage"/);
 assert.match(sky,/querySelectorAll<HTMLElement>\('\[data-reel-order\]'\)/);
 assert.match(sky,/slot\.host\.dataset\.reelOrder\?\.split\(','\)/);
 assert.doesNotMatch(css,/#warum-drohnen::after/);
 const rules=[...css.matchAll(/html\.stages \.text-media\.has-reel \.tm-stage \{([^}]+)\}/g)].map(m=>m[1]).join(' ');
 assert.match(rules,/min-width: 0;/);assert.match(rules,/aspect-ratio: 3 \/ 2;/);
 assert.doesNotMatch(rules,/(^|[ ;])height:/);
 assert.match(css,/\.has-reel\.media-left \{ grid-template-areas: 'stage copy'/);
 for(const dir of ['','en/','nl/']){
  const page=sourceParsers.yaml(readFileSync('src/content/pages/'+dir+'index.yaml','utf8'));
  const reels=page.sections.filter(s=>s.type==='textMedia'&&sectionMedia(s).mode==='reel');
  assert.deepEqual(reels.map(s=>s.id),['warum-drohnen']);
 }
});
