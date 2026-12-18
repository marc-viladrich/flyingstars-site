import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createFlyingStarsAdapter} from './flyingstars-adapter.mjs';
// fileURLToPath, not .pathname: a checkout path with spaces ("AI & Automation") stays percent-encoded otherwise.
const root=fileURLToPath(new URL('../',import.meta.url));
test('Shared owners declare site-authored derived notes, package price has a field override',async()=>{
 const site=await createFlyingStarsAdapter(root);
 for(const id of ['site/contact','site/show-duration','site/show-extras','site/project-facts','site/business-facts','site/ui','package/configuration']){
  const schema=site.sourceFor(id).schema;
  assert.ok(schema.meta()['x-afe'].derivedNote,id);
  if(id==='package/configuration')for(const key of ['price','step','add'])assert.match(schema.shape.SPARK.shape[key].meta()['x-afe'].derivedNote,/Website-Daten › Preismodell/);
  if(id==='site/contact')assert.match(schema.shape.phone.meta()['x-afe'].help,/nationale .* internationale Schreibweise/);
 }
});
test('Every contact rendering binds its actual source field instead of the root workaround',async()=>{
 for(const file of ['src/layouts/Base.astro','src/components/ContactWays.astro','src/components/sections/ContactDetails.astro']){
  const text=await readFile(new URL('../'+file,import.meta.url),'utf8');
  assert.ok(!/field\(CONTACT_OWNER,\s*\[\s*\]/.test(text),file);
 }
});
