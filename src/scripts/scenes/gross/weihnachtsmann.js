// Three-quarter portrait, y down in tailoring coordinates. Curves are allocated
// by length once. Each strand keeps its identity while the joints move.
import { allot, resample, spline, sstep } from '../../effects/rig2d.js';
import { posedBeat } from '../contour.js';

const velvet = [229, 20, 34], vermilion = [255, 58, 31], ruby = [160, 12, 38];
const fur = [255, 247, 225], silver = [177, 201, 221], shadow = [93, 122, 161];
const gold = [255, 184, 67], brass = [190, 110, 40], skin = [255, 165, 109];
const cheek = [235, 98, 73], leather = [156, 145, 147], pine = [29, 194, 147];

function costume(n) {
  const paths = [];
  let bone = 'head';
  function line(color, xy, count, straight = false) {
    const control = [];
    for (let i = 0; i < xy.length; i += 2) control.push([xy[i],xy[i+1]]);
    const points = straight ? control : spline(control, 6);
    let L = 0;
    for (let i = 1; i < points.length; i++) {
      L += Math.hypot(points[i][0]-points[i-1][0], points[i][1]-points[i-1][1]);
    }
    paths.push({ color, points, L, n: count, bone });
  }

  // Slouch cap. The fold doubles back behind the temple on the far side.
  line(velvet, [-44,48, -42,35, -39,22, -31,13, -17,7, -3,5, 12,9, 19,18, 21,26]);
  line(ruby, [-38,47, -32,37, -29,25, -19,16, -5,12]);
  line(vermilion, [-24,30, -15,19, -7,15, 3,17, 10,17]);
  line(fur, [-25,42, -25,32, -14,26, 0,23, 16,24, 23,28, 22,35], 21);
  line(silver, [-25,42, -12,36, 2,33, 15,33, 22,35], 14);
  bone = 'pom';
  line(fur, [-43,48, -49,52, -47,58, -43,61, -36,60, -34,54, -37,49, -43,48], 11);
  bone = 'head';
  // Brows, narrowed lids, cheek planes and the lit bridge of the nose.
  line(fur, [-11,43, -6,39, 0,39, 4,41], 5);
  line(fur, [11,40, 15,38, 21,39], 4);
  line(skin, [-11,48, -7,45, -1,45, 2,47], 5);
  line(skin, [12,45, 16,43, 20,45], 3);
  line(silver, [-4,48, -1,48], 1);
  line(silver, [14,46, 17,46], 1);
  line(skin, [7,42, 8,47, 12,52, 9,55, 3,54, 2,52], 7);
  line(cheek, [-13,51, -9,54, -3,52], 4);
  line(cheek, [22,44, 21,51, 17,52], 3);
  line(skin, [-19,45, -23,43, -22,52, -17,55], 5);
  line(silver, [-28,43, -31,56, -28,62, -33,68, -28,74]);
  line(shadow, [-25,54, -23,63, -26,69]);
  // The moustache parts over the upper lip. Locks fall at different depths.
  bone = 'beard';
  line(fur, [7,58, 0,57, -8,61, -15,64, -18,61], 9);
  line(fur, [9,58, 14,56, 20,60, 25,59], 6);
  line(cheek, [-2,64, 5,66, 12,63], 5);
  line(fur, [-17,55, -22,65, -19,78, -13,84, -10,94, -4,101, 2,111]);
  line(silver, [-14,69, -11,78, -3,85, -3,94, 1,98]);
  line(fur, [-6,69, -2,76, 8,81, 11,88, 8,98, 10,103]);
  line(silver, [1,70, 9,71, 16,67], 6);
  line(fur, [22,51, 26,61, 25,74, 20,82, 19,89, 11,99, 4,109]);
  line(silver, [21,65, 16,75, 12,78]);
  line(shadow, [-21,76, -24,84, -18,94, -10,99]);

  bone = 'coat';
  // Turned collar, oblique lapels and fur edging over the convex front.
  line(fur, [-30,65, -41,73, -40,83, -29,92, -22,100, -11,107, 3,118]);
  line(silver, [-31,73, -34,81, -26,87, -19,94, -10,99]);
  line(fur, [26,61, 34,66, 38,77, 32,90, 24,102, 18,119]);
  line(silver, [27,77, 29,83, 24,92, 16,99]);
  line(velvet, [-46,92, -43,107, -46,118, -44,129, -49,144, -56,165, -58,185, -63,200]);
  line(velvet, [40,82, 44,97, 49,112, 47,129, 53,149, 54,168, 60,186, 60,196]);
  line(vermilion, [-38,95, -30,105, -13,114]);
  line(ruby, [-39,108, -30,114, -21,117]);
  line(vermilion, [42,98, 36,108, 27,116]);
  line(ruby, [-42,136, -28,141, -15,140]);
  line(velvet, [-35,144, -38,161, -48,181, -51,201]);
  line(vermilion, [-17,143, -25,161, -28,176, -38,199]);
  line(ruby, [-11,153, -11,171, -16,192, -23,203]);
  line(velvet, [-4,151, -3,168, -7,188, -7,205]);
  line(vermilion, [31,143, 38,164, 40,183, 47,199]);
  line(ruby, [41,139, 48,165, 46,172]);
  line(fur, [7,141, 9,158, 9,182, 5,207]);
  line(silver, [20,141, 22,157, 21,184, 16,206]);
  line(gold, [26,140, 28,163, 26,190, 21,205]);
  line(gold, [13,148, 15,178, 11,199], 5);
  line(fur, [-63,200, -44,204, -15,208, 12,209, 39,205, 60,196]);
  line(silver, [-63,200, -64,212, -45,216, -10,221, 12,220, 39,216, 63,208, 60,196]);
  // Worn leather belt and rectangular buckle in perspective.
  for (const y of [122,135]) {
    line(leather, [-45,y-6, -29,y-2, -8,y, 3,y]);
    line(shadow, [25,y, 38,y-2, 48,y-6]);
  }
  line(gold, [3,121, 24,120, 25,135, 4,136, 3,121], 19, true);
  line(brass, [11,129, 24,128], 4);
  line(brass, [-34,124, -13,128], 4);

  bone = 'wave';
  line(velvet, [32,64, 46,66, 63,73, 71,60, 74,48]);
  line(vermilion, [41,86, 56,99, 68,102, 79,98, 91,80, 104,55]);
  line(ruby, [44,73, 62,81, 67,85, 74,78]);
  line(velvet, [51,86, 66,94, 76,90, 83,81]);
  line(vermilion, [75,69, 84,62, 93,64]);
  line(fur, [72,47, 80,52, 94,57, 104,56, 108,43]);
  line(silver, [72,47, 76,34, 86,40, 99,44, 108,43]);
  bone = 'glove';
  // Open glove, separated fingers and the thumb opposed to the palm.
  line(fur, [82,36, 79,28, 73,20, 74,17, 81,20, 85,25], 8);
  line(fur, [85,25, 81,10, 83,6, 86,9, 90,19], 9);
  line(silver, [91,19, 91,4, 94,2, 96,5, 96,18], 10);
  line(fur, [99,18, 101,7, 105,7, 103,21], 8);
  line(silver, [105,22, 110,15, 112,18, 104,32, 99,41], 9);
  line(shadow, [87,25, 92,29, 93,36], 4);
  line(silver, [91,23, 97,25, 102,24], 3);

  bone = 'carry';
  line(velvet, [-39,72, -53,77, -63,92, -68,108, -74,116, -81,141]);
  line(vermilion, [-47,103, -49,116, -54,129, -53,143]);
  line(ruby, [-47,84, -57,98, -56,110, -64,128]);
  line(velvet, [-72,122, -65,118, -56,118]);
  line(fur, [-82,137, -69,143, -54,142, -53,156, -67,158, -84,153, -82,137]);
  line(silver, [-77,156, -78,163, -73,170, -64,170, -59,160]);
  line(fur, [-70,159, -67,165, -63,163], 4);
  bone = 'gift';
  line(gold, [-71,177, -82,173, -90,165, -82,163, -71,177, -62,170, -58,174, -68,178], 16);
  line(pine, [-105,180, -80,175, -60,182, -61,211, -87,217, -106,209, -105,180], 32, true);
  line(pine, [-105,180, -86,187, -60,182], 11, true);
  line(pine, [-86,187, -87,217], 7);
  line(gold, [-96,213, -95,184, -72,179], 12, true);
  line(gold, [-96,178, -74,185, -75,215], 12, true);

  bone = 'legs';
  // A forward right boot bears the weight. The other turns out and recedes.
  line(velvet, [-45,217, -43,225, -44,230, -33,234, -13,233, -8,221]);
  line(ruby, [-36,219, -26,225, -15,226]);
  line(velvet, [10,221, 12,229, 9,236, 28,239, 42,235, 42,216]);
  line(ruby, [19,223, 28,230, 36,225]);
  line(leather, [-43,233, -45,245, -44,254, -54,260, -65,265, -64,271, -40,271, -18,269, -18,258, -21,250, -16,235]);
  line(shadow, [-38,238, -37,253, -45,262, -57,265]);
  line(brass, [-43,249, -24,253], 5);
  line(leather, [11,238, 15,252, 12,263, 14,277, 32,278, 54,278, 56,271, 48,265, 39,259, 38,240]);
  line(shadow, [31,243, 30,254, 36,266, 49,271]);
  line(brass, [17,256, 36,253], 5);
  line(silver, [17,272, 32,273, 52,272]);

  const { counts } = allot(paths,n);
  const pts = [], bones = [];
  paths.forEach(({ points, color, bone }, i) => {
    for (const [x,y] of resample(points, counts[i], false)) {
      const dome = radius => Math.sqrt(Math.max(0, 1-(x/radius)**2));
      let z;
      if (bone === 'coat') z = 42*dome(50 + 0.12*(y-120)) + 6*Math.sin(y*0.047+x*0.2);
      else if (bone === 'head') z = 12 + 23*dome(25) - 0.22*x + (y < 34 ? -10 : 0);
      else if (bone === 'beard') z = 24 + 19*dome(27) + 0.17*(y-65);
      else if (bone === 'pom') z = -6;
      else if (bone === 'gift') z = 28 - 0.67*Math.abs(x+86);
      else if (bone === 'legs') z = (x > 0 ? 13 : -6) + Math.max(0,y-256)*0.82;
      else if (bone === 'carry') z = -6 + 0.23*(y-75);
      else z = 6 + 0.31*(89-y);
      const light = 0.93 + 0.07*Math.sin(x*0.085+y*0.036);
      pts.push([x,y,z, ...color.map(v => Math.round(v*light))]);
      bones.push(bone);
    }
  });
  return { pts, bones };
}

