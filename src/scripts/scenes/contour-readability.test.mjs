import test from 'node:test';
import assert from 'node:assert/strict';
import { maskPair3d, clover3d, shield3d, clockRim, clockFace } from '../show-shapes.js';
import { builders as kultur } from './kultur.js';
import { builders as landmarks } from './wahrzeichen.js';

function pose(beat, t) {
  return beat.pts.map((p,j)=>{
    const o=[...p.slice(0,3),1];
    beat.live(p,j,t,o);
    return o;
  });
}

test('Keine doppelten Frontzeichnungen bei Wappen, Kleeblatt oder Ziffernblatt', () => {
  for (const n of [200,280,300,360]) {
    for (const pts of [shield3d(n),clover3d(n),clover3d(n,3),clockRim(n,0.3),clockFace(n,0,0.3)]) {
      assert.equal(pts.length,n);
      const near=pts.filter(([x,y],j)=>pts.some(([a,b],k)=>j!==k && Math.hypot(a-x,b-y)<0.012));
      assert.ok(near.length<0.08*n,near.length+' von '+n+' Punkten liegen übereinander');
    }
  }
});

test('Die Theatermasken bleiben auch bei voller Drehung getrennt', () => {
  for(const n of [200,360]) for(const yaw of [-0.35,0,0.35]) {
    const [left,right]=maskPair3d(n);
    const x=([a,,b])=>a*Math.cos(yaw)+b*Math.sin(yaw);
    assert.ok(Math.max(...left.map(x))+0.035<Math.min(...right.map(x)));
  }
});

test('Buchseiten bleiben unter dem Deckel dunkel, die Feder setzt vor der ersten sichtbaren Zeile auf', () => {
  for(const n of [200,360]) {
    const {beats:[cover,open,write]}=kultur.bookStory(n);
    const [c,p,i,q]=cover.groups.map(g=>g.count);
    const pages=(beat,t)=>pose(beat,t).slice(c,c+p);
    assert.ok(pages(cover,0).every(p=>p[3]<0.25));
    assert.ok(pages(open,3.8).every(p=>p[3]>0.75));
    const ink=(t)=>pose(write,t).slice(c+p+i-24,c+p+i);
    assert.ok(ink(0).every(p=>p[3]<0.1));
    assert.ok(ink(8.7).every(p=>p[3]>0.85));
    const nib=(beat,t)=>pose(beat,t).slice(c+p+i,c+p+i+q)[0];
    assert.ok(nib(open,0).slice(0,3).every((v,k)=>Math.abs(v-nib(cover,1.4)[k])<1e-8));
    assert.deepEqual(nib(open,3.8).slice(0,3),nib(write,0).slice(0,3));
  }
});

test('Siegessäule mit getrennten Sockelkanten und lesbarer Viktoria', async () => {
  for (const [n,build] of [[200,'siegessaeule3d'],[480,'siegessaeulePlus']]) {
    const beat=(await landmarks[build](n,'')).beats.at(-1);
    const frame=pose(beat,0);
    const same=frame.filter(([x,y],i)=>frame.some(([a,b],j)=>i!==j && Math.hypot(x-a,y-b)<0.006));
    assert.ok(same.length<0.16*n);
    assert.ok(frame.filter(([,y])=>y>0.65).length>=0.15*n);
  }
});
