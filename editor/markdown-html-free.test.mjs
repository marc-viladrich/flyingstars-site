// The editor rejects embedded HTML in Markdown fields (NativeStore.validateMarkdown: token.type === 'html' → HTTP 400).
// Raw <br> in the Impressum made every save of /impressum/ fail, although the page itself was unchanged by the editor.
// Hard line breaks are Markdown (a backslash at the line end), which renders the same <br>.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {marked} from 'marked';
import {describeSchema} from 'astro-frontend-editor/runtime/extensions';
import {createContentSources,sourceParsers} from '../src/i18n/content-sources.mjs';

const htmlTokens=text=>{const found=[];marked.walkTokens(marked.lexer(text),token=>{if(token.type==='html')found.push(token.raw.trim());});return found;};
const sources=await createContentSources(process.cwd());
const markdownFields=id=>{const source=sources.sourceFor(id),data=sourceParsers[source.format](readFileSync(source.file,'utf8'));return describeSchema(source.schema,data).fields.filter(f=>f.format==='markdown'&&typeof f.value==='string');};

test('Impressum (DE/EN/NL) passes the editor Markdown gate and keeps its line breaks',()=>{
 for(const id of ['page/impressum','page/en/impressum','page/nl/impressum']){
  const fields=markdownFields(id);assert.ok(fields.length,id);
  for(const field of fields){
   assert.deepEqual(htmlTokens(field.value),[],`${id} ${field.path.join('.')}`);
   if(field.path.at(-1)==='body')assert.ok((marked.parse(field.value).match(/<br>/g)||[]).length>=10,`${id}: Zeilenumbrüche der Anschrift fehlen`);
  }
 }
});

test('No page carries raw HTML in a Markdown field',()=>{
 const pages=readdirSync('src/content/pages',{recursive:true}).filter(f=>f.endsWith('.yaml')).map(f=>'page/'+f.replace(/\.yaml$/,''));
 const offenders=pages.flatMap(id=>markdownFields(id).flatMap(f=>htmlTokens(f.value).map(raw=>`${id} ${f.path.join('.')}: ${raw}`)));
 assert.deepEqual(offenders,[]);
});
