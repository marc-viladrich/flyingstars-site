// The public build parses content with src/i18n/content-sources.mjs (no editor code); the editor parses the same files
// with AFE's codecs. Both must yield identical data, or translation contracts would differ between build and editor.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {codecs} from 'astro-frontend-editor/runtime/extensions';
import {createContentSources,sourceParsers} from '../src/i18n/content-sources.mjs';
import {createFlyingStarsAdapter} from './flyingstars-adapter.mjs';

const root=process.cwd();
const files=readdirSync('src/content',{recursive:true}).map(f=>'src/content/'+f).concat('src/i18n/ui.json');

test('Site parsers match AFE codecs for every content file',async()=>{
 const sources=(await createContentSources(root)).sourcesFromFiles(files);
 assert.ok(sources.length>300);
 for(const source of sources){const text=readFileSync(source.file,'utf8');assert.deepEqual(sourceParsers[source.format](text),codecs[source.format].parse(text),source.file);}
});

test('Editor adapter and public registry describe the same sources',async()=>{
 const a=(await createContentSources(root)).sourcesFromFiles(files),b=(await createFlyingStarsAdapter(root)).sourcesFromFiles(files);
 assert.deepEqual(b.map(s=>[s.id,s.file,s.format,s.prefix]),a.map(s=>[s.id,s.file,s.format,s.prefix]));
});
