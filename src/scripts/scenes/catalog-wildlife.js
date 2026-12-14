import { sampleOutline } from '../show-geometry.js';
import { roll, pitch } from '../show-motion.js';

// Die fünf Federbögen der Katalogzeichnung enden oberhalb der Halslinie.
// Die Handschwinge folgt der Schulter etwas später als die Armschwinge.
export function dove(points) {
  const wings = points.map(([x, y]) =>
    y > .22 && x > .26 ? -1 : y > -.065 && x < .29 ? 1 : 0);
  return { live(b, j, t, o) {
    const phase = 2.45 * t + .13 * Math.sin(1.13 * t);
    const side = wings[j];
    if (side) {
      const beat = phase + (side < 0 ? .27 : 0);
      const stroke = .5 - .5 * Math.cos(beat);
      // Hauptflügel öffnet nach links, hinterer Flügel fächert nach rechts.
      roll(o, (side > 0 ? .31 : -.235) * stroke, .285, -.066);
      pitch(o, side * .43 * (.5 - .5 * Math.cos(beat - .36)), -.066);
    }
    roll(o, .022 * Math.sin(phase - .68), .18, -.19);
    o[1] += .041 * Math.sin(phase - .9) + .022 * Math.sin(.88 * t);
    o[0] += .029 * Math.sin(.92 * t);
    o[3] = .94 + .09 * Math.cos(phase - b[1] * 1.65);
  } };
}

// Zwei Eckenschnitte glätten die Silhouette. Jede Teilkontur hat ein eigenes
// Budget, damit das einzelne Auge und die hinteren Beine erhalten bleiben.
function stroke(points, count, colour) {
  for (let pass = 0; pass < 2; pass++) {
    const next = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1], b = points[i];
      for (const u of [.25,.75]) next.push(a.map((x, d) => x + (b[d]-x)*u));
    }
    next.push(points.at(-1));
    points = next;
  }
  return sampleOutline([{pts:points,closed:false}],count).map(([x,y])=>[x,y,0,...colour]);
}

export function elephant(n) {
  const k = Math.min(n, 158);
  const ivory = [255,238,215], far = [163,181,223], pearl = [224,233,255];
  const pts = [], parts = [];
  function add(tag, count, colour, path) {
    pts.push(...stroke(path,count,colour));
    parts.push(...Array(count).fill(tag));
  }
  const share = (v) => Math.round(v * (k - 1));
  // Eine leichte Schrittstellung trennt die vier Füße. Die entfernten Beine
  // enden etwas oberhalb der Standlinie und verschwinden hinter dem Bauch.
  add('far',share(.086),far,[[-.15,-.14],[-.12,-.32],[-.14,-.57],[.035,-.57],[.045,-.39],[.01,-.19]]);
  add('far',share(.081),far,[[.27,-.17],[.24,-.34],[.195,-.57],[.36,-.57],[.41,-.38],[.43,-.23]]);
  add('tail',share(.054),pearl,[[.773,.325],[.87,.21],[.89,-.055],[.956,-.195],[.92,-.27]]);
  add('ear',share(.137),pearl,[[-.55,.356],[-.39,.51],[-.17,.54],[-.048,.443],[-.105,.223],[-.19,.047],[-.32,-.027],[-.46,.06],[-.49,.211]]);
  add('trunk',share(.167),pearl,[[-.754,.155],[-.795,-.014],[-.80,-.323],[-.86,-.422],[-.967,-.393],[-1,-.30],[-1.064,-.302],[-1.042,-.476],[-.90,-.568],[-.76,-.527],[-.681,-.367],[-.659,-.106],[-.6,.019]]);
  add('tusk',share(.041),ivory,[[-.52,.045],[-.612,-.079],[-.748,-.124],[-.88,-.073]]);
  add('body',k-pts.length-1,pearl,[
    [-.755,.139],[-.708,.356],[-.575,.493],[-.425,.54],[-.274,.621],
    [-.121,.612],[.08,.544],[.327,.566],[.56,.551],[.717,.453],[.809,.269],
    [.832,.055],[.771,-.217],[.788,-.47],[.836,-.65],[.586,-.65],[.579,-.447],
    [.487,-.27],[.447,-.098],[.269,-.109],[.105,-.095],[-.105,-.05],
    [-.232,-.091],[-.269,-.304],[-.248,-.528],[-.217,-.65],[-.48,-.65],
    [-.457,-.49],[-.485,-.296],[-.463,-.122],[-.529,-.023],[-.605,.016],
  ]);
  pts.push([-.613,.24,0,255,177,76]);
  return {pts, live(b,j,t,o) {
    const breath = Math.sin(1.32*t);
    if (parts[j] === 'trunk') {
      // Das Ende pendelt dem Rüsselansatz nach.
      roll(o, -.104*Math.sin(1.57*t-.56), -.698, .09);
      if (b[1]<-.28) roll(o, -.128*Math.sin(1.57*t-1.13), -.763,-.314);
    } else if (parts[j] === 'ear') {
      roll(o,.062*Math.sin(1.63*t),-.52,.32);
      pitch(o,.24*Math.sin(1.63*t-.36),.32);
    } else if (parts[j] === 'tail') roll(o,.117*Math.sin(2.04*t),.77,.325);
    roll(o,.012*breath,0,-.55);
    o[3] = .93 + .07*Math.cos(1.12*t - 2*b[0]);
  }};
}
