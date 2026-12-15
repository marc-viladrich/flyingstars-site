// Local coordinates are in costume units, y down. Allocate whole strands once,
// then pose them with the same material coordinates throughout the wave.
import { allot, resample, spline, sstep } from '../../effects/rig2d.js';
import { posedBeat } from '../contour.js';

const red = [255, 31, 48], scarlet = [255, 84, 51], wine = [186, 23, 64];
const snow = [255, 245, 223], ice = [131, 203, 255], gold = [255, 176, 46];
const skin = [255, 147, 91], blue = [76, 115, 216], jade = [24, 231, 170];

function costume(n) {
  const paths = [];
  let bone = 'head';
  function line(color, xy, closed = false, fixed) {
    const control = [];
    for (let i = 0; i < xy.length; i += 2) control.push([xy[i], xy[i + 1]]);
    const points = spline(control, 6, closed);
    // Place the gift outside the hem and the thumb clear of the pom
    // before distributing the LEDs by arc length.
    for (const p of points) {
      if (bone === 'carry') p[0] -= 27*sstep((p[1]-69)/49);
      if (bone === 'gift') p[0] -= 27;
      if (bone === 'wave' || bone === 'mitten') p[0] += 10*sstep((p[0]-36)/24);
    }
    let L = 0;
    for (let i = closed ? 0 : 1; i < points.length; i++) {
      const [x,y] = points[i-1] ?? points.at(-1);
      L += Math.hypot(x - points[i][0], y - points[i][1]);
    }
    paths.push({ color, points, L, closed, n: fixed, bone });
  }
  function oval(c, x, y, w, h, count) {
    const xy = [];
    for (let j = 0; j < 12; j++) {
      const a = j * Math.PI / 6;
      xy.push(x + w * Math.cos(a), y + h * Math.sin(a));
    }
    line(c, xy, true, count);
  }

  // Folded cap, double fur band and a weighted pom on the low side.
  line(red, [-26,30, -23,18, -14,9, -1,5, 14,7, 27,13, 37,25, 39,34, 30,32, 19,25]);
  line(scarlet, [-16,26, -11,17, -2,12, 8,12]);
  line(wine, [4,23, 13,18, 19,19, 26,25]);
  line(snow, [-28,32, -19,27, -2,25, 16,27, 27,33, 25,41, 13,37, -2,35, -17,37, -28,42], true);
  bone = 'pom';
  oval(snow, 39,40, 6.5,6.5);
  bone = 'head';
  // Smile, cheeks, half-moon spectacles and expressive brows.
  for (const s of [-1,1]) {
    line(skin, [s*24,42, s*26,47, s*24,54, s*21,57]);
    line(snow, [s*5,42, s*11,40, s*17,42], false, 5);
    line(ice, [s*10,46, s*12,46], false, 2);
    line(gold, [s*5,49, s*8,53, s*15,53, s*19,48, s*23,47], false, 7);
    line(skin, [s*16,56, s*20,55], false, 2);
    line(snow, [s*2,57, s*8,57, s*14,60, s*20,60, s*16,64, s*10,65, s*3,62]);
  }
  oval(skin, 0,52.5, 4.2,3.3, 8);
  line(red, [-8,67, -4,70, 2,71, 8,67], false, 7);
  bone = 'beard';
  line(snow, [-27,46, -32,56, -30,65, -33,71, -26,80, -23,88, -15,91, -7,98, 0,97,
    5,102, 14,94, 21,92, 24,85, 31,79, 30,72, 34,66, 31,54, 27,47]);
  line(ice, [-25,58, -22,69, -16,74, -12,82, -4,86]);
  line(snow, [-24,75, -20,82, -13,86, -7,92, 0,93]);
  line(snow, [-8,75, -2,78, 4,77, 12,72]);
  line(ice, [2,82, 9,85, 17,78, 22,74, 25,66]);
  line(snow, [5,94, 11,88, 17,87, 22,81]);

  bone = 'coat';
  // Rounded panels meet under a broad belt. The white trim follows the belly.
  for (const s of [-1,1]) {
    line(red, [s*37,91, s*39,105, s*45,124, s*49,145, s*48,155]);
    line(scarlet, [s*33,97, s*36,110, s*37,118]);
    line(wine, [s*35,137, s*39,146, s*38,156]);
    line(snow, [s*34,75, s*39,82, s*32,93, s*19,101, s*11,111]);
    line(red, [s*29,98, s*22,108, s*21,119]);
    line(red, [s*22,139, s*23,151, s*27,158]);
  }
  line(snow, [-5,104, -5,114, -5,120]);
  line(snow, [5,105, 5,113, 5,120]);
  for (const y of [109,117,145,154]) oval(gold,0,y,1.8,1.8,4);
  line(snow, [-6,140, -6,159]); line(snow, [6,140, 6,159]);
  for (const y of [125,134]) {
    const w = y === 125 ? 43 : 46;
    line(blue, [-w,y-5, -31,y-2, -13,y]);
    line(blue, [13,y, 31,y-2, w,y-5]);
  }
  line(gold, [-10,123, 10,123, 10,136, -10,136], true);
  line(gold, [1,129, 10,129]);
  line(snow, [-48,154, -31,159, 0,162, 31,159, 48,154, 49,164, 32,169, 0,172, -32,169, -49,164], true);

  // The sleeve bends at the elbow. The mitten rolls independently at the wrist.
  bone = 'wave';
  line(red, [33,69, 45,67, 55,69, 59,58, 60,49]);
  line(red, [39,93, 56,98, 72,93, 81,79, 84,52]);
  line(scarlet, [45,88, 57,90, 70,83, 75,65]);
  line(wine, [45,75, 55,79, 65,75]);
  line(snow, [57,48, 65,46, 83,48, 89,53, 86,63, 71,60, 57,58], true);
  bone = 'mitten';
  line(red, [62,45, 54,36, 54,30, 59,29, 65,34, 65,19, 71,13, 80,14, 86,21, 86,33, 82,46]);
  line(scarlet, [69,31, 70,23, 75,19, 80,22]);
  line(gold, [71,39, 78,35], false, 3);

  bone = 'carry';
  line(red, [-32,69, -43,69, -57,81, -66,100, -65,116]);
  line(red, [-39,88, -47,98, -44,108, -43,116]);
  line(scarlet, [-43,78, -55,91, -57,103]);
  line(snow, [-68,112, -46,108, -41,115, -42,120, -66,124, -70,120],true);
  line(red, [-65,126, -62,133, -54,136, -48,130, -44,124, -49,123, -55,129]);
  bone = 'gift';
  line(jade, [-78,149, -39,145, -37,171, -76,175],true);
  line(jade, [-78,155, -40,151]);
  line(gold, [-63,148, -60,173]); line(gold, [-56,147, -53,172]);
  line(gold, [-60,146, -71,143, -72,137, -65,137, -59,145, -52,138, -47,141, -55,145]);

  // Cuffed trousers, planted boots and turned-up toes.
  bone = 'legs';
  for (const s of [-1,1]) {
    const mirror = a => a.map((v,i) => i%2 ? v : s*v);
    line(red, mirror([5,174, 7,181, 9,189]));
    line(red, mirror([36,171, 37,179, 36,187]));
    line(wine, mirror([17,175, 18,182, 23,186]));
    line(snow, mirror([7,189, 24,190, 38,187, 39,195, 25,198, 9,197]), true);
    line(ice, mirror([12,199, 11,210, 8,218, 11,225, 47,225, 51,219, 47,213, 37,209, 34,198]));
    line(blue, mirror([17,202, 17,212, 24,217, 44,217]));
    line(gold, mirror([13,228, 29,229, 47,228]));
  }
  const { counts } = allot(paths,n);
  const pts = [], bones = [];
  paths.forEach(({ points, color, closed, bone }, i) => {
    for (const [x,y] of resample(points, counts[i], closed)) {
      const head = ['head','beard','pom'].includes(bone);
      const z = head ? 14 + 17 * Math.sqrt(Math.max(0, 1 - (x/34)**2)) :
        bone === 'coat' ? 34 * Math.sqrt(Math.max(0, 1 - (x/51)**2)) :
        bone === 'legs' ? 7 + 0.6 * (y-190) : bone === 'gift' ? 23 : 8;
      pts.push([x,y,z,...color]);
      bones.push(bone);
    }
  });
  return { pts, bones };
}

