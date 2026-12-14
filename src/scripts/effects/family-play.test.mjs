import test from 'node:test';
import assert from 'node:assert/strict';
import { kidRig, kidPose } from './chopper-play.js';
import { chopperMood } from './chopper-moods.js';
import { CHOPPER_COUNT, dogRig } from './chopper.js';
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

test('Der Dackel aus der 404 fängt Ball und Frisbee abwechselnd mit dem Maul', async () => {
  const {count,colors,behaviour}=await chopperMood('play');
  const dog=dogRig();
  assert.deepEqual(colors.slice(0,3*CHOPPER_COUNT),dog.colors,'Fell, Halsband und Propeller');
  const x=new Float32Array(count), y=new Float32Array(count), wt=new Float32Array(count);
  const at=t=>behaviour(1+t,x,y,{wt});
  at(0);
  assert.deepEqual(wt.slice(0,CHOPPER_COUNT),dog.light,'Lichtgewicht der Konturen');
  const eye=dog.pts.findIndex(d=>d.tag==='eye');
  for (const start of [0,6.2]) {
    at(start+2.15);
    const ball=count-29, disc=count-16, first=start ? disc : ball, last=start ? count : disc;
    const mean=a=>a.slice(first,last).reduce((s,v)=>s+v,0)/(last-first);
    const mx=mean(x),my=mean(y);
    assert.ok((start?mx:-mx)>0.3);
    assert.ok(Math.min(...x.slice(0,CHOPPER_COUNT).map((v,i)=>Math.hypot(v-mx,y[i]-my)))<0.043);
    assert.ok((start?1:-1)*x[eye]>0,'Blick zum werfenden Kind');
  }
});

test('Kein Sprung bei Abwurf, Fang und Rollenwechsel bis über die Schleifennaht', async () => {
  const {count,behaviour}=await chopperMood('play');
  const x=new Float32Array(count), y=new Float32Array(count);
  behaviour(1,x,y);
  for (const half of [0,6.2]) for (const local of [0.85,2.15,3.4,4.6,5.2,6.2]) {
    const t=half+local;
    behaviour(1+t-0.00001,x,y);
    const beforeX=x.slice(), beforeY=y.slice();
    behaviour(1+t+0.00001,x,y);
    for(let i=0;i<count;i++) assert.ok(Math.hypot(x[i]-beforeX[i],y[i]-beforeY[i])<0.0001);
  }
});

test('Bei reduzierter Bewegung bleibt der erste Fang stehen', async () => {
  const {count,behaviour}=await chopperMood('play');
  const x=new Float32Array(count), y=new Float32Array(count);
  behaviour(0,x,y);
  const stillX=x.slice(), stillY=y.slice();
  behaviour(1,x,y);
  behaviour(3.25,x,y);
  assert.deepEqual(x,stillX);
  assert.deepEqual(y,stillY);
  behaviour(9.35,x,y);
  behaviour(0,x,y);
  assert.deepEqual(x,stillX);
  assert.deepEqual(y,stillY);
});

test('Der Unterkiefer öffnet vor dem Fang, greift das Spielzeug und lässt beim Abwurf wieder los', async () => {
  const {count,colors,behaviour}=await chopperMood('play');
  const dog=dogRig(), x=new Float32Array(count), y=new Float32Array(count);
  const sw={col:colors.slice(),wt:new Float32Array(count)};
  const jaw=dog.pts.findIndex(d=>d.b.includes('jaw'));
  const tongue=dog.pts.findIndex(d=>d.tag==='tongue');
  assert.ok(jaw>0 && tongue>=0);
  const at=t=>{
    behaviour(1+t,x,y,sw);
    return Math.hypot(x[jaw]-x[jaw-1],y[jaw]-y[jaw-1]);
  };
  const closed=at(0);
  for (const half of [0,6.2]) {
    const first=half ? count-16 : count-29, last=half ? count : count-16;
    // Das Spielzeug passiert die Nase von vorn und taucht erst beim Zufassen ein.
    for(let t=1.7;t<2.04;t+=.025){
      at(half+t);
      for(let j=first;j<last;j++) for(let i=0;i<CHOPPER_COUNT;i++){
        assert.ok(Math.hypot(x[i]-x[j],y[i]-y[j])>.012, 'vorzeitiger Kontakt bei '+t);
      }
    }
    const open=at(half+1.98);
    assert.ok(open>closed+.06);
    const [r,g,b]=sw.col.slice(3*tongue,3*tongue+3);
    assert.ok(r>210 && g<145 && b>110);
    assert.ok(sw.wt[tongue]>.8);
    const grip=at(half+2.55);
    assert.ok(grip>closed+.02 && grip<open-.01);
    const center=a=>a.slice(first,last).reduce((s,v)=>s+v,0)/(last-first);
    assert.ok(y[jaw-1]<center(y) && y[jaw]>center(y));
    assert.ok(at(half+3.45)>grip+.01);
    assert.ok(Math.abs(at(half+4.3)-closed)<.001);
    assert.deepEqual(sw.col.slice(0,3*CHOPPER_COUNT),dog.colors);
  }
});
