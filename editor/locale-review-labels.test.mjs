// The EN/NL review dialog names fields like the editor panels do, never by raw JSON path (sections.2.items.0.headline).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {schemaDescription} from 'astro-frontend-editor/runtime/extensions';
import {createContentSources,sourceParsers} from '../src/i18n/content-sources.mjs';
import {fieldTrail} from './design/locale-review.mjs';

test('Review labels follow the schema labels of the real start page',async()=>{
 const sources=await createContentSources(process.cwd()),source=sources.sourceFor('page/index');
 const data=sourceParsers.yaml(readFileSync(source.file,'utf8')),description=schemaDescription(source.schema);
 const index=data.sections.findIndex(s=>Array.isArray(s.items)&&s.items.some(i=>typeof i?.headline==='string'||typeof i?.title==='string'));
 assert.ok(index>=0);
 const item=data.sections[index].items.find(i=>typeof i?.headline==='string'||typeof i?.title==='string'),key=typeof item.headline==='string'?'headline':'title';
 const label=fieldTrail(description,data,['sections',index,'items',data.sections[index].items.indexOf(item),key]);
 assert.match(label,new RegExp(`^Abschnitt ${index+1}\\b`));
 assert.match(label,/› [^›]+ Nr\. \d+/);
 assert.doesNotMatch(label,/\bsections\b|\.\d+\./);
 assert.equal(fieldTrail(description,data,['title']).includes('title'),false,fieldTrail(description,data,['title']));
});
