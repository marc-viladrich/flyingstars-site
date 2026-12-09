#!/usr/bin/env node
// Übersetzungsnachweis für ausdrücklich geprüfte EN/NL-Fassungen neu stempeln (nach einer Änderung, deren Übersetzung
// gleichzeitig mitgeliefert wurde). Aufruf: node tools/stamp-reviewed.mjs project/<slug> [project/<slug> …]
// Neue oder geänderte Felder bekommen den Status „reviewed“, alle übrigen behalten ihren bisherigen Nachweis.
import {fileURLToPath} from 'node:url';import path from 'node:path';import {readFileSync,writeFileSync} from 'node:fs';
import {createSite} from '../editor/flyingstars-adapter.mjs';
import {readContractRecords} from '../src/i18n/read-contracts.mjs';
import {dependenciesFromRecords,prepareLocale,stamp} from '../src/i18n/transaction.mjs';
import {CONTRACT_VERSION,ADDRESSING} from '../src/i18n/contract.mjs';
const root=path.resolve(fileURLToPath(new URL('../',import.meta.url))),site=await createSite(root),records=readContractRecords(root,site),dependencies=dependenciesFromRecords(records);
for(const id of process.argv.slice(2)){
  const source=records.find(r=>r.id===id);if(!source)throw Error('unbekannt: '+id);
  for(const locale of ['en','nl']){
    const tid=id.replace('/',`/${locale}/`),target=records.find(r=>r.id===tid);
    // neue Sprachdatei ohne Nachweis: leerer Nachweis, alle Felder gelten als mit dieser Änderung geprüft
    if(!target.data.translationEvidence)target.data.translationEvidence={version:CONTRACT_VERSION,addressing:ADDRESSING,locale,sourceFingerprint:'',fields:[]};
    const {result,needed}=prepareLocale(site.sourceFor(id).schema,source.data,target.data,locale,dependencies);
    const old=new Map((target.data.translationEvidence?.fields??[]).map(f=>[f.address,f]));
    const fields=result.fields.map(({address,sourceFingerprint,targetFingerprint})=>({address,sourceFingerprint,targetFingerprint,status:needed.includes(address)?'reviewed':(old.get(address)?.status??'reviewed')}));
    const legacy=target.data.translationEvidence?.legacy,{body:_body,...stamped}=stamp(result),data={...stamped,translationEvidence:{version:CONTRACT_VERSION,addressing:ADDRESSING,locale,sourceFingerprint:result.sourceFingerprint,...(legacy?{legacy}:{}),fields}};
    const file=path.join(root,'src/content/projects',locale,id.split('/')[1]+'.md');
    const parts=readFileSync(file,'utf8').split('---\n'),compact=/"translationEvidence": \{"version"/.test(parts[1]);
    // Schreibweise der Datei beibehalten: manche Dateien führen den Nachweis als eine Zeile
    parts[1]=compact?JSON.stringify({...data,translationEvidence:'@@E@@'},null,2).replace('"@@E@@"',JSON.stringify(data.translationEvidence))+'\n':JSON.stringify(data,null,2)+'\n';
    writeFileSync(file,parts.join('---\n'));
    console.log(tid,'geprüft:',needed.length,needed.slice(0,40).join(' '));
  }
}
