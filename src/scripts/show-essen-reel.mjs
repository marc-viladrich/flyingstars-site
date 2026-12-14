// Frühlingsfest Essen, nur Kurzschnitt. Die Flugspur läuft auf der Originaluhr.
// Die Lichtuhr liest wenige markante Farbzustände und überblendet sie pro LED.
// [Zeit im Clip, Zeit der Lichtvorlage, optionaler Radius in Farbbildern]
// Ein kurzer Mittelwert beruhigt gegenläufige Lauflichter (Planet und Ring).
const LIGHTS = {
  f01: [
    [11, 11],
    [14, 14],
    [17.6, 17.6],
    [21, 20, 2],
    [26, 23, 2],
    [31.6, 25, 2],
  ],
  f02: [
    [3.9, 5, 3],
    [8, 8, 4],
    [13.5, 12.5],
    [17.8, 13.2],
  ],
  f04: [
    [4.7, 4.5],
    [8.4, 6.5],
    [11.5, 7.65],
  ],
  f05: [
    [3.7, 3.5, 3],
    [9, 8, 4],
    [13.4, 13.3, 4],
    [17, 17, 3],
  ],
  f09: [
    [18.8, 18.8],
    [21, 21],
    [28, 27, 3],
    [34, 34, 2],
    [40.4, 40, 4],
    [60, 60],
    [63, 63, 2],
    [66, 66, 2],
    [69.8, 69.8],
  ],
  f11: [
    [7, 7],
    [9, 7.25],
    [11, 7.375],
    [13.2, 7.5],
    [16.2, 7.625],
  ],
};

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const mix = (a, b, u) => a + (b - a) * u;

function lightFrame(clip, [time, source, radius = 0]) {
  const { K, col, colFps } = clip;
  const colors = new Float32Array(3 * K);
  for (let j = 0; j < K; j++) {
    // Die weiße Wortmarke schreibt sich unabhängig vom Farbverlauf im Logo.
    const lettering = clip.id === 'f11' && !col[8 * colFps * K + j];
    const frame = Math.round((lettering ? time : source) * colFps);
    for (let i = frame - radius; i <= frame + radius; i++) {
      const rgb = col[i * K + j],
        weight = 1 / (2 * radius + 1);
      colors[3 * j] += (rgb >> 16) * weight;
      colors[3 * j + 1] += ((rgb >> 8) & 255) * weight;
      colors[3 * j + 2] += (rgb & 255) * weight;
    }
  }
  return { time, colors };
}

// Die Pupille ist eine dunkle Aussparung in einem festen LED-Raster. Vier
// Blickrichtungen stammen aus dem Original. Die Iris folgt kontinuierlich,
// während die Punkte am Ende auf ihren echten Flugbahnen auseinanderweichen.
function eye({ pos, col, K, colFps }) {
  function pupil(time) {
    const start = Math.round(time * colFps) * K;
    let x = 0,
      y = 0,
      n = 0;
    for (let j = 0; j < K; j++)
      if (!col[start + j]) {
        x += pos[3 * j];
        y += pos[3 * j + 1];
        n++;
      }
    return n ? [x / n, y / n] : null;
  }
  const center = pupil(0),
    left = pupil(8.5),
    right = pupil(4),
    up = pupil(18.5);
  if (!center || !left || !right || !up) return null;
  return (t, out) => {
    const look = ease((t - 1.6) / 2.8),
      across = ease((t - 5.8) / 3.2);
    const reset = ease((t - 9.6) / 2.5),
      rise = ease((t - 13.2) / 5.8);
    const blink = ease((t - 9.4) / 1.14) - ease((t - 10.65) / 1.55);
    const coord = (i) => mix(mix(mix(mix(center[i], left[i], look), right[i], across), center[i], reset), up[i], rise);
    const cx = coord(0),
      cy = coord(1);
    for (let j = 0, o = 0; j < K; j++, o += 6) {
      const x = pos[3 * j],
        y = pos[3 * j + 1],
        r = Math.hypot(x - cx, y - cy);
      // Radien und Farbwerte aus dem zentrierten Auge. Die weiche Kante
      // zwischen zwei Reihen vermeidet harte LED-Sprünge beim Blickwechsel.
      const white = ease((r - 0.254) / 0.043),
        red = ease((r - 0.305) / 0.076);
      out[o + 2] = mix(216 * white, 186, red);
      out[o + 3] = mix(138 + 93 * white, 47, red);
      out[o + 4] = mix(255, 47, red);
      const lid = 0.43 - 0.84 * blink - 0.55 * (x - center[0]) ** 2;
      // Die im Raster verbliebenen LEDs verglimmen zuerst. Die wandernden
      // Lichtpunkte bleiben bis zum Wechsel auf ihren Originalbahnen sichtbar.
      const distance = Math.hypot(out[o] - x, out[o + 1] - y);
      const scatter = 1 - ease((t - 16.5) / 4) * (1 - ease(distance / 0.105)) * 0.9;
      out[o + 5] = ease((r - 0.134) / 0.043) * ease((lid - y + center[1]) / 0.053) * scatter;
    }
  };
}

const peak = (frame, j) => Math.max(frame[3 * j], frame[3 * j + 1], frame[3 * j + 2]);

export function createEssenEffect(clip) {
  if (clip.id === 'f08') return eye(clip);
  const plan = LIGHTS[clip.id];
  if (!plan) return null;
  const keys = plan.map((key) => lightFrame(clip, key));
  return (t, out) => {
    let i = 1;
    while (i < keys.length - 1 && t > keys[i].time) i++;
    const a = keys[i - 1],
      b = keys[i],
      u = ease((t - a.time) / (b.time - a.time));
    for (let j = 0, o = 0; j < clip.K; j++, o += 6) {
      const r = mix(a.colors[3 * j], b.colors[3 * j], u);
      const g = mix(a.colors[3 * j + 1], b.colors[3 * j + 1], u);
      const blue = mix(a.colors[3 * j + 2], b.colors[3 * j + 2], u);
      // Auch bei Komplementärfarben bleibt die Helligkeit zwischen den
      // Farbständen erhalten (insbesondere beim Logo).
      const gain = mix(peak(a.colors, j), peak(b.colors, j), u) / Math.max(1, r, g, blue);
      out[o + 2] = r * gain;
      out[o + 3] = g * gain;
      out[o + 4] = blue * gain;
      out[o + 5] = Math.min(1, Math.max(r, g, blue) / 30);
    }
  };
}
