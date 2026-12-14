// Die kleinen SPARK-Zeichnungen bleiben im Katalog. Für die größeren
// Fassungen gehören alle Lichtlinien zu beweglichen Teilen im Raum.
import { TAU, WARM, GOLD, ORANGE, VIOLET, CYAN, BLUE, DIAMOND, PINK, mix, smooth, roll, yaw, pitch } from '../../show-motion.js';
import { assemble, colour, curves, ellipsoid, tube, spot, cluster } from './kit.js';
import { body } from './body.js';

const loop = pts => ({ pts, closed: true });
const ring = (x, y, z, rx, ry, rz = 0) => loop(Array.from({ length: 48 }, (_, j) => {
  const a = TAU * j / 48;
  return [x + rx * Math.cos(a), y + ry * Math.sin(a), z + rz * Math.sin(a)];
}));
const ramp = (t, from, to) => smooth((t - from) / (to - from));
const line = (tag, pts, w = 1) => curves(tag, [pts], { w });
const outline = (tag, xy, z) => line(tag, loop(xy.map(([x, y]) => [x, y, z])));
const times = hold => Array.from({ length: 13 }, (_, j) => hold * j / 12);

// Drei Flieger auf getrennten Bahnen. Die Flügelhaut hängt zwischen den
// verlängerten Fingern. Beim Aufschlag klappt zuerst das Handgelenk ein.
const flock = [
  { x: 0, y: 0.21, z: 0.19, scale: 0.76, lag: 0, period: 2.98 },
  { x: -0.56, y: -0.30, z: -0.08, scale: 0.46, lag: 0.62, period: 2.64 },
  { x: 0.58, y: -0.29, z: -0.18, scale: 0.41, lag: 1.27, period: 2.43 },
];
function batLines(n) {
  const parts = [];
  flock.forEach(({x, y, z, scale}, i) => {
    const world = ([a, b, c]) => [x + a * scale, y + b * scale, z + c * scale];
    const head = [[0, 0.12, 0.08], [0.105, 0.23, 0.03], [0.082, 0.05, 0.06],
      [0.095, -0.08, 0.02], [0, -0.263, -0.06]];
    const mirror = ([a, b, c]) => [-a,b,c];
    parts.push(line(i+'body', loop([...head, ...head.slice(1,-1).reverse().map(mirror)].map(world))));
    for (const sign of [-1, 1]) {
      if (!i || n >= 315) parts.push(spot(i+'eye', world([sign*0.042,0.051,0.136]), 1));
      const wing = path => path.map(([a,b,c]) => world([a * sign, b, c]));
      const wrist = [0.43,0.29,0.08];
      // Oberkante, Fingerspitzen und ausgebuchtete Hinterkante.
      parts.push(line(i+'wing', wing([
        [0.084,0.055,0.01],[0.20,0.11,0],[0.37,0.266,0.06],wrist,[0.58,0.266,0.06],
        [0.76,0.212,0.01],[0.91,0.126,-0.05],[1,0.036,-0.092],
        [0.89,0.058,-0.072],[0.80,0.038,-0.06],[0.72,-0.015,-0.036],[0.661,-0.128,-0.036],
        [0.585,-0.082,-0.024],[0.487,-0.073,-0.007],[0.39,-0.12,-0.008],[0.332,-0.22,-0.037],
        [0.26,-0.164,0.002],[0.18,-0.15,0.012],[0.073,-0.172,-0.012],
      ])));
      const fingers = [[0.661,-0.128,-0.036],[0.332,-0.22,-0.037],[0.073,-0.172,-0.012]];
      const count = (i === 0 ? 1 : 0) + Number(n >= 260) + Number(n >= 370);
      for (const end of fingers.slice(0,count)) {
        parts.push(line(i+'rib', wing([wrist,[(wrist[0]+end[0])/2,0.096,0.075],end]), 0.87));
      }
    }
  });
  return assemble(parts,n);
}
export const fledermaeuse = body(function* (n) {
  const shape = yield () => batLines(n);
  const pts = shape.pts.map((p,j) => {
    const tag = shape.tags[j];
    const i = +tag[0], part = tag.slice(1), bat = flock[i];
    const col = part === 'eye' ? ORANGE : part === 'rib' ? VIOLET : part === 'body' ? WARM
      : mix([228,206,255], [132,119,255], Math.abs(p[0]-bat.x) / bat.scale);
    return [...p,...col];
  });
  return { pts, hold: 8, fitTimes: times(8), live: (p,j,t,o) => {
    const tag = shape.tags[j], bat = flock[+tag[0]], {x,y,z,scale,lag,period} = bat;
    const phase = TAU * (t - lag) / period;
    const bank = Math.sin((t-lag) * TAU / 7.7);
    if (tag.endsWith('wing') || tag.endsWith('rib')) {
      const side = Math.sign(p[0]-x), u = Math.abs(p[0]-x)/scale;
      const wrist = x + side*scale*0.43;
      const fold = smooth((u-0.18)/0.38);
      yaw(o, side*fold*(0.29 + 0.23*Math.cos(phase-0.65)), wrist, z+0.08*scale);
      roll(o, side*fold*0.22*Math.sin(phase-0.91), wrist, y+0.29*scale);
      roll(o, side*0.345*Math.sin(phase), x+side*0.08*scale, y);
      o[3] = tag.endsWith('rib') ? 0.68 : 1;
    }
    roll(o, 0.23*bank, x, y);
    yaw(o, -0.34*bank,x,z);
    o[0] += 0.115*bank;
    o[1] += 0.05*Math.sin((t-lag)*1.31) - 0.046*scale*Math.sin(phase-0.5);
    o[2] += 0.14*Math.sin((t-lag)*0.83);
  }};
});

