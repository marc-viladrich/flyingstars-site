#!/usr/bin/env node
// Nur Fingerprints nachstempeln (YAML-Seiten), wenn sich ausschließlich die deutsche Quelle oder eine Abhängigkeit
// verschoben hat, die Zieltexte aber unverändert sind. Bricht ab, sobald ein Zieltext anders ist als im Nachweis
// (dann ist eine echte Übersetzungsprüfung nötig). Aufruf: node tools/stamp-fingerprints-yaml.mjs page/index faq/start-kosten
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
    // Entfernte Felder (gelöschter Link o. Ä.) verlieren ihren Nachweis; neue Felder brauchen eine echte Übersetzung
    // Neue Felder nur mit --reviewed (ihr Zieltext ist mit dieser Änderung geprüft); sie werden in Adressfolge eingefügt
    const added=[...now.keys()].filter(a=>!old.has(a));
    if(added.length&&!reviewed)throw Error(id+' '+locale+': neues Feld ohne Nachweis: '+added.join(' '));
    const gone=new Set([...old.keys()].filter(a=>!now.has(a)));
    const changed=[...now.values()].filter(f=>old.has(f.address)&&old.get(f.address).targetFingerprint!==f.targetFingerprint);
    if(changed.length&&!reviewed)throw Error(id+' '+locale+': Zieltext geändert: '+changed.map(f=>f.address).join(' '));
    // Seiten (page/<id> → pages/<locale>/<id>.yaml) und FAQ-Einträge (faq/<id> → faq/<locale>/<id>.md, YAML-Frontmatter)
    const [kind,name]=id.split('/'),file=kind==='faq'?path.join(root,'src/content/faq',locale,name+'.md'):kind==='post'?path.join(root,'src/content/posts',locale,name+'.md'):path.join(root,'src/content/pages',locale,name+'.yaml');
    let lines=readFileSync(file,'utf8').split('\n');let addr=null,n=0;
    if(gone.size){const keep=[];let skip=null;for(const l of lines){const a=/^(\s*)- address: (.+)$/.exec(l);if(a){skip=gone.has(a[2])?a[1].length:null;if(skip!==null)continue;}else if(skip!==null&&l.startsWith(' '.repeat(skip+2))&&l.trim())continue;else skip=null;keep.push(l);}lines=keep;console.log(target.id,'Nachweise entfernt:',gone.size);}
    for(const a of added){const f=now.get(a),block=['    - address: '+a,'      sourceFingerprint: '+f.sourceFingerprint,'      targetFingerprint: '+f.targetFingerprint,'      status: reviewed'];
      const at=lines.findIndex(l=>{const m=/^    - address: (.+)$/.exec(l);return m&&m[1]>a;});
      if(at>=0)lines.splice(at,0,...block);else{let end=lines.length;while(end>0&&!lines[end-1].trim())end--;lines.splice(end,0,...block);}
      console.log(target.id,'Nachweis neu:',a);}
    for(let i=0;i<lines.length;i++){
      const a=/^\s*- address: (.+)$/.exec(lines[i]);if(a){addr=a[1];continue;}
      if(addr&&/^\s+sourceFingerprint: /.test(lines[i])){lines[i]=lines[i].replace(/[0-9a-f]{64}/,now.get(addr).sourceFingerprint);n++;if(!reviewed)addr=null;}
      else if(addr&&reviewed&&/^\s+targetFingerprint: /.test(lines[i])){lines[i]=lines[i].replace(/[0-9a-f]{64}/,now.get(addr).targetFingerprint);addr=null;}
      else if(/^translationSourceHash: /.test(lines[i])||/^  sourceFingerprint: /.test(lines[i]))lines[i]=lines[i].replace(/[0-9a-f]{64}/,result.sourceFingerprint);
    }
    writeFileSync(file,lines.join('\n'));console.log(target.id,'Fingerprints:',n);
  }
}
