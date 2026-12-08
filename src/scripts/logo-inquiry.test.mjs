import {test} from 'node:test';
import assert from 'node:assert/strict';
const svg='<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 10"/></svg>';
test('blocked storage does not break ordinary enquiries',async()=>{
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,get(){throw Error('blocked');}});
 globalThis.window=new EventTarget();
 const module=await import('./logo-inquiry.mjs?blocked');
 await module.logoInquiryReady;
 assert.equal(module.getLogoInquiry(),null);
 module.clearLogoInquiry();
});
test('tab restoration preserves exact bytes, removals and expiry',async()=>{
 let saved=JSON.stringify({at:Date.now(),original:{name:'own.svg',type:'image/svg+xml',data:btoa(svg)},preview:null,drones:200});
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:()=>saved,setItem:(k,v)=>{saved=v;},removeItem:()=>{saved=null;}}});
 const module=await import('./logo-inquiry.mjs?restore');await module.logoInquiryReady;
 assert.equal(await module.getLogoInquiry().original.text(),svg);
 module.removeLogoInquiry('original');assert.equal(JSON.parse(saved).original,null);
 module.removeLogoInquiry('drones');assert.equal(module.getLogoInquiry().drones,null);
 module.clearLogoInquiry();assert.equal(saved,null);
 saved=JSON.stringify({at:Date.now()-31*60*1000,original:{name:'own.svg',type:'image/svg+xml',data:btoa(svg)},drones:200});
 const expired=await import('./logo-inquiry.mjs?expired');await expired.logoInquiryReady;assert.equal(expired.getLogoInquiry(),null);assert.equal(saved,null);
});
test('Logo-Schaufenster: attachLogoFile hängt nur das Original an (keine Punkt-Vorschau, kein Himmel), mit der eingestellten Show',async()=>{
 const store=new Map([['flyingstars:logo-sky','{"pts":[]}']]);
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}});
 globalThis.window=new EventTarget();let events=0;window.addEventListener('flyingstars:logo-inquiry',()=>events++);
 const module=await import('./logo-inquiry.mjs?attach');await module.logoInquiryReady;
 await module.attachLogoFile(new File([svg],'kunde.svg',{type:'image/svg+xml'}),250,'3d');
 const chosen=module.getLogoInquiry();
 assert.equal(await chosen.original.text(),svg);assert.equal(chosen.preview,null);assert.equal(chosen.drones,250);assert.equal(chosen.art,'3d');
 const saved=JSON.parse(store.get('flyingstars:logo-inquiry'));assert.equal(saved.preview,null);assert.equal(atob(saved.original.data),svg);
 assert.equal(store.has('flyingstars:logo-sky'),false);assert.equal(events,1);
 await assert.rejects(module.attachLogoFile(new File(['fake'],'x.png',{type:'image/png'}),200,'2d'));
 assert.equal(module.getLogoInquiry().original.name,'kunde.svg','ein ungültiges Logo ersetzt das gültige nicht');
});