// Das UFO kommt von links. Die Kegelränder sind echte räumliche Bahnen,
// die erst von oben aufleuchten. Die Kuh hebt vorn zuerst ab.
const approach = -0.37;
function abduction(n) {
  const rich = n >= 330;
  const ship = [approach,0.62,-0.16];
  const parts = [
    line('rim',ring(ship[0],ship[1],ship[2],0.51,-0.073,0.36)),
    line('hull',ring(ship[0],0.54,ship[2],0.33,-0.052,0.235)),
    line('dome',Array.from({length:29},(_,j) => [ship[0]+0.275*Math.cos(j*Math.PI/28),
      0.652+0.20*Math.sin(j*Math.PI/28),ship[2]])),
    ellipsoid('torso',[0,-0.315,0],[0.434,0.20,0.186],{solid:false}),
    ellipsoid('face',[0.405,-0.227,0.059],[0.155,0.16,0.118],{roll:-0.35,solid:false}),
    ellipsoid('muzzle',[0.51,-0.319,0.158],[0.13,0.079,0.076],{roll:-0.32,solid:false}),
    spot('eye',[0.438,-0.186,0.177],1),
    line('ear',loop([[0.324,-0.16,0.11],[0.205,-0.108,0.162],[0.225,-0.173,0.177],[0.284,-0.21,0.169]])),
    line('tail',[[-0.355,-0.213,0],[-0.467,-0.201,0],[-0.535,-0.293,0.041],[-0.563,-0.458,0.014]]),
    spot('tuft',[-0.575,-0.51,0.014],4,0.036),
    line('patch',loop([[-0.34,-0.284,0.111],[-0.239,-0.186,0.108],[-0.125,-0.214,0.152],
      [-0.106,-0.32,0.181],[-0.204,-0.389,0.148],[-0.282,-0.35,0.134]])),
  ];
  if (rich) {
    parts.push(line('dome',Array.from({length:19},(_,j) => [ship[0]+0.075*Math.cos(j*Math.PI/18),
      0.652+0.20*Math.sin(j*Math.PI/18),ship[2]+0.175*Math.cos(j*Math.PI/18)])));
    parts.push(line('patch',loop([[0.035,-0.245,0.17],[0.129,-0.219,0.157],[0.192,-0.287,0.168],
      [0.178,-0.377,0.162],[0.086,-0.402,0.16],[0.024,-0.349,0.177]])));
    parts.push(line('udder',[[ -0.247,-0.487,0.041],[-0.208,-0.551,0.036],[-0.112,-0.552,0.08],[-0.068,-0.509,0.082]]));
  }
  for (const side of [-1,1]) {
    const x = 0.394+side*0.066;
    parts.push(line('horn',[[x,-0.093,0.046],[x+side*0.046,-0.024,0.055],[x+side*0.045,0.036,0.013]]));
    for (const near of [false,true]) {
      const start = side*(near ? 0.309 : 0.188), z = near ? 0.10 : -0.10;
      const ankle = start - side*0.023, tag = (near?'leg':'far')+(side>0?'F':'R');
      const path = [[start,-0.447,z],[start-side*0.042,-0.567,z],[ankle,-0.731,z]];
      if (near || rich) parts.push(tube(tag,path,s=>0.046-0.022*s,{hoops:0,crest:false,solid:false,caps:[false,true]}));
      else parts.push(line(tag,path));
    }
  }
  for (const s of (rich ? [-1,-0.68,0.68,1] : [-1,1])) {
    parts.push(line('ray',[[ship[0]+s*0.187,0.5,ship[2]], [ship[0]+s*0.685,-0.77,-0.204 + 0.28*(1-Math.abs(s))]],0.78));
  }
  for (let j=0;j<7;j++) {
    const a=0.11+j*(Math.PI-0.22)/6;
    parts.push(spot('lamp',[ship[0]+0.437*Math.cos(a),0.593-0.066*Math.sin(a),ship[2]+0.34*Math.sin(a)],1));
  }
  return assemble(parts,n);
}
export const kuhufo = body(function* (n) {
  const shape = yield () => abduction(n);
  const pts = colour(shape,{rim:VIOLET,hull:BLUE,dome:CYAN,lamp:GOLD,ray:[126,255,177],
    muzzle:PINK,eye:ORANGE,patch:[143,119,240],udder:PINK,horn:GOLD,tuft:VIOLET},WARM);
  return { pts, hold: 8.6, fitTimes: times(8.6), live: (p,j,t,o) => {
    const tag = shape.tags[j], arrive = ramp(t,0,2.55), lift = ramp(t,3.55,7.85);
    if (['rim','hull','dome','lamp','ray'].includes(tag)) {
      o[0] -= approach*arrive;
      o[1] += 0.032*Math.sin(1.5*t)+0.085*lift;
      if (tag === 'lamp') o[3] = 0.67+0.57*Math.cos(2.1*t + p[0]*5)**4;
      if (tag === 'ray') {
        const d=(0.5-p[1])/1.27;
        o[3] = ramp(t-0.91*d,2.12,2.62)*(0.47+0.28*Math.cos(4*d-1.6*t)**2);
      }
      return;
    }
    if (['face','eye','muzzle','horn','ear'].includes(tag)) roll(o,-0.19*Math.sin(t*1.27),0.33,-0.21);
    if (tag === 'tail' || tag === 'tuft') pitch(o,0.51*Math.sin(1.71*t),-0.21,0);
    if (tag.startsWith('leg') || tag.startsWith('far')) {
      const front=tag.endsWith('F'), near=tag.startsWith('leg');
      roll(o,lift*((front?-0.14:0.19)+0.25*Math.sin(t*1.85+(near?0:Math.PI)+(front?0:1.04))),
        (front?1:-1)*(near?0.309:0.188),-0.447);
      if (!near) o[3]=0.58;
    }
    roll(o,0.21*(ramp(t,3.32,5.63)-ramp(t,5.7,8.35)),0,-0.30);
    yaw(o,0.38*lift,0,0);
    o[1] += 0.359*lift;
  }};
});

