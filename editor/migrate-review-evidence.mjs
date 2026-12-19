import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createContentSources, sourceParsers} from '../src/i18n/content-sources.mjs';
import {readContractRecords} from '../src/i18n/read-contracts.mjs';
import {project, parseContent} from '../src/i18n/contract.mjs';
import {evidenceDelta, dependenciesFromRecords, requiresTranslation, verifyCurrent} from '../src/i18n/transaction.mjs';

export async function migrate(root,write=false) {
  const site = await createContentSources(root), records = readContractRecords(root,site);
  const deps = dependenciesFromRecords(records), byId = new Map(records.map(r=>[r.id,r]));
  const sources = records.filter(requiresTranslation), changes = [];
  let deferredProjects = 0;
  for (const source of sources) for (const locale of ['en','nl']) {
    const id = source.id.replace('/', '/'+locale+'/'), target = byId.get(id);
    if (!target) throw Error('Missing translation: '+id);
    const {schema,format} = site.sourceFor(id);
    try {
      const result = project(schema,source.data,target.data,locale,deps);
      const delta = evidenceDelta(result,target.data);
      if (!delta.size) continue;
      if (id.startsWith('project/')) { deferredProjects++; continue; }
      if (!/^(page|post)\/(en|nl)\//.test(id)) throw Error('Outside migration ownership');
      const file = resolve(root,target.file), before = readFileSync(file,'utf8');
      // Keep comments, frontmatter formatting, prose, legacy status and target hashes intact.
      const after = before.replace(/^(\s*(?:translationSourceHash|sourceFingerprint):\s*["']?)([a-f0-9]{64})/gm,
        (_,prefix,hash)=>prefix+(delta.get(hash)??hash));
      const data = parseContent(schema,sourceParsers[format](after));
      verifyCurrent(schema,source.data,data,locale,deps);
      changes.push({id,file,before,after,fields:delta.size-1});
    } catch (error) { throw Error(id+': '+error.message); }
  }
  if (write) {
    for (const {file,before} of changes) if (readFileSync(file,'utf8')!==before) throw Error('Concurrent edit: '+file);
    for (const {file,after} of changes) writeFileSync(file,after);
  }
  return {deferredProjects,families:sources.length,translations:sources.length*2,files:changes.length,
    fields:changes.reduce((n,c)=>n+c.fields,0),changes:changes.map(({id,fields})=>({id,fields}))};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? '--dry-run';
  if (!['--dry-run','--write'].includes(mode)) throw Error('Expected --dry-run or --write');
  console.log(mode,await migrate(process.cwd(),mode==='--write'));
}
