import test from 'node:test';
import assert from 'node:assert/strict';
import { shield3d } from '../show-shapes.js';
import { builders as kultur } from './kultur.js';
import { builders as landmarks } from './wahrzeichen.js';

function pose(beat, t) {
  return beat.pts.map((p,j)=>{
    const o=[...p.slice(0,3),1];
    beat.live(p,j,t,o);
    return o;
  });
}

test('Keine doppelten Frontzeichnungen beim Wappen', () => {
  for (const n of [200,280,300,360]) {
    const pts = shield3d(n);
    assert.equal(pts.length,n);
    const near=pts.filter(([x,y],j)=>pts.some(([a,b],k)=>j!==k && Math.hypot(a-x,b-y)<0.012));
    assert.ok(near.length<0.08*n,near.length+' von '+n+' Punkten liegen übereinander');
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
  for (const [n,build] of [[200,'siegessaeule3d'],[290,'siegessaeule3d'],[300,'siegessaeulePlus'],[480,'siegessaeulePlus']]) {
    const beat=(await landmarks[build](n,'')).beats.at(-1);
    const frame=pose(beat,0);
    if(n<300) {
      // Das ursprüngliche quaderförmige Podest besitzt vier hintere Kanten.
      assert.ok(frame.filter(([,y,z])=>y<0 && z<-0.15).length>10);
      continue;
    }
    const same=frame.filter(([x,y],i)=>frame.some(([a,b],j)=>i!==j && Math.hypot(x-a,y-b)<0.006));
    assert.ok(same.length<0.16*n);
    assert.ok(frame.filter(([,y])=>y>0.65).length>=0.15*n);
  }
});