// Abschlag. Die Hände führen gemeinsam den Griff. Die Schlägerachse
// dreht schneller als die Arme, die Hüfte nimmt die Bewegung zuerst auf.
const grip = [-0.098,-0.032,0.235], tee = [0.226,-0.557,0.335], hip = [-0.225,-0.052,0];
const hit = 5.5;
const mid = (a,b,f) => a.map((x,i) => x + (b[i]-x)*f);
function golferPose(t) {
  const turn = s => ramp(s,3.05,7.95)*2 - ramp(s,0.15,2.95);
  const a = 2.22*turn(t);
  const weight = 0.073*turn(t+0.16);
  const hands = [...grip];
  roll(hands,0.76*a,-0.098,0.29);
  hands[2] += 0.046*Math.sin(a);
  const chest = p => {
    const q = [...p];
    yaw(q, 0.85*turn(t), -0.177,0);
    q[0] += weight;
    q[1] += 0.068*ramp(t,5.5,7.6);
    return q;
  };
  const bones = {};
  for (const side of [-1,1]) {
    const shoulder=chest([-0.177+side*0.134,0.292,0.012]);
    const elbow = mid(shoulder,hands,0.48);
    elbow[0] += side * (0.03 + 0.052*ramp(side*turn(t),0,1));
    elbow[1] -= 0.044;
    elbow[2] += 0.052;
    bones['sleeve'+side] = [shoulder,elbow];
    bones['forearm'+side] = [elbow,hands];
  }
  return {a, weight, hands, chest, bones};
}
const address = golferPose(0);
function golferLines(n) {
  const rich=n>=310, full=n>=390;
  const parts = [
    line('shirt',loop([[-0.34,-0.034,0],[-0.345,0.15,0],[-0.35,0.285,0],
      [-0.289,0.34,0],[-0.183,0.36,0],[-0.061,0.334,0],[-0.015,0.266,0],
      [-0.065,0.085,0],[-0.107,-0.03,0]])),
    line('belt',ring(-0.219,-0.053,0,0.128,-0.019,0.092)),
    ellipsoid('head',[-0.122,0.445,0.055],[0.085,0.103,0.095],{roll:-0.28,solid:false}),
    line('visor',loop([[-0.217,0.483,0],[-0.210,0.539,0],[-0.16,0.578,0],
      [-0.085,0.582,0.012],[-0.04,0.541,0.043],[0.039,0.494,0.117],[-0.057,0.486,0.129]])),
    line('shaft',[grip,[0.152,-0.559,0.337]],1.2),
    line('iron',loop([[0.141,-0.541,0.342],[0.193,-0.509,0.34],[0.202,-0.562,0.34],[0.157,-0.578,0.334]]),1.25),
    spot('ball',tee,rich?7:4,0.032),
    spot('glove',grip,6,0.037),
    line('green',[[-0.68,-0.625,-0.06],[-0.257,-0.607,0.02],[0.19,-0.623,0.34],[0.36,-0.644,0.38]],0.75),
  ];
  if(rich) {
    parts.push(line('collar',[[-0.25,0.343,0.048],[-0.161,0.263,0.104],[-0.09,0.347,0.04]]));
    parts.push(line('shirt',[[-0.328,0.24,0.036],[-0.216,0.218,0.13],[-0.04,0.24,0.049]]));
  }
  for(const [tag,[a,b]] of Object.entries(address.bones)) {
    const sleeve=tag.startsWith('sleeve');
    parts.push(tube(tag,[a,b],s=>sleeve?0.055-0.017*s:0.034-0.013*s,{hoops:0,crest:full&&sleeve,solid:false,caps:[false,false]}));
  }
  for(const side of [-1,1]) {
    const ankle=[hip[0]+side*0.212,-0.529,side*0.038], knee=[hip[0]+side*0.141,-0.286,0.105];
    parts.push(tube('trousers',[[hip[0]+side*0.064,hip[1],0],knee,ankle],s=>0.067-0.029*s,
      {crest:rich,hoopAt:full?[0.46]:[],solid:false,caps:[false,false]}));
    parts.push(ellipsoid('shoe'+side,[ankle[0]+0.025,-0.562,ankle[2]+0.04],[0.091,0.038,0.08],
      {lat:full?[-0.47]:[],solid:false}));
  }
  return assemble(parts,n);
}
// Transportiert die Kontur eines Armsegments zwischen beweglichen Gelenken.
function bind(point, [a,b]) {
  const axis = b.map((x,i)=>x-a[i]);
  const u = axis.reduce((s,x,i)=>s+x*(point[i]-a[i]),0) / axis.reduce((s,x)=>s+x*x,0);
  const offset = mid(a,b,u).map((x,i)=>point[i]-x);
  const len = Math.hypot(...axis);
  const [x,y,z] = axis.map(v => v/len);
  return (o,[c,d]) => {
    // Kleinste Drehung zwischen den Knochenachsen. Auch wenn der Arm
    // auf den Betrachter zeigt, bleibt der Querschnitt kontinuierlich.
    const l = Math.hypot(d[0]-c[0],d[1]-c[1],d[2]-c[2]);
    const q=(d[0]-c[0])/l, r=(d[1]-c[1])/l, s=(d[2]-c[2])/l;
    const nx=y*s-z*r, ny=z*q-x*s, nz=x*r-y*q;
    const cos=x*q+y*r+z*s;
    const [ox,oy,oz]=offset, k=(ox*nx+oy*ny+oz*nz)/(1+cos);
    o[0] = c[0]+(d[0]-c[0])*u+cos*ox+ny*oz-nz*oy+nx*k;
    o[1] = c[1]+(d[1]-c[1])*u+cos*oy+nz*ox-nx*oz+ny*k;
    o[2] = c[2]+(d[2]-c[2])*u+cos*oz+nx*oy-ny*ox+nz*k;
  };
}
export const golfer = body(function* (n) {
  const shape = yield () => golferLines(n);
  const pts = colour(shape, {visor:DIAMOND,head:[255,189,145],shirt:[255,72,65],collar:WARM,
    belt:BLUE,trousers:[146,192,255],shaft:DIAMOND,iron:GOLD,ball:WARM,green:[84,208,129]},
    [255,208,164]);
  const arms = shape.tags.map((tag,j) => {
    if (!address.bones[tag]) return null;
    if (tag.startsWith('sleeve')) pts[j].splice(3,3,242,65,57);
    return bind(pts[j],address.bones[tag]);
  });
  let at=NaN, pose;
  return {pts, hold:8.7, fitTimes:[...times(8.7),hit], live:(p,j,t,o)=>{
    if (at!==t) { pose=golferPose(t); at=t; }
    const tag=shape.tags[j], {a,weight,hands,chest,bones}=pose;
    if (arms[j]) arms[j](o,bones[tag]);
    else if (tag==='shaft'||tag==='iron'||tag==='glove') {
      roll(o,a,grip[0],grip[1]);
      for(let d=0;d<3;d++) o[d]+=hands[d]-grip[d];
    } else if (tag==='shirt'||tag==='collar') {
      const q=chest(o), w=ramp(p[1],-0.04,0.29);
      for(let d=0;d<3;d++) o[d]+=(q[d]-o[d])*w;
      o[0]+=weight*(1-w);
    } else if (tag==='head'||tag==='visor') {
      const follow=ramp(t,hit,7.75);
      roll(o,0.43*follow,-0.123,0.352);
      yaw(o,0.41*follow,-0.125,0.05);
      o[0]+=weight; o[1]+=0.068*ramp(t,hit,7.6);
    } else if (tag==='belt'||tag==='trousers') {
      const w=ramp(p[1],-0.54,-0.053);
      yaw(o,w*weight*5.1,hip[0],0);
      o[0]+=weight*w;
    } else if (tag==='shoe-1') roll(o,-0.45*ramp(t,hit,7.62),-0.352,-0.58);
    else if (tag==='ball') {
      const progress=ramp(t,hit,9.25);
      o[0]+=1.15*progress; o[1]+=progress*(2.3-1.65*progress); o[2]-=progress*0.63;
      o[3]=1+0.38*ramp(t,hit,hit+0.26);
    }
  }};
});