function santaWave(n, caption) {
  const { pts, bones } = costume(n);
  const sin = Math.sin;
  let last, lean, nod, hand, forearm, shoulder, breath, swing, turn;
  function pose(t) {
    last = t;
    const wave = 2.45*t + 0.26*sin(1.3*t);
    lean = 0.035*sin(1.12*t - 0.4);
    nod = 0.075*sin(1.12*t - 1.15) - 0.028*sin(2.24*t);
    shoulder = 0.063*sin(1.12*t + 0.68);
    forearm = 0.165*sin(wave);
    hand = 0.245*sin(wave - 0.68);
    swing = 0.081*sin(1.12*t - 1.7);
    breath = sin(1.7*t);
    turn = 0.13*sin(0.65*t - 0.6);
  }
  return { beats: [posedBeat({
    pts, caption, drones: n, shimmer: false,
    live(p, j, t, o) {
      if (t !== last) pose(t);
      const bone = bones[j];
      let [x,y,z] = p;
      function pivot(cx,cy,a) {
        const c = Math.cos(a), s = sin(a), dx = x - cx, dy = y - cy;
        x = cx + c*dx - s*dy; y = cy + s*dx + c*dy;
      }
      if (bone === 'mitten' || bone === 'wave') {
        if (bone === 'mitten') pivot(82,49,hand);
        pivot(76,83,forearm*sstep((x-42)/22));
        pivot(35,81,shoulder*sstep((x-32)/16));
        z += 13*sstep((77-y)/54) + 4*sin(2.45*t)*sstep((x-40)/24);
      } else if (bone === 'carry' || bone === 'gift') {
        if (bone === 'gift') pivot(-85,134,swing);
        pivot(-36,80,-0.6*shoulder);
      } else if (bone === 'head' || bone === 'beard' || bone === 'pom') {
        if (bone === 'pom') pivot(33,28,0.2*sin(2.24*t-0.8));
        if (bone === 'beard') {
          const tip = sstep((y-60)/41);
          x += 2.4*sin(2.24*t-1.6*tip)*tip;
          z += 7*tip;
        }
        pivot(0,77,nod);
        y += 1.2*breath;
      } else if (bone === 'coat') {
        x *= 1 + 0.018*breath;
        z += 1.2*breath;
      }
      const weight = sstep((208-y)/45);
      pivot(0,175,lean*weight);
      x -= 1.8*sin(1.12*t)*weight;
      const a = turn*weight, c = Math.cos(a), s = sin(a);
      o[0] = (x*c + z*s) / 110;
      o[1] = (116-y) / 110;
      o[2] = (z*c - x*s) / 110;
      o[3] = 0.92 + 0.09*sin(2*t - p[1]*0.045);
    },
  }, 10)] };
}
export const builders = { santaWave };
