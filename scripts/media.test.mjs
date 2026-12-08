import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet} from '../functions/api/media.ts';

// Seit dem Hetzner-Umzug (08.12.2026) liegen alle Originale im Repo. Die Pages Function bleibt bis zum Abschalten von
// Cloudflare nur für alte Links (/api/media?asset=…) stehen und leitet auf die statische Datei um, ohne Netzabruf.
test('Alte Proxy-Links leiten auf die lokale Datei um, ohne Netzabruf',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>{throw new Error('Kein Netzabruf erwartet');};
 try {
  for(const asset of ['bokkenrijders','nfl','ford','puma']){
   const response=await onRequestGet({request:new Request('https://site.test/api/media?asset='+asset,{headers:{range:'bytes=0-31'}})});
   assert.equal(response.status,308);
   assert.equal(response.headers.get('location'),`https://site.test/media/video/${asset}-v1.mp4`);
  }
 }finally{globalThis.fetch=original;}
});
test('Unknown media keys cannot trigger a remote request',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>{throw new Error('Unknown source was fetched');};
 try {
  for(const asset of ['https://attacker.test/file','__proto__','missing']) assert.equal((await onRequestGet({request:new Request('https://site.test/api/media?asset='+encodeURIComponent(asset))})).status,404);
 }finally{globalThis.fetch=original;}
});
