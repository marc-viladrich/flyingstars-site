// Handgezeichnete Konturen im Bildkoordinatensystem (0–100, y nach unten).
// Die Farbreferenzen wählen je Strich einen Farbton aus derselben Katalogvariante.
function bezier(start, ...segments) {
  const points = [start];
  for (const [x1, y1, x2, y2, x3, y3] of segments) {
    const [x0, y0] = points.at(-1);
    for (let i = 1; i <= 24; i++) {
      const t = i / 24, u = 1 - t;
      points.push([
        u ** 3 * x0 + 3 * u ** 2 * t * x1 + 3 * u * t ** 2 * x2 + t ** 3 * x3,
        u ** 3 * y0 + 3 * u ** 2 * t * y1 + 3 * u * t ** 2 * y2 + t ** 3 * y3,
      ]);
    }
  }
  return points;
}

const ellipse = (cx, cy, rx, ry, start = 0, end = 360) => Array.from({ length: 121 }, (_, i) => {
  const a = (start + (end - start) * i / 120) * Math.PI / 180;
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
});
const loop = (points, rgb) => ({ points: points.slice(0, -1), closed: true, rgb });
const line = (points, rgb) => ({ points, rgb });
const dot = (x, y) => ({ points: [[x, y]] });
const cross = (x, y, rgb) => [
  line([[x - 3, y], [x + 3, y]], rgb), line([[x, y - 3], [x, y + 3]], rgb),
];
const white = [239, 245, 255], ice = [154, 227, 255], violet = [193, 168, 255];
const gold = [255, 255, 207], amber = [255, 242, 170], red = [250, 110, 120];
const beerBlue = [15, 64, 134], foam = [255, 239, 206], beak = [255, 129, 0];

export const contours = {
  diskokugel: [
    loop(ellipse(50, 53, 28, 28), white),
    line([[50, 4], [50, 25]], white),
    line(ellipse(50, 53, 27, 6, 0, 180), ice),
    line(ellipse(50, 41, 23, 4, 0, 180), violet),
    line(ellipse(50, 64, 25, 5, 0, 180), violet),
    line(ellipse(50, 53, 11, 28, -90, 90), ice),
    line(ellipse(50, 53, 11, 28, 90, 270), ice),
    ...cross(12, 37, violet), ...cross(87, 38, ice), ...cross(80, 82, violet), dot(20, 73),
  ],
  bierkrug: [
    line(bezier([25, 25], [25, 43, 22, 82, 29, 89], [36, 97, 65, 97, 73, 89], [80, 82, 77, 43, 77, 25]), beerBlue),
    line(bezier([25, 25], [25, 13, 35, 13, 41, 17], [43, 8, 56, 8, 60, 15], [68, 11, 77, 17, 77, 25]), white),
    line(bezier([25, 25], [34, 23, 38, 29, 46, 26], [56, 22, 64, 28, 77, 25]), white),
    line(bezier([77, 38], [101, 32, 101, 77, 78, 79]), amber),
    line(bezier([78, 48], [91, 43, 91, 67, 78, 69]), amber),
    line([[38, 46], [38, 78]], foam), line([[62, 46], [62, 78]], foam),
  ],
  biene: [
    loop(ellipse(50, 58, 14, 22), gold), loop(ellipse(50, 32, 8, 7), gold),
    line(bezier([38, 48], [45, 52, 55, 52, 62, 48]), amber),
    line(bezier([37, 59], [44, 64, 56, 64, 63, 59]), amber),
    line(bezier([40, 70], [45, 73, 55, 73, 60, 70]), amber),
    line(bezier([37, 54], [18, 44, 4, 32, 8, 44], [12, 56, 26, 65, 37, 54]), violet),
    line(bezier([63, 54], [82, 44, 96, 32, 92, 44], [88, 56, 74, 65, 63, 54]), violet),
    line(bezier([46, 26], [44, 23, 44, 21, 41, 19]), ice),
    line(bezier([54, 26], [56, 23, 56, 21, 59, 19]), ice),
  ],
  elefant: [
    line(bezier([26, 38], [29, 24, 46, 26, 58, 26], [69, 26, 76, 21, 84, 29], [90, 37, 88, 49, 82, 62],
      [82, 69, 83, 78, 82, 81], [80, 85, 75, 85, 73, 81], [72, 75, 73, 69, 69, 66],
      [60, 69, 51, 70, 44, 68], [44, 72, 44, 79, 43, 82], [40, 85, 35, 85, 33, 81],
      [32, 75, 35, 70, 35, 65], [31, 63, 29, 67, 26, 72], [24, 80, 17, 86, 13, 79],
      [10, 72, 13, 67, 16, 61], [19, 56, 15, 51, 19, 45], [20, 42, 23, 40, 26, 38]), white),
    line(bezier([32, 37], [45, 34, 48, 42, 43, 52], [41, 59, 36, 60, 32, 58]), ice),
    line(bezier([87, 39], [94, 41, 96, 49, 96, 54]), white),
    line(bezier([19, 56], [24, 58, 29, 56, 31, 53]), ice), dot(27, 45),
  ],
  marienkaefer: [
    loop(ellipse(50, 60, 28, 29), red),
    line(bezier([34, 36], [35, 22, 65, 22, 66, 36]), red),
    line([[50, 38], [50, 87]], red),
    ...[[37, 54], [63, 54], [37, 70], [63, 70]].map(([x, y]) => loop(ellipse(x, y, 4.8, 4.8), gold)),
    ...[[-1, 1], [1, 1], [-1, 2], [1, 2], [-1, 3], [1, 3]].map(([s, i]) =>
      line(bezier([50 + s * 25, 39 + i * 10], [50 + s * 28, 39 + i * 10, 50 + s * 35, 34 + i * 13, 50 + s * 39, 30 + i * 15]), violet)),
    line(bezier([42, 26], [41, 23, 36, 19, 33, 17]), violet),
    line(bezier([58, 26], [59, 23, 64, 19, 67, 17]), violet),
  ],
  taube: [
    line(bezier([61, 48], [64, 39, 68, 31, 74, 30], [82, 28, 85, 33, 88, 36], [88, 38, 85, 39, 82, 40],
      [79, 52, 76, 63, 66, 68], [58, 74, 50, 73, 44, 77], [36, 82, 31, 86, 26, 85],
      [21, 84, 15, 79, 19, 77], [28, 73, 38, 70, 45, 65]), ice),
    line(bezier([45, 65], [43, 60, 46, 53, 45, 49], [35, 44, 30, 30, 31, 16], [47, 19, 58, 30, 61, 48]), white),
    line(bezier([50, 47], [46, 43, 43, 36, 42, 30]), white),
    line(bezier([87, 37], [91, 37, 95, 34, 97, 30]), gold),
    line(bezier([92, 35], [90, 31, 92, 28, 94, 27]), gold), dot(79, 32),
  ],
};
