import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createContentSources} from '../src/i18n/content-sources.mjs';
import {transactionScope} from '../src/i18n/review-scope.mjs';

test('Cookie-Banner groups all twelve literal keys and their three languages',async()=>{
 const site=await createContentSources(process.cwd()), id='site/ui';
 const {schema,file}=site.sourceFor(id), data=JSON.parse(readFileSync(file,'utf8'));
 const keys=Object.keys(data).filter(key=>key.startsWith('consent.'));
 assert.equal(keys.length,12);
 for(const key of keys){
  const field=schema.shape[key];
  assert.ok(field.meta()['x-afe'].group.startsWith('Cookie-Banner'),key);
  assert.ok(field.meta()['x-afe'].label);
  assert.deepEqual(Object.keys(field.shape).sort(),['de','en','nl']);
 }
 const next=structuredClone(data);
 next['consent.summary'].de='Meine Auswahl';
 assert.equal(schema.parse(next)['consent.summary'].en,data['consent.summary'].en);
 assert.deepEqual([...transactionScope([id],{before:new Map([[id,{data}]]),after:new Map([[id,{data:next}]])})],[id]);
});
test('early interaction reads plain text from attributes, never interpolated JS',()=>{
 const source=readFileSync('src/components/Consent.astro','utf8');
 const wire=source.match(/const earlyWire = `([\s\S]+?)`;/)[1];
 assert.doesNotMatch(wire,/\$\{/);
 assert.match(source,/data-save=\{copy.save\} data-accept=\{copy.accept\}/);
 const label={},listeners={},dataset={save:'</script><img src=x onerror=alert(1)>',accept:'" & <'};
 let checked=true;
 const root={dataset,querySelector:s=>s.includes(':checked')?checked:label,addEventListener:(name,fn)=>listeners[name]=fn};
 runInNewContext(wire,{document:{querySelector:()=>root}});
 listeners.change();assert.deepEqual(label,{textContent:dataset.save});
 checked=false;listeners.change();assert.equal(label.textContent,dataset.accept);
 assert.match(source,/inert=\{sample\}/);
 assert.match(source,/!sample && <div id="consent-config"/);
 const client=readFileSync('src/scripts/consent.ts','utf8');
 for(const key of ['title','accept','reject','revision','choices','privacy'])assert.ok(client.includes('escape(copy.'+key+')'));
});
