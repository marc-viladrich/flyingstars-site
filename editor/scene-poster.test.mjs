import test from 'node:test';
import assert from 'node:assert/strict';
import {openingCut,firstLitTime,paintPosters} from '../src/scripts/himmel/scene-poster.mjs';
import {HOME_REEL} from '../src/scripts/himmel/home-reel.js';
import {HOME_SHOT_IDS} from '../src/lib/section-media.mjs';

test('pure HOME_SHOT_IDS stays in exact parity with HOME_REEL keys',()=>{
 assert.deepEqual(HOME_SHOT_IDS,Object.keys(HOME_REEL));
});

test('poster uses the first lit frame, including a dark opening',()=>{
 const cut={hold:1,pts:[{}],live(_p,_i,time,out){out[3]=time>=.1?1:0;out[4]=1;}};
 assert.equal(firstLitTime(cut),.1);
 assert.throws(()=>firstLitTime({...cut,hold:.05}),/kein sichtbares/);
});
test('opening uses the selected real cut and rejects unknown shots',async()=>{
 await assert.rejects(openingCut('invalid'),/Unbekannt/);
 for(const id of ['feuerwerk','gt']){
  const cut=await openingCut(id);
  assert.equal(cut.hold,HOME_REEL[id].ranges.reduce((n,r)=>n+r[3],0));
  assert.ok(cut.stillAt>=0&&cut.stillAt<cut.hold);
  const out=[];
  assert.ok(cut.pts.some((pt,i)=>{cut.live(pt,i,cut.stillAt,out);return out[3]>.01&&Math.max(...out.slice(4))>0;}));
 }
});
test('aborted paints do no work and none clears the previous poster',async()=>{
 let cleared=0;
 const canvas={dataset:{scenePoster:'figure'},closest:()=>({dataset:{himmelFigure:'none'},classList:{contains:()=>false}}),
  getContext:()=>({clearRect:()=>cleared++})};
 const document={querySelectorAll:()=>[canvas]};
 await paintPosters(document,{signal:AbortSignal.abort()});assert.equal(cleared,0);
 await paintPosters(document);assert.equal(cleared,1);
});

test('both real formation files produce distinct projected positions and coloured sprites',async()=>{
 const {build}=await import('esbuild');
 const {readFileSync}=await import('node:fs');
 const {runInNewContext}=await import('node:vm');
 const {outputFiles}=await build({entryPoints:['src/scripts/himmel/schwarm.ts'],bundle:true,format:'iife',globalName:'sky',write:false,logLevel:'silent',target:'es2022'});
 const gradients=[],loads=[];
 const context={console,URL,TextEncoder,TextDecoder,matchMedia:()=>({matches:false}),window:{devicePixelRatio:1},innerWidth:1280,
  document:{createElement:()=>({getContext:()=>({fillRect(){},createRadialGradient:()=>({addColorStop:(_,color)=>gradients.push(color)})})})},
  fetch:async url=>{loads.push(url);return {ok:true,json:async()=>JSON.parse(readFileSync('public'+url,'utf8'))};}};
 const {figurePoster}=runInNewContext(outputFiles[0].text+'\nsky',context);
 const poses=[];
 for(const id of ['statia-oranjestad','bokkenrijders']){
  const points=[],draw=await figurePoster(id);
  draw({getBoundingClientRect:()=>({width:540,height:340}),getContext:()=>({scale(){},drawImage:(_,x,y)=>points.push([x,y])})});
  assert.equal(points.length,300);
  assert.ok(points.flat().every(Number.isFinite));
  poses.push(points);
 }
 assert.deepEqual(loads,['/media/projekte/statia-oranjestad/formation.json','/media/projekte/bokkenrijders/formation.json']);
 assert.notDeepEqual(poses[0],poses[1]);assert.ok(new Set(gradients).size>3);
});
