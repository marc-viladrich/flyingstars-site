#!/usr/bin/env node
// Nur Fingerprints nachstempeln (YAML-Seiten), wenn sich ausschließlich die deutsche Quelle oder eine Abhängigkeit
// verschoben hat, die Zieltexte aber unverändert sind. Bricht ab, sobald ein Zieltext anders ist als im Nachweis
// (dann ist eine echte Übersetzungsprüfung nötig). Aufruf: node tools/stamp-fingerprints-yaml.mjs page/index
// Nach geprüfter Übersetzung geänderter Zieltexte: --reviewed stempelt auch deren targetFingerprint (status reviewed).
import {fileURLToPath} from 'node:url';import path from 'node:path';import {readFileSync,writeFileSync} from 'node:fs';
import {createSite} from '../editor/flyingstars-adapter.mjs';
import {readContractRecords} from '../src/i18n/read-contracts.mjs';
import {dependenciesFromRecords,prepareLocale} from '../src/i18n/transaction.mjs';
const reviewed=process.argv.includes('--reviewed');
const root=path.resolve(fileURLToPath(new URL('../',import.meta.url))),site=await createSite(root),records=readContractRecords(root,site),deps=dependenciesFromRecords(records);
for(const id of process.argv.slice(2).filter(a=>!a.startsWith('--'))){
  const source=records.find(r=>r.id===id);
  for(const locale of ['en','nl']){
    const target=records.find(r=>r.id===id.replace('/',`/${locale}/`)),{result}=prepareLocale(site.sourceFor(id).schema,source.data,target.data,locale,deps);
    const old=new Map(target.data.translationEvidence.fields.map(f=>[f.address,f]));
    const now=new Map(result.fields.map(f=>[f.address,f]));
    if(old.size!==now.size||[...now.keys()].some(a=>!old.has(a)))throw Error(id+' '+locale+': Feldliste hat sich geändert');
    const changed=[...now.values()].filter(f=>old.get(f.address).targetFingerprint!==f.targetFingerprint);
    if(changed.length&&!reviewed)throw Error(id+' '+locale+': Zieltext geändert: '+changed.map(f=>f.address).join(' '));
    const file=path.join(root,'src/content/pages',locale,id.split('/')[1]+'.yaml');
    const lines=readFileSync(file,'utf8').split('\n');let addr=null,n=0;
    for(let i=0;i<lines.length;i++){
      const a=/^\s*- address: (.+)$/.exec(lines[i]);if(a){addr=a[1];continue;}
      if(addr&&/^\s+sourceFingerprint: /.test(lines[i])){lines[i]=lines[i].replace(/[0-9a-f]{64}/,now.get(addr).sourceFingerprint);n++;if(!reviewed)addr=null;}
      else if(addr&&reviewed&&/^\s+targetFingerprint: /.test(lines[i])){lines[i]=lines[i].replace(/[0-9a-f]{64}/,now.get(addr).targetFingerprint);addr=null;}
      else if(/^translationSourceHash: /.test(lines[i])||/^  sourceFingerprint: /.test(lines[i]))lines[i]=lines[i].replace(/[0-9a-f]{64}/,result.sourceFingerprint);
    }
    writeFileSync(file,lines.join('\n'));console.log(target.id,'Fingerprints:',n);
  }
}
