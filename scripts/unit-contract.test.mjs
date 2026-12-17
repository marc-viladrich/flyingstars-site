import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
import {UNIT_FILES,EDITOR_INTEGRATION,PIPELINE,UNIT_ARGS,EDITOR_ARGS,PIPELINE_ARGS} from './unit-contract.mjs';
test('Jeder Test unter editor, scripts und src/scripts gehört zu genau einer Suite',()=>{
 const found=['editor','scripts','src/scripts'].flatMap(root=>readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.test.mjs')).map(f=>`${root}/${f}`)).sort();
 const all=[...UNIT_FILES,...EDITOR_INTEGRATION,...PIPELINE];
 assert.equal(new Set(all).size,all.length,'eine Datei in zwei Suites');
 assert.deepEqual(all.sort(),found);
 for(const file of [...EDITOR_INTEGRATION,...PIPELINE])assert.ok(existsSync(file),file);
 assert.ok(UNIT_FILES.includes('src/scripts/scenes/catalog-actions-physics.test.mjs'));
 assert.ok(UNIT_FILES.includes('src/scripts/scenes/catalog-actions.test.mjs'));
 for(const [args,files] of [[UNIT_ARGS,UNIT_FILES],[EDITOR_ARGS,EDITOR_INTEGRATION],[PIPELINE_ARGS,PIPELINE]])assert.deepEqual(args.filter(a=>!a.startsWith('--')),[...files]);
});
test('Die schnelle Unit-Suite startet keinen Astro-Build und keinen Editor-Server',()=>{
 // Ein neuer Record-Proof gehört in EDITOR_INTEGRATION (npm run test:editor), sonst wird test:unit wieder langsam.
 const builds=UNIT_FILES.filter(file=>/\bNativeBuilder\b|\bproof\.build\(|\brunEditor\(|\.build\(state\.head|\bstartNativeServers\(/.test(readFileSync(file,'utf8')));
 assert.deepEqual(builds,[]);
});
test('Node- und Paketvertrag',()=>{
 const pkg=JSON.parse(readFileSync('package.json')),lock=JSON.parse(readFileSync('package-lock.json'));
 assert.equal(pkg.engines.node,'>=24.15.0');assert.equal(lock.packages[''].engines.node,pkg.engines.node);
 const afe=JSON.parse(readFileSync('node_modules/astro-frontend-editor/package.json'));
 assert.equal(afe.engines.node,pkg.engines.node);
 assert.equal(readFileSync('.nvmrc','utf8').trim(),'26');
 for(const name of ['test:unit','test:editor','test:pipeline'])assert.match(pkg.scripts[name],/scripts\/run-unit\.mjs/);
});