// Bagger. Oberwagen, Ausleger, Stiel und Löffel haben eigene Drehpunkte.
// Die Ladung bleibt bis zum Auskippen im lokalen Rahmen des Löffels.
const pivot = [-0.185,-0.139,0.041], hinge = [0.408,0.538,0.041], joint = [0.837,-0.151,0.041];
const piston = [[-0.115,-0.135,0.158],[0.118,0.248,0.158]];
const ram = [[0.039,0.395,0.045],[0.348,0.627,0.042]];
const load = [[0.716,-0.36,0.073],[0.772,-0.337,0.042],[0.823,-0.321,0.041],[0.857,-0.269,0.01]];
function excavatorLines(n) {
  const rich=n>=305, full=n>=395, parts=[];
  const track = [[-0.978,-0.416],[-0.954,-0.339],[-0.9,-0.293],[-0.833,-0.277],
    [-0.127,-0.277],[-0.048,-0.301],[0.011,-0.376],[0.005,-0.47],[-0.074,-0.548],
    [-0.84,-0.548],[-0.927,-0.521]];
  parts.push(outline('track',track,0.198));
  if(rich) parts.push(line('track',track.slice(2,9).map(([x,y])=>[x,y,-0.198])));
  for (const x of [-0.829,-0.141]) parts.push(line('wheel',ring(x,-0.408,0.198,0.089,0.089)));
  if (rich) for (const x of [-0.634,-0.467,-0.304]) parts.push(line('wheel',ring(x,-0.453,0.198,0.052,0.052)));
  const deck = [[-0.992,-0.206],[-0.992,-0.018],[-0.92,0.063],[-0.622,0.063],
    [-0.582,0.299],[-0.332,0.299],[-0.24,0.091],[-0.202,-0.204]];
  const bucket = [[0.837,-0.151],[0.917,-0.217],[0.903,-0.346],[0.814,-0.419],
    [0.604,-0.407],[0.564,-0.368],[0.677,-0.313],[0.767,-0.166]];
  parts.push(outline('cab',deck,0.161), outline('window',[[-0.554,0.034],[-0.53,0.244],[-0.366,0.244],[-0.302,0.034]],0.161));
  parts.push(outline('boom',[[-0.222,-0.111],[0.03,0.365],[0.399,0.599],[0.455,0.527],
    [0.136,0.248],[-0.15,-0.176]],0.079));
  parts.push(outline('stick',[[0.329,0.606],[0.389,0.677],[0.508,0.52],[0.881,-0.148],
    [0.8,-0.165],[0.359,0.489]],0.115));
  parts.push(outline('bucket',bucket,0.159), cluster('soil',load));
  if (rich) {
    parts.push(outline('bucket',bucket,-0.104));
    for (const [x,y] of [deck[0],deck[3],deck[4],deck[5],bucket[5]]) {
      const scoop=x>0;
      parts.push(line(scoop?'bucket':'cab',[[x,y,scoop?0.159:0.161],[x,y,scoop?-0.104:-0.161]]));
    }
    parts.push(line('cab',deck.slice(0,7).map(([x,y])=>[x,y,-0.161])));
    parts.push(line('piston',piston));
    parts.push(line('stick',[[0.472,0.52,-0.027],[0.867,-0.144,-0.027]]));
  }
  if (full) {
    for(const x of [-0.9,-0.823,-0.746]) parts.push(line('vents',[[x,-0.137,0.161],[x+0.022,-0.013,0.161]]));
    parts.push(line('track',track.slice(0,3).map(([x,y])=>[x,y,-0.198])));
    parts.push(line('boom',[[-0.194,-0.108,-0.052],[0.047,0.332,-0.052],[0.4,0.556,-0.052]]));
    parts.push(line('ram',ram));
  }
  return assemble(parts,n);
}
function digPose(t) {
  const dig=ramp(t,0.15,2.38), scoop=ramp(t,1.68,3.98);
  const raise=ramp(t,3.16,6.17), tip=ramp(t,6.08,8.52);
  return {
    boom:-0.174*dig + 0.62*raise,
    stick:-0.31*scoop-0.315*raise + 0.16*tip,
    bucket:-0.83*scoop + 1.59*tip,
    turn:-0.64*ramp(t,4.14,7.23),
  };
}
function excavate(o, tag, motion) {
  if (tag==='bucket'||tag==='soil') roll(o,motion.bucket,joint[0],joint[1]);
  if (tag==='bucket'||tag==='soil'||tag==='stick') roll(o,motion.stick,hinge[0],hinge[1]);
  if (tag!=='cab' && tag!=='vents' && tag!=='window') roll(o,motion.boom,pivot[0],pivot[1]);
  yaw(o,motion.turn,-0.475,0);
}
export const bagger = body(function* (n) {
  const shape = yield () => excavatorLines(n);
  const pts=colour(shape,{track:[155,170,213],wheel:DIAMOND,window:CYAN,piston:WARM,ram:WARM,
    bucket:ORANGE,stick:[255,184,64],soil:[255,200,139],vents:WARM}, GOLD);
  // Die beiden Enden jedes Zylinders hängen an verschiedenen Teilen.
  const mounts = {piston,ram};
  const hydraulics = shape.tags.map((tag,j) => mounts[tag] && bind(pts[j],mounts[tag]));
  let at=NaN, motion;
  return {pts,hold:9.75,fitTimes:times(9.75),live:(p,j,t,o)=>{
    const tag=shape.tags[j];
    if (at!==t) {
      at=t;
      motion=digPose(t);
      const mount = (p,part) => {
        const q=[...p];
        excavate(q,part,motion);
        return q;
      };
      motion.piston = [mount(piston[0],'cab'), mount(piston[1],'boom')];
      motion.ram = [mount(ram[0],'boom'), mount(ram[1],'stick')];
    }
    if(tag==='soil') {
      const delay=(p[0]-0.71)*3.1;
      const drop=ramp(t,7.16+delay,9.12+delay);
      excavate(o,tag,motion);
      o[0]+=(0.435+(p[0]-0.79)*1.3-o[0])*drop;
      o[1]+=(-0.57+0.3*(p[1]+0.3)-o[1])*drop;
      o[2]+=(0.81+p[2]-o[2])*drop;
      o[3]=ramp(t,1.85+delay,2.46+delay);
    } else if (hydraulics[j]) hydraulics[j](o,motion[tag]);
    else if (tag!=='track' && tag!=='wheel') excavate(o,tag,motion);
    pitch(o,0.097);
    if(p[2]<0) o[3]*=0.56;
  }};
});
