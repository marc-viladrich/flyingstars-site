// Stream W2 (17.12.2026): Logos als Bilder in der Mediathek („Logos & Marken“), Bildfelder statt Pfadfelder, Symbole je
// globalem Datensatz und der ausgeblendete, ungenutzte Artikeltext der Fallstudien.
import './test/register-browser-site.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {z} from 'zod';
import {recordIcon,withLogos,unusedCaseBody,SITE_ICONS} from './design/browser-site.mjs';
import {logoFiles,logoMediaHooks} from './flyingstars-adapter.mjs';
import {sectionSchema,pageSchema} from '../src/schemas/content-schema.mjs';
import {imagePath} from '../src/schemas/media.mjs';
import {hasIcon} from 'astro-frontend-editor/web/ui-icons.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));

test('Every global settings record has its own icon from the editor icon set',()=>{
 const icons=Object.values(SITE_ICONS);
 assert.equal(new Set(icons).size,icons.length,'jeder Datensatz ein eigenes Symbol');
 for(const icon of icons)assert.ok(hasIcon(icon),icon);
 assert.equal(recordIcon({id:'site/contact'}),'phone');
 assert.equal(recordIcon({id:'page/de/start'}),null);
});

test('The unused case-study body is hidden; blog posts and case studies without showcase keep it',()=>{
 assert.equal(unusedCaseBody('project/de/eon',{showcase:{}},['body']),true);
 assert.equal(unusedCaseBody('project/de/eon',{},['body']),false);
 assert.equal(unusedCaseBody('post/de/versicherung',{showcase:{}},['body']),false);
 assert.equal(unusedCaseBody('project/de/eon',{showcase:{}},['showcase','body']),false);
});

test('Brand logos appear as „Logos & Marken“ with readable titles, before „Nicht verwendet“',()=>{
 const files=logoFiles(root);
 assert.ok(files.length>20&&files.every(f=>/^\/brand\/logos\/[a-z0-9._-]+\.(svg|png|webp)$/.test(f)));
 const base={collections:[{id:'all',label:'Alle',count:1},{id:'unused',label:'Nicht verwendet',count:0}],assets:[{id:'media/x',data:{src:'/assets/'+'a'.repeat(64)+'.png'}}]};
 const records=[{id:'site/press',data:{logos:[{file:files[0]}]}}];
 const out=withLogos(base,records,files);
 assert.deepEqual(out.collections.map(c=>c.id),['all','logos','unused']);
 assert.equal(out.collections[0].count,1+files.length);
 const logo=out.assets.find(a=>a.data.src===files[0]);
 assert.deepEqual(logo.collections,['logos']);assert.ok(logo.data.title&&!logo.data.title.includes('/'));
 assert.equal(withLogos(base,[],[]),base,'ohne Logos unverändert');
});

test('Logo, sharing-image and motif-preview paths are image fields with preview and media picker',async()=>{
 const nodes=[],walk=v=>{if(!v||typeof v!=='object')return;if(v['x-afe']?.media?.shape?.kind==='path')nodes.push(v);Object.values(v).forEach(walk);};
 walk(z.toJSONSchema(z.object({s:z.union(sectionSchema.options)}),{unrepresentable:'any'}));walk(z.toJSONSchema(pageSchema,{unrepresentable:'any'}));
 const logos=nodes.filter(n=>n['x-afe'].media.policy==='flyingstars/logos');
 assert.ok(logos.length>=3,'Laufband, Presse, Qualität');assert.ok(nodes.every(n=>n.format==='image'&&(n.type==='string'||n.anyOf)));
 assert.ok(nodes.some(n=>n['x-afe'].media.policy==='flyingstars/uploads'),'Vorschaubild beim Teilen');
 const path=imagePath(z.string().meta({'x-afe':{label:'Logo',help:'Hilfe'}}),'p');
 assert.deepEqual(path.meta(),{format:'image','x-afe':{label:'Logo',help:'Hilfe',media:{policy:'p',shape:{kind:'path'}}}});
 const {motifsRegistrySchema}=await import('../src/schemas/motifs-registry.mjs').catch(()=>({}));
 if(motifsRegistrySchema)assert.match(JSON.stringify(z.toJSONSchema(motifsRegistrySchema,{unrepresentable:'any'})),/"format":"image"/);
});

test('SVG logo uploads stay off until enabled, then land hash-named under public/brand/logos',()=>{
 const base={mediaPolicy:()=>({mime:/^image\/(png|jpeg|webp)$/,write:()=>'raster'}),validateBinaryWrite:()=>'base'};
 assert.deepEqual(logoMediaHooks(base),{});
 const hooks=logoMediaHooks(base,{svg:true}),bytes=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),hash=createHash('sha256').update(bytes).digest('hex');
 const policy=hooks.mediaPolicy();
 assert.equal(policy.mime.test('image/svg+xml'),true);assert.equal(policy.write({mime:'image/png'}),'raster');
 const write=policy.write({mime:'image/svg+xml',src:'/assets/'+hash+'.svg',title:'Neu',width:10,height:5},'n');
 assert.equal(write.file,'public/brand/logos/'+hash+'.svg');assert.equal(write.data.src,'/brand/logos/'+hash+'.svg');
 assert.equal(hooks.validateBinaryWrite({file:write.file,bytes}),undefined);
 assert.throws(()=>hooks.validateBinaryWrite({file:write.file,bytes:Buffer.from('x')}));
 assert.equal(hooks.validateBinaryWrite({file:'public/assets/x.png',bytes}),'base');
});