function santaWave(n, caption) {
  const { pts, bones } = costume(n);
  const sin = Math.sin;
  let last, lean, nod, hand, forearm, shoulder, breath, swing, turn, curl;
  function pose(t) {
    last = t;
    const wave = 2.45*t + 0.26*sin(1.3*t);
    lean = 0.021*sin(1.12*t - 0.4);
    nod = 0.048*sin(1.12*t - 1.15) - 0.028*sin(2.24*t);
    shoulder = 0.036*sin(1.12*t + 0.68);
    forearm = 0.165*sin(wave);
    hand = 0.245*sin(wave - 0.68);
    curl = 0.5 + 0.5*sin(wave - 1.17);
    swing = 0.048*sin(1.12*t - 1.7);
    breath = sin(1.7*t);
    turn = 0.092*sin(0.65*t - 0.6);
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
      if (bone === 'glove' || bone === 'wave') {
        if (bone === 'glove') {
          // A slight flex at the knuckles trails the change of direction.
          const flex = curl*sstep((25-y)/21);
          z += 7*flex;
          y += 2.4*flex;
          pivot(91,40,hand);
        }
        pivot(69,86,forearm*sstep((x-42)/22));
        pivot(37,77,shoulder*sstep((x-32)/16));
        z += 13*sstep((77-y)/54) + 4*sin(2.45*t)*sstep((x-40)/24);
      } else if (bone === 'carry' || bone === 'gift') {
        if (bone === 'gift') pivot(-69,170,swing);
        // Open the elbow enough for the package to clear the coat on its backswing.
        x -= 12*sstep((p[1]-86)/66);
        pivot(-40,78,-0.6*shoulder);
      } else if (bone === 'head' || bone === 'beard' || bone === 'pom') {
        if (bone === 'pom') pivot(-36,31,0.04*sin(1.12*t-0.8));
        if (bone === 'beard') {
          const tip = sstep((y-60)/41);
          // Only the tips give slightly as the head shifts its weight.
          x += 0.5*sin(1.12*t-0.45*tip)*tip;
          z += 7*tip;
        }
        pivot(0,77,nod);
        y += 1.2*breath;
      } else if (bone === 'coat') {
        x *= 1 + 0.018*breath;
        z += 1.2*breath;
      }
      const weight = sstep((235-y)/45);
      pivot(0,212,lean*weight);
      x -= 1.8*sin(1.12*t)*weight;
      const a = turn*weight, c = Math.cos(a), s = sin(a);
      o[0] = (x*c + z*s) / 137;
      o[1] = (139-y) / 137;
      o[2] = (z*c - x*s) / 137;
      o[3] = 0.92 + 0.09*sin(2*t - p[1]*0.045);
    },
  }, 10)] };
}
export const builders = { santaWave };
