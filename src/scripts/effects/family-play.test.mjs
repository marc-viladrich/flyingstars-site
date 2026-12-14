import test from 'node:test';
import assert from 'node:assert/strict';
import { kidRig, kidPose } from './chopper-play.js';
import { chopperMood } from './chopper-moods.js';
import { CHOPPER_COUNT } from './chopper.js';
import { apply } from './rig2d.js';

test('Beide Kinder gehen mit festem Fuß in die Knie und werfen aus dem Handgelenk', () => {
  for (const [kind,side] of [['girl','R'],['boy','L']]) {
    const rig=kidRig(kind);
    const rest=kidPose(rig,{}), squat=kidPose(rig,{sink:-0.07,arm:{[side]:{wrist:0.4}}});
    const joint=(name,M)=>apply(M[name],...rig.bones.find(b=>b.name===name).at);
    assert.ok(rig.pts.some(p=>p.b.includes('wrist'+side)));
    assert.ok(rig.pts.some(p=>p.b.includes('shin'+side)));
    assert.deepEqual(joint('foot'+side,rest),joint('foot'+side,squat));
    const dx=joint('shin'+side,squat)[0]-joint('shin'+side,rest)[0];
    assert.ok((kind==='girl'?dx:-dx)>0.025);
  }
});

test('Chopper wendet sich durch die Tiefe, Ball und Frisbee treffen abwechselnd sein Maul', async () => {
  const {count,behaviour}=await chopperMood('play');
  const x=new Float32Array(count), y=new Float32Array(count), wt=new Float32Array(count);
  const at=t=>behaviour(1+t,x,y,{wt});
  const span=()=>Math.max(...x.slice(0,CHOPPER_COUNT))-Math.min(...x.slice(0,CHOPPER_COUNT));
  at(0);
  const profile=span();
  for (const start of [0,6.2]) {
    at(start+2.15);
    const ball=count-29, disc=count-16, first=start ? disc : ball, last=start ? count : disc;
    const mean=a=>a.slice(first,last).reduce((s,v)=>s+v,0)/(last-first);
    const mx=mean(x),my=mean(y);
    assert.ok((start?mx:-mx)>0.3);
    assert.ok(Math.min(...x.slice(0,CHOPPER_COUNT).map((v,i)=>Math.hypot(v-mx,y[i]-my)))<0.043);
    at(start+5.4);
    assert.ok(span()<0.34*profile,'Wende im Raum');
  }
});

test('Beim Rollenwechsel bleibt die Hand am Spielzeug, auch über die Schleifennaht', async () => {
  const {count,behaviour}=await chopperMood('play');
  const x=new Float32Array(count), y=new Float32Array(count);
  behaviour(1,x,y);
  for (const t of [6.2,12.4]) {
    behaviour(1+t-0.00001,x,y);
    const beforeX=x.slice(), beforeY=y.slice();
    behaviour(1+t+0.00001,x,y);
    for(let i=0;i<count;i++) assert.ok(Math.hypot(x[i]-beforeX[i],y[i]-beforeY[i])<0.0001);
  }
});
