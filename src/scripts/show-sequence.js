import { lightSize } from './show-light-size.mjs';
// Showfolge einer Fallstudie (CaseStudy.astro). Marc, 02.12.2026: die Show ist das Hauptinterface, oben im Kopf mit den
// Motiven als Karten; darunter erzählt die Geschichte mit denselben Animationen statt Fotos (wie die Blog-Szenen).
// Daten: je Szene ein Ausschnitt aus der echten Showdatei (public/media/projekte/<slug>/showfolge/<id>.fsb, Format 3 aus
// showfolge-export.py, show-data.js), mit Aufbau aus der Wolke und Auflösen in die Wolke; lange Szenen als Kopf + Teil 2
// (`part`, ohne eigene Karte). Jede Drohne spielt ihre Originalspur.
// Übergänge (Runde 4, Marc: „die gedimmte Wolke sollte smoothly übergehen in die nächste Shape … dann kommt ein Cut“):
// - Folgt eine Szene in der Show direkt (from = to der vorigen), läuft die Wiedergabe ohne Naht weiter. Alle Ausschnitte
//   einer Show liegen in einem gemeinsamen Rahmen (frame: "show"); die Kamera gleitet zum Rahmen des neuen Motivs, statt zu
//   springen, ebenso Helligkeit und Tempo (vorher rastete z. B. der Bokkenrijders-Schriftzug ein).
// - Im Erzählteil: Lichtwelle am fertigen Motiv, neuer Rahmen im dunklen Schnitt.
// - Sonst und bei Karten: Überblendung. Beide Ausschnitte laufen weiter, jede Drohne geht von ihrem Platz
//   in der alten Wolke zu ihrem Platz in der neuen; wer nur auf einer Seite leuchtet, blendet an Ort und Stelle ein oder aus.
// Tempo je Show und Szene (index.speed, scene.speed), Wolken- und Dunkelphasen schneller (index.gapSpeed, scene.gaps).
// Bewegung nur, solange die Bühne sichtbar ist, die Seite nicht pausiert (Kopfzeile, eigener Knopf) und keine reduzierte
// Bewegung gewünscht ist; dann steht je Szene ihr Standbild, Karten und Schritte wechseln es ohne Überblendung.
import { createCameraTravel, mixTracks, resetAfterDip, sharedFrames } from './show-sequence-transition.mjs';
import { createSweep } from './show-reel-sweep.mjs';
import { createStorySweep, STORY_WAVE, storyWindows } from './show-story.mjs';
import { teaserDirection, moveCamera, highlightReel, reelScenes, reelNextScene } from './show-sequence-direction.mjs';
import { createTrackSampler } from './show-data.js';
import { decodeClip, warmClipDecoder } from './show-clip-decoder.js';
import { showFrameScheduler } from './show-frame.js';
import { readMotionPolicy } from './motion-policy.ts';
import { PACE_CAPS, advancePacedStep, advanceSceneTime, createFrameStep, firstStandStart, lastStandEnd, lightAt, pacedRate } from './show-sequence-time.mjs';

const XF = 1.8, XF_PACED = 1.1, CAM = 0.55, RATE = 0.45, RATE_PACED = 0.12, FIRST_PREFETCH_LEAD = 3, REEL_PREFETCH_LEAD = 2.5;
const smooth = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const reduceQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const reduce = () => Boolean(reduceQuery?.matches);

const sprites = new Map();
const MAX_SPRITES = 2048;
function combinedSprite(r, g, b, dotRatio) {
  const qr = r >> 4, qg = g >> 4, qb = b >> 4;
  const qd = Math.min(31, Math.max(1, Math.round(dotRatio * 40)));
  const key = (((qr << 8) | (qg << 4) | qb) << 5) | qd;
  let s = sprites.get(key);
  if (s) return s;
  const R = 32;
  const cr = qr * 16 + 8, cg = qg * 16 + 8, cb = qb * 16 + 8;
  s = document.createElement('canvas');
  s.width = s.height = R * 2;
  const x = s.getContext('2d');
  const gr = x.createRadialGradient(R, R, 0, R, R, R);
  gr.addColorStop(0, `rgba(${cr},${cg},${cb},0.24)`);
  gr.addColorStop(0.35, `rgba(${cr},${cg},${cb},0.064)`);
  gr.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  x.fillStyle = gr;
  x.fillRect(0, 0, R * 2, R * 2);
  x.globalCompositeOperation = 'lighter';
  x.fillStyle = `rgb(${Math.min(255, cr + 16)},${Math.min(255, cg + 16)},${Math.min(255, cb + 16)})`;
  x.beginPath();
  x.arc(R, R, (qd / 40) * R, 0, 7);
  x.fill();
  if (sprites.size >= MAX_SPRITES) {
    let drop = 256;
    for (const k of sprites.keys()) { sprites.delete(k); if (--drop <= 0) break; }
  }
  sprites.set(key, s);
  return s;
}

const VERT_SRC = `
precision mediump float;
attribute highp vec2 a_pos;
attribute vec4 a_col;
uniform highp vec2 u_res;
uniform highp vec2 u_origin;
uniform highp float u_scale;
uniform float u_gain;
uniform float u_pointSize;
varying vec3 v_rgb;
varying float v_alpha;
void main() {
  if (a_col.a < 0.01) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    v_rgb = vec3(0.0);
    v_alpha = 0.0;
    return;
  }
  highp vec2 px = vec2(u_origin.x + a_pos.x * u_scale, u_origin.y - a_pos.y * u_scale);
  highp vec2 ndc = vec2((px.x / u_res.x) * 2.0 - 1.0, 1.0 - (px.y / u_res.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  gl_PointSize = u_pointSize;
  v_rgb = clamp(floor(a_col.rgb * u_gain), 0.0, 255.0) / 255.0;
  v_alpha = a_col.a;
}`;

const FRAG_SRC = `
precision mediump float;
uniform float u_pointSize;
uniform float u_dot;
uniform float u_halo;
varying vec3 v_rgb;
varying float v_alpha;
void main() {
  float dist = length((gl_PointCoord - 0.5) * u_pointSize);
  float maxR = max(u_halo, u_dot + 1.0);
  if (dist > maxR) discard;
  float haloA = 0.0;
  if (dist < u_halo) {
    float t = dist / u_halo;
    float h = t < 0.35
      ? mix(0.30, 0.08, t / 0.35)
      : mix(0.08, 0.0, (t - 0.35) / 0.65);
    haloA = h * (v_alpha * 0.8);
  }
  float coreCov = 1.0 - smoothstep(u_dot - 0.55, u_dot + 0.55, dist);
  float coreA = v_alpha * coreCov;
  vec3 coreRgb = min(vec3(1.0), v_rgb + (16.0 / 255.0));
  vec3 outRgb = v_rgb * haloA + coreRgb * coreA;
  float outA = min(1.0, haloA + coreA);
  gl_FragColor = vec4(outRgb, outA);
}`;

function createWebGLRenderer(canvas, trackCount) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }
  if (!gl) return null;
  const maxPointSize = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)?.[1] ?? 0;
  if (maxPointSize < 64) return null;

  let prog = null, buf = null, locs = null, lost = false;
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
    return sh;
  };
  const setup = () => {
    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl.deleteProgram(prog); prog = null; return false; }
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, trackCount * 6 * 4, gl.DYNAMIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'a_pos');
    const aCol = gl.getAttribLocation(prog, 'a_col');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(aCol);
    gl.vertexAttribPointer(aCol, 4, gl.FLOAT, false, 24, 8);
    locs = {
      res: gl.getUniformLocation(prog, 'u_res'),
      origin: gl.getUniformLocation(prog, 'u_origin'),
      scale: gl.getUniformLocation(prog, 'u_scale'),
      gain: gl.getUniformLocation(prog, 'u_gain'),
      pointSize: gl.getUniformLocation(prog, 'u_pointSize'),
      dot: gl.getUniformLocation(prog, 'u_dot'),
      halo: gl.getUniformLocation(prog, 'u_halo'),
    };
    gl.useProgram(prog);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(0, 0, 0, 0);
    return true;
  };
  if (!setup()) return null;

  let onRestore = () => {};
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; if (setup()) onRestore(); });

  return {
    webgl: true,
    setOnRestore(fn) { onRestore = fn; },
    draw(lit, cw, ch, ox, oy, s, dot, halo, gain) {
      if (lost || !cw || !ch) return;
      gl.viewport(0, 0, cw, ch);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const R = Math.max(2, halo);
      const pointSize = Math.min(maxPointSize, Math.ceil(Math.max(R, dot + 1)) * 2 + 2);
      gl.uniform2f(locs.res, cw, ch);
      gl.uniform2f(locs.origin, ox, oy);
      gl.uniform1f(locs.scale, s);
      gl.uniform1f(locs.gain, gain);
      gl.uniform1f(locs.pointSize, pointSize);
      gl.uniform1f(locs.dot, dot);
      gl.uniform1f(locs.halo, R);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lit);
      gl.drawArrays(gl.POINTS, 0, trackCount);
    },
    clear(cw, ch) {
      if (lost || !cw || !ch) return;
      gl.viewport(0, 0, cw, ch);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
  };
}

function createCanvas2DRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  return {
    webgl: false,
    setOnRestore() {},
    draw(lit, cw, ch, ox, oy, s, dot, halo, gain) {
      ctx.clearRect(0, 0, cw, ch);
      const R = Math.max(2, Math.round(halo));
      const dotRatio = dot / R;
      const col = (v) => Math.min(255, v * gain) | 0;
      ctx.globalCompositeOperation = 'lighter';
      for (let o = 0; o < lit.length; o += 6) {
        const a = lit[o + 5]; if (a < 0.01) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(
          combinedSprite(col(lit[o + 2]), col(lit[o + 3]), col(lit[o + 4]), dotRatio),
          ox + lit[o] * s - R,
          oy - lit[o + 1] * s - R,
          R * 2,
          R * 2,
        );
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
    clear(cw, ch) { ctx.clearRect(0, 0, cw, ch); },
  };
}

const indexes = new Map(), clips = new Map();
const loadIndex = (url) => {
  if (!indexes.has(url)) {
    const inline = typeof document !== 'undefined' && document.querySelector(`script[data-seq-index="${url}"]`);
    indexes.set(url, inline ? Promise.resolve(JSON.parse(inline.textContent)) : fetch(url).then((r) => r.json()));
  }
  return indexes.get(url);
};
// gaps: scene.gaps der Szene. Der Decoder-Worker liefert damit die Abschnitte des Highlight-Takts (clip.pace) gleich mit;
// Show oben, Geschichte und Ausschnitt einer Seite teilen den Clip und lesen dieselbe Szene aus demselben Index.
function loadClip(base, id, limit, gaps = []) {
  const url = `${base}${id}.fsb`;
  if (!clips.has(url)) clips.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(`Showfolge ${id}: HTTP ${r.status}`); return r.arrayBuffer(); }).then((buf) => decodeClip(buf, { gaps })).catch((e) => { clips.delete(url); throw e; }));
  const promise = clips.get(url);
  if (limit) {
    clips.delete(url);
    clips.set(url, promise);
    const siblings = [...clips.keys()].filter((key) => key.startsWith(base));
    for (const key of siblings.slice(0, Math.max(0, siblings.length - limit))) clips.delete(key);
  }
  return promise;
}

/** Sortiert Szenen (inkl. ihrer `part`-Fortsetzungen) nach einer vorgegebenen Motivreihenfolge. */
export function applySceneOrder(scenes, sceneOrder) {
  if (!Array.isArray(sceneOrder) || !sceneOrder.length) return scenes;
  const groups = [];
  for (const scene of scenes) {
    if (scene.part && groups.length) groups.at(-1).push(scene);
    else groups.push([scene]);
  }
  const byId = new Map();
  for (const group of groups) for (const scene of group) byId.set(scene.id, group);
  const reordered = [];
  const seen = new Set();
  for (const id of sceneOrder) {
    const group = byId.get(id);
    if (group && !seen.has(group)) { seen.add(group); reordered.push(...group); }
  }
  return reordered.length ? reordered : scenes;
}

/** Passt die Highlight-Schnittliste (teaser.reel) an die gewählte Szenenreihenfolge an und filtert entfernte Motive heraus. */
export function orderReelPlan(teaser, scenes) {
  if (!teaser?.reel) return teaser;
  const rankById = new Map(scenes.map((scene, index) => [scene.id, index]));
  const reel = teaser.reel
    .map((shot, pos) => ({ shot, rank: rankById.get(shot[0]) ?? -1, pos }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.pos - b.pos)
    .map((entry) => entry.shot);
  return { ...teaser, reel };
}

/**
 * Eine Bühne. opts: canvas, src (showfolge.json), room() → freier Platz in CSS-Pixeln {x, y, w, h} relativ zur Leinwand,
 * advance (true: die ganze Show im Kreis; false: der gewählte Bereich wiederholt sich, Geschichte), story (mit storyOnly),
 * sceneOrder (optionale Reihenfolge der Motiv-IDs aus data-scene-order), onScene(Karte), onProgress(u der Karte).
 */
async function createPlayer({ canvas, src, room: roomOf, advance = true, story = false, excerpt, highlights = false, sceneOrder = null, startPaused = false, onScene = () => {}, onProgress = () => {} }) {
  const frames = showFrameScheduler(canvas.ownerDocument);
  warmClipDecoder();
  const index = await loadIndex(src), base = src.replace(/\.json$/, '/');
  // Szenen nur für die Geschichte (storyOnly, z. B. der QR-Code des Teasers) stehen nicht in der Show oben
  const paced = advance && !story && !excerpt;
  const short = paced && highlights && index.teaser?.reel;
  const baseScenes = short ? reelScenes(index)
    : excerpt ? index.scenes.filter((s) => s.id === excerpt) : story ? index.scenes : index.scenes.filter((s) => !s.storyOnly);
  const scenes = !story && !excerpt ? applySceneOrder(baseScenes, sceneOrder) : baseScenes;
  if (!scenes.length) throw new Error(`Showfolge ohne passende Szene: ${src}`);
  const T = index.tracks, N = scenes.length;
  const renderer = createWebGLRenderer(canvas, T) ?? createCanvas2DRenderer(canvas);
  const profile = story ? index.storyStyle ?? {} : {};
  const BASE = (index.speed ?? 5) * (profile.speed ?? 1);
  const GAP = (index.gapSpeed ?? 1) * (profile.gapSpeed ?? 1);
  const clockForStill = (i, c) => scenes[i].still ?? c.duration / 2;
  const softById = new Set(scenes.filter((s) => s.softLight || index.softLight || profile.lightTime).map((s) => s.id));
  // Karten: ein zweiter Teil (part) gehört zur Szene davor
  const cardOf = [];
  scenes.forEach((s, i) => { cardOf[i] = i === 0 ? 0 : cardOf[i - 1] + (s.part ? 0 : 1); });
  const groupEnd = (i) => { let j = i; while (j + 1 < N && scenes[j + 1].part) j++; return j; };
  const groupStart = (i) => { let j = i; while (j > 0 && scenes[j].part) j--; return j; };
  const joined = (i, n) => (n === i + 1 && Math.abs((scenes[n].from ?? NaN) - (scenes[i].to ?? NaN)) < 0.05) || (advance && index.loopJoined && i === N - 1 && n === 0);
  const inGap = (i, t) => (scenes[i].gaps ?? []).some(([a, b]) => t >= a && t < b);
  let userK = 1;
  // Highlight-Takt nur in der Show oben (Marc, 07.12.2026: „kein Motiv länger als anderthalb Sekunden“, Übergänge kurz):
  // je Ausschnitt Abschnitte dunkel/steht/bewegt (show-sequence-time.mjs), dort mindestens so schnell, dass jeder seine
  // Höchstdauer einhält. Seit 09.12.2026 steht jedes fertig geformte Motiv 1,5 s (Standzeit, scene.stand bzw. index.stand
  // in Sekunden), Anflug und Auflösen laufen im alten Tempo. Die Geschichte nutzt die Standzeiten als Einstieg.
  const reelPlan = short ? orderReelPlan(index.teaser, scenes) : null;
  const reel = reelPlan?.reel?.length ? highlightReel(reelPlan, scenes) : null;
  const sweep = reel && createSweep(reel, T);
  const storySweep = story && createStorySweep(T);
  // Nur die betroffene Seite lädt ihre eigene Lichtregie. Gemeinsame Clips im
  // Cache bleiben unverändert, auch bei gleichzeitig sichtbarer Geschichte.
  const effect = src.includes('/heiratsantrag-hugenpoet/')
    ? (await import('./show-wedding-reel.mjs')).createProposalEffect
    : !reel ? null
    : src.includes('/fruehlingsfest-essen/') ? (await import('./show-essen-reel.mjs')).createEssenEffect
    : src.includes('/hochzeit-recklinghausen/') ? (await import('./show-wedding-reel.mjs')).createWeddingEffect : null;
  const effects = new WeakMap();
  const XFT = paced ? XF_PACED : XF, RATE_T = paced ? RATE_PACED : RATE;
  // Abschnitte kommen fertig mit dem Clip (clip.pace, im Decoder-Worker berechnet). Vorher rechnete sie paceSegments hier
  // beim ersten Abspielen eines Ausschnitts, mitten im Frame-Callback: bis 80 ms in einem Bild (E.ON, Chromium 6× CPU).
  const direction = paced ? teaserDirection(index.teaser) : null;
  const paceOf = (i) => direction?.sections.get(scenes[i].id) ?? clipAt(i)?.pace ?? [];
  const capsOf = (i) => ({ ...PACE_CAPS, stand: scenes[i].stand ?? index.stand ?? PACE_CAPS.stand });
  const advanceTime = (i, time, dt, rate) => (paced ? time + dt * rate : advanceSceneTime(time, dt, rate, scenes[i].holds ?? [], userK / (profile.holdScale ?? 1)));
  // Tempozonen (scene.slow: [Beginn, Ende, Faktor] in Ausschnittzeit), z. B. das Zerfließen des Bokkenrijders-Totenkopfs
  const slowAt = (i, t) => (scenes[i].slow ?? []).reduce((k, [a, b, f]) => (t >= a && t < b ? k * f : k), 1);
  const naturalRate = (i, t) => BASE * userK * (scenes[i].speed ?? 1) * (inGap(i, t) ? GAP : 1) * slowAt(i, t);
  const rateOf = (i, t) => (paced ? pacedRate(t, naturalRate(i, t), scenes[i].holds ?? [], paceOf(i), userK, capsOf(i)) : naturalRate(i, t));

  // Welt je Drohne: x, y, r, g, b, a (Farbe ohne Verstärkung; die Kamera hebt an)
  const A = new Float32Array(T * 6), B = new Float32Array(T * 6), M = new Float32Array(T * 6), lit = new Float32Array(T * 6), tmp = new Float32Array(7);
  // Optionale Begrenzung der Aufhellgeschwindigkeit pro Drohne (scene.attack).
  const lastA = new Float32Array(T);
  const soften = (i, dt) => {
    const k = scenes[i]?.attack;
    for (let j = 0, o = 5; j < T; j++, o += 6) {
      if (k && M[o] > lastA[j]) M[o] = Math.min(M[o], lastA[j] + dt / k);
      lastA[j] = M[o];
    }
  };
  const stillFades = new Map(scenes.filter((scene) => scene.stillFade).map((scene) => [scene.id, scene]));
  // Lichtuhr (scene.lightPace) nur in der Show oben: dort rafft die Standzeit das Licht mit, die Geschichte läuft im alten Tempo
  const lightPaceById = new Map(paced ? scenes.filter((scene) => scene.lightPace).map((scene) => [scene.id, scene.lightPace]) : []);
  const clipSamplers = new WeakMap();
  const sample = (c, t, out) => {
    let track = clipSamplers.get(c);
    if (!track) { track = createTrackSampler(c, true); clipSamplers.set(c, track); }
    const soft = softById.has(c.id), steady = stillFades.get(c.id);
    const clock = steady ? steady.still : t, lightClock = lightAt(lightPaceById.get(c.id), clock);
    const opacity = steady ? smooth(Math.min(t, c.duration - t) / steady.stillFade) : 1;
    for (let j = 0, o = 0; j < T; j++, o += 6) {
      if (j >= c.K) { out[o + 5] = 0; continue; }
      const on = track(clock, j, tmp, 1, soft, lightClock);
      out[o] = tmp[0]; out[o + 1] = tmp[1];
      if (on) { out[o + 2] = tmp[3]; out[o + 3] = tmp[4]; out[o + 4] = tmp[5]; out[o + 5] = tmp[6] * opacity; } else out[o + 5] = 0;
    }
    effects.get(c)?.(t, out);
  };
  // Szene in eigenem Rahmen (scene.ownFrame, z. B. der QR-Code der Bokkenrijders-Geschichte, nicht aus der Showdatei):
  // kein Flug zwischen den Koordinaten zweier Rahmen, sondern aus- und wieder einblenden (Runde 6, Marc: „weird entry“)
  // scene.flash lässt nach dem Schnitt die originale Lichtfolge ungedämpft durch.
  const mixDip = (w, flash = false) => {
    const first = w < 0.5, k = first ? 1 - smooth(w / 0.5) : flash ? 1 : smooth((w - 0.5) / 0.5), src = first ? A : B;
    for (let o = 0; o < M.length; o += 6) { for (let d = 0; d < 5; d++) M[o + d] = src[o + d]; M[o + 5] = src[o + 5] * k; }
  };
  // Überblendung: beide leuchten → Weg und Farbe gleiten; nur eine Seite → an Ort und Stelle ein- oder ausblenden
  const blendPaths = new Uint8Array(T);
  const mix = (w) => {
    if (paced) return mixTracks(A, B, M, lit, blendPaths, xf, w);
    for (let o = 0; o < M.length; o += 6) {
      const a0 = A[o + 5], a1 = B[o + 5];
      if (a0 > 0.01 && a1 > 0.01) {
        for (let d = 0; d < 5; d++) M[o + d] = A[o + d] + (B[o + d] - A[o + d]) * w;
        M[o + 5] = a0 + (a1 - a0) * w;
      } else if (a1 > 0.01) { for (let d = 0; d < 5; d++) M[o + d] = B[o + d]; M[o + 5] = a1 * smooth((w - 0.2) / 0.8); }
      else if (a0 > 0.01) { for (let d = 0; d < 5; d++) M[o + d] = A[o + d]; M[o + 5] = a0 * smooth(1 - w / 0.8); }
      else M[o + 5] = 0;
    }
  };

  let storyShot = null, storyCut = null;
  const ready = new Map();
  const get = async (i) => {
    const { id, gaps } = scenes[(i + N) % N];
    const c = ready.get(id) ?? await loadClip(base, id, index.maxCachedClips, gaps ?? []);
    if (effect && !effects.has(c)) effects.set(c, effect(c, Boolean(reel)));
    ready.delete(id); ready.set(id, c);
    if (index.maxCachedClips && ready.size > index.maxCachedClips) {
      const oldest = [...ready.keys()].find((key) => key !== id && key !== scenes[cur].id && key !== scenes[storyCut?.i ?? xf?.to]?.id);
      if (oldest) ready.delete(oldest);
    }
    return c;
  };
  const clipAt = (i) => ready.get(scenes[i].id);

  let DPR = 1, room = { x: 0, y: 0, w: 1, h: 1 };
  let targets = new WeakMap(), groups;
  const resize = () => {
    const cap = renderer.webgl ? (index.dprLimit ?? 2) : Math.min(index.dprLimit ?? 1.5, 1.5);
    const previousDpr = DPR;
    DPR = Math.min(cap, devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect(), width = Math.round(r.width * DPR), height = Math.round(r.height * DPR);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const q = roomOf(r), next = { x: q.x * DPR, y: q.y * DPR, w: Math.max(40, q.w) * DPR, h: Math.max(40, q.h) * DPR };
    if (!groups || next.w !== room.w || next.h !== room.h || previousDpr !== DPR) {
      targets = new WeakMap();
      groups = paced && !reel && index.fitMotifs ? sharedFrames(scenes, joined, next.w / next.h) : new Map();
    }
    room = next;
  };
  // Kamera: Rahmen des Motivs (box), Punktgröße aus dem Rasterabstand, Verstärkung des Ausschnitts
  // Eine Show darf ihren Rahmen selbst festlegen (index.box): die Kamera steht dann still (Runde 6, Marc zu E.ON: „viel zu
  // zoomy“); sonst rahmt sie je Motiv (echte Shows, deren Motive ähnlich groß sind)
  const FIXED = index.box ?? null;
  const cameraById = new Map(scenes.map(({ id, box, zoom }) => [id, { box, zoom }]));
  const targetOf = (c) => {
    const cached = targets.get(c);
    if (cached) return cached;
    const shot = direction?.boxes.get(c.id);
    const [lo, hi] = shot ?? groups.get(c.id) ?? cameraById.get(c.id)?.box ?? FIXED ?? c.box, w = Math.max(hi[0] - lo[0], 0.2), h = Math.max(hi[1] - lo[1], 0.2);
    const zoom = shot ? 1 : cameraById.get(c.id)?.zoom ?? 1;
    const [frameWidth, frameHeight] = index.cameraSize ?? [w, h];
    const frameScale = Math.min((room.w * 0.9) / frameWidth, (room.h * 0.92) / frameHeight);
    const s = zoom * (index.fitMotifs ? Math.min((room.w * 0.9) / w, (room.h * 0.92) / h) : frameScale);
    // Statia: Der engere Bildausschnitt vergrößert die Formation. Punktgröße und Halo folgen weiter dem alten Rahmen.
    const [p0, p1] = shot || groups.has(c.id) ? cameraById.get(c.id)?.box ?? c.box : [lo, hi];
    const spacing = Math.sqrt(((p1[0] - p0[0]) * (p1[1] - p0[1])) / Math.max(1, c.lit)) * (index.fitMotifs ? frameScale : s);
    // Punkte wie in Runde 1 (Marc, Runde 3: größere Punkte wirkten „nach Plastik … nicht mehr haptisch“). Der Halo bleibt
    // unter dem halben Rasterabstand: dichte LED-Raster (Porträts) verschwimmen sonst und verlieren den Kontrast.
    const {dot, halo} = lightSize(room.w, DPR, spacing);
    const target = { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, s, dot, halo, gain: c.gain * (profile.brightness ?? 1) };
    targets.set(c, target);
    return target;
  };
  let view = null, aim = null;
  const travel = createCameraTravel();
  const cameraChannels = paced ? ['dot', 'halo', 'gain'] : ['x', 'y', 'dot', 'halo', 'gain'];
  const glide = (dt) => {
    if (!view) { travel(null, aim, 0, DPR); view = { ...aim }; return; }
    const k = 1 - Math.exp(-dt / CAM);
    for (const key of cameraChannels) view[key] += (aim[key] - view[key]) * k;
    if (paced) travel(view, aim, dt, DPR);
    else view.s *= (aim.s / view.s) ** k;
  };

  const filterLights = (elapsed) => {
    const seconds = profile.lightTime ?? scenes[xf?.to ?? cur].lightTime ?? index.lightTime;
    if (!seconds) { lit.set(M); return; }
    const k = 1 - Math.exp(-elapsed / seconds);
    for (let o = 0; o < M.length; o += 6) {
      lit[o] = M[o]; lit[o + 1] = M[o + 1];
      if (M[o + 5] > 0) {
        const colorWeight = lit[o + 5] < 0.01 ? 1 : k;
        for (let d = 2; d < 5; d++) lit[o + d] += (M[o + d] - lit[o + d]) * colorWeight;
      }
      lit[o + 5] += (M[o + 5] - lit[o + 5]) * k;
    }
  };

  const outputLights = () => {
    if (sweep) return sweep(lit, reelTime, view, room);
    return storyCut ? storySweep(lit, storyCut.time, view, room) : lit;
  };
  const draw = () => {
    const cw = canvas.width, ch = canvas.height;
    if (!view) { renderer.clear(cw, ch); return; }
    const { s, dot, halo, gain } = view, ox = room.x + room.w / 2 - view.x * s, oy = room.y + room.h / 2 + view.y * s;
    const output = outputLights();
    renderer.draw(output, cw, ch, ox, oy, s, dot, halo, gain);
  };
  renderer.setOnRestore(draw);

  // Ablauf: cur/tau = laufender Ausschnitt; xf = Überblendung zu xf.to (A läuft weiter oder steht als Momentaufnahme)
  let cur = 0, tau = 0, rate = rateOf(0, 0), xf = null, range = [0, N - 1], card = -1;
  let visible = false, paused = startPaused, running = false, last = 0, active = true, selection = 0;
  let firstPrefetchPending = advance && !excerpt && N > 1;
  const prefetch = (i) => { get(i).catch(() => {}); };
  const enter = (i) => {
    if (cardOf[i] !== card) { card = cardOf[i]; onScene(card); }
    if (i !== 0) firstPrefetchPending = false;
    if (!reel && !firstPrefetchPending) prefetch(i + 1 < N ? i + 1 : range[0]);
  };
  const progress = () => {
    const g0 = groupStart(cur), g1 = groupEnd(cur);
    let total = 0, done = 0;
    for (let i = g0; i <= g1; i++) { const c = clipAt(i), d = c ? c.duration : scenes[i].duration; if (i < cur) done += d; total += d; }
    onProgress(Math.min(1, (done + tau) / Math.max(0.01, total)));
  };
  const startXf = (to, snapshot) => {
    if (snapshot) A.set(lit);
    const separateFrame = Boolean(scenes[to].ownFrame || scenes[cur].ownFrame);
    const flash = Boolean(scenes[to].flash);
    xf = { to, camera: paced && view ? { ...view } : null, tauB: 0, u: 0, held: snapshot, dip: separateFrame || index.dip || flash, separateFrame, flash };
    enter(to);
  };
  const nextOf = (i) => (advance ? (i + 1) % N : i + 1 > range[1] ? range[0] : i + 1);

  // Erst nach dem Laden ausblenden. Bei schnellem Weiterscrollen vom
  // tatsächlich sichtbaren Lichtbild ausgehen, ohne Aufblitzen oder Zoom.
  const motionOff = () => reduce() || paused || document.documentElement.classList.contains('motion-paused');
  const beginStory = (i, clip, windows = storyWindows(scenes[i], clip), part = 0) => {
    if (storyCut) lit.set(outputLights());
    const time = view ? -STORY_WAVE : 0;
    storyCut = { i, clip, windows, part, time, at: performance.now() - time * 1000 };
  };
  const updateStoryCut = () => {
    const cut = storyCut;
    // Wanduhr: auch bei niedriger Bildrate bleibt der Wechsel kurz.
    cut.time = motionOff() ? STORY_WAVE : (performance.now() - cut.at) / 1000;
    if (cut.time >= 0 && storyShot !== cut) {
      storyShot = cut;
      cur = cut.i;
      tau = cut.windows[cut.part].from;
      rate = rateOf(cur, tau);
      sample(cut.clip, tau, M);
      // Die Welle übernimmt den ersten Lichtanstieg, danach gilt wieder scene.attack.
      soften(cur, scenes[cur].attack ?? 0);
      lit.set(M);
      aim = targetOf(cut.clip);
      view = { ...aim };
      if (nextOf(cur) !== cur) prefetch(nextOf(cur));
    }
    if (cut.time >= STORY_WAVE) storyCut = null;
  };
  const stepStory = (dt) => {
    if (storyCut) return updateStoryCut();
    const { clip, windows, part } = storyShot;
    const { from, to } = windows[part];
    rate += (rateOf(cur, tau) - rate) * (1 - Math.exp(-dt / RATE_T));
    // Auch kurze Einstellungen bleiben mindestens drei Sekunden im Bild.
    const end = Math.max(from, to - .05);
    tau = Math.min(end, tau + (end - from) * dt / 3, advanceTime(cur, tau, dt, rate));
    sample(clip, tau, M);
    soften(cur, dt);
    filterLights(dt);
    if (tau < end) return;
    if (part + 1 < windows.length) beginStory(cur, clip, windows, part + 1);
    else {
      const n = nextOf(cur);
      if (clipAt(n)) beginStory(n, clipAt(n));
    }
  };

  // Der kurze Schnitt nutzt dieselben Spuren, Karten und Bedienelemente.
  // Beim Nachladen am letzten vollständigen Bild warten, keine Einstellung
  // überspringen und keinen Zoom oder Helligkeitsnachlauf über den Schnitt ziehen.
  let reelTime = 0;
  const stepReel = (time, allowPrefetch = true) => {
    const shot = reel.at(time);
    const c = clipAt(shot.i);
    if (!c) { prefetch(shot.i); return; }
    const cut = shot.i !== cur;
    cur = shot.i; tau = shot.tau; reelTime = time % reel.duration;
    if (cut || card < 0) enter(cur);
    // Nächste Szene 2,5 s vor dem Schnitt vorladen (nicht schon beim Seitenstart, aber früh genug für langsame Netze:
    // bei 0,5 s hielt das Reel schon lokal ~240 ms am Schnitt an). Bei Pause/reduzierter Bewegung gar nicht.
    if (allowPrefetch && !motionOff()) {
      const upcoming = reelNextScene(reel, reelTime);
      if (upcoming && upcoming.remaining <= REEL_PREFETCH_LEAD * userK) prefetch(upcoming.i);
    }
    aim = targetOf(c);
    sample(c, tau, M);
    if (cut || !view) { view = { ...aim }; lit.set(M); }
    onProgress(shot.progress);
  };

  const step = (dt) => {
    if (reel) return stepReel(reelTime + dt * userK);
    const c = clipAt(cur);
    if (!c) return;
    if (xf) {
      const cb = clipAt(xf.to);
      if (!xf.held) { tau = Math.min(c.duration, advanceTime(cur, tau, dt, rate)); sample(c, tau, A); }
      if (!cb) { M.set(A); return; }
      xf.u += dt / XFT;
      xf.tauB = Math.min(cb.duration, advanceTime(xf.to, xf.tauB, dt, rateOf(xf.to, xf.tauB)));
      // Die Standzeit der neuen Szene beginnt erst nach der Überblendung (sonst verging sie bei kurzem Vorlauf darunter)
      if (paced) {
        const limit = firstStandStart(paceOf(xf.to));
        if (Number.isFinite(limit)) xf.tauB = Math.min(xf.tauB, limit * Math.min(xf.u, 1));
      }
      // Bei einem Schnitt aus Schwarz muss auch bei 2× der erste
      // Lichtimpuls sichtbar bleiben, bis die neue Bühne an der Reihe ist.
      if (xf.flash && xf.u < 0.5) xf.tauB = Math.min(xf.tauB, scenes[xf.to].gaps?.[0]?.[1] ?? 0);
      sample(cb, xf.tauB, B);
      if (xf.dip) {
        mixDip(Math.min(1, xf.u), xf.flash);
        if (xf.u >= 0.5 && !xf.switched) {
          xf.switched = true;
          // Den Lichtnachlauf der alten Spuren nicht an die neue Position kopieren.
          resetAfterDip(lit, M, lastA);
          if (!paced) {
            aim = targetOf(cb);
            if (xf.separateFrame || xf.flash || stillFades.has(scenes[xf.to].id)) { view = null; glide(0); }
          }
        }
      } else {
        mix(smooth(xf.u)); aim = targetOf(cb);
      }
      if (xf.camera) {
        aim = { ...targetOf(cb), direct: true };
        moveCamera(aim, xf.camera, targetOf(cb), xf.flash ? xf.u * 2 : xf.u);
      }
      soften(xf.to, dt);
      if (xf.u >= 1) { cur = xf.to; tau = xf.tauB; rate = rateOf(cur, tau); xf = null; }
      return;
    }
    // In die Standzeit ohne Nachlauf: das geglättete Tempo hätte sie sonst mit dem schnelleren Anflug angeschnitten
    // (die Drohnen stehen dort schon, ein Tempowechsel ist nicht zu sehen). Beim Überqueren von stand[0] wird
    // der Rest von dt in die Standzeit übernommen, statt ein Einzelbild einzufrieren.
    if (paced) {
      ({ tau, rate } = advancePacedStep(paceOf(cur), tau, dt, rate, (t) => rateOf(cur, t), RATE_T));
    } else {
      const target = rateOf(cur, tau);
      rate += (target - rate) * (1 - Math.exp(-dt / RATE_T));
      tau = advanceTime(cur, tau, dt, rate);
    }
    const n = nextOf(cur);
    const linked = joined(cur, n);
    // Beim Start bekommt die erste Datei die Verbindung allein. Danach bleibt Vorlauf für den nächsten Übergang.
    if (firstPrefetchPending && c.duration - tau <= Math.max(rate, rateOf(cur, tau)) * (FIRST_PREFETCH_LEAD + (linked ? 0 : XFT))) {
      firstPrefetchPending = false;
      prefetch(n);
    }
    if (linked) {
      if (tau >= c.duration) {
        const cn = clipAt(n);
        if (cn) {
          const carry = tau - c.duration;
          if (paced) {
            const carryDt = rate > 0 ? carry / rate : 0;
            rate = rateOf(n, 0);
            ({ tau, rate } = advancePacedStep(paceOf(n), 0, carryDt, rate, (t) => rateOf(n, t), RATE_T));
          } else {
            tau = carry;
          }
          cur = n; enter(n); sample(cn, tau, M); soften(n, dt); aim = targetOf(cn); progress(); return;
        }
        tau = c.duration;
      }
    } else if (tau >= c.duration - XFT * rate && (!paced || tau >= lastStandEnd(paceOf(cur))) && clipAt(n)) { startXf(n, false); return step(0); }
    tau = Math.min(tau, c.duration);
    // Im Dunkel bzw. in der Wolke vor dem direkt anschließenden Motiv rahmt die Kamera schon dieses (Runde 5, Marc: der
    // Bokkenrijders-Schriftzug kam „von oben reingeschwebt“, weil die Kamera erst mit dem Aufleuchten nachzog; in der
    // Show stehen die Drohnen schon dunkel bereit, dann blitzt der Schriftzug auf)
    const tail = paceOf(cur).at(-1);
    const lead = linked && clipAt(n) && (paced
      ? tail?.kind === 'dark' && tau >= tail.a
      : (scenes[cur].gaps ?? []).some(([a, b]) => b >= c.duration - 0.05 && tau >= a));
    sample(c, tau, M); soften(cur, dt);
    aim = targetOf(lead ? clipAt(n) : c);
    progress();
  };

  const still = async (i, request = selection) => {
    const c = await get(i);
    if (request !== selection) return;
    cur = i; tau = clockForStill(i, c); xf = null;
    sample(c, tau, M); lit.set(M); aim = targetOf(c); view = null; glide(0); draw();
  };
  const go = async (i, opts = {}) => {
    if (i < 0 || i >= N) return;
    selection++;
    if (reel) {
      const request = selection;
      await get(i);
      if (request !== selection) return;
      const shot = reel.first(i);
      stepReel(shot.start + (held() ? shot.seconds * 0.6 : 0), !held());
      lit.set(M); glide(0); draw(); run();
      return;
    }
    if (story) {
      const request = selection;
      const clip = await get(i).catch(() => null);
      if (!clip || request !== selection) return;
      range = opts.range;
      // Die Reihenfolge der Textabschnitte weicht oft von der Show ab.
      if (opts.next !== undefined) prefetch(opts.next);
      beginStory(i, clip);
      updateStoryCut();
      draw(); run();
      return;
    }
    if (reduce() || paused) { enter(i); await still(i); return; }
    if (i === (xf ? xf.to : cur) && !opts.restart) return;
    startXf(i, Boolean(xf));
    await get(i).catch(() => {});
    run();
  };

  const frameStep = reel ? null : createFrameStep();
  const held = () => !active || motionOff() || !visible || document.hidden ||
    (story && !storyCut && (!storyShot || scenes[cur].storyStill || scenes[cur].stillFade));
  const loop = (now) => {
    if (held()) { run(); return; }
    const dt = frameStep ? frameStep.next(now) : (last ? Math.min(0.05, (now - last) / 1000) : 0);
    last = now;
    if (story) stepStory(dt);
    else { step(dt); if (aim) glide(dt); filterLights(dt); }
    draw();
    run();
  };
  function run() {
    if (storyCut && motionOff()) { updateStoryCut(); draw(); }
    if (!view || held()) {
      running = false;
      frameStep?.reset();
      frames.cancel(loop);
      return;
    }
    if (!running) { running = true; last = 0; frameStep?.reset(); }
    frames.request(loop);
  }

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }, { threshold: 0.1 }).observe(canvas);
  document.addEventListener('visibilitychange', run);
  document.addEventListener('flyingstars:motion-change', run);
  if (story) reduceQuery?.addEventListener('change', run);
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    resize();
    const c = story ? storyShot?.clip : clipAt(xf ? xf.to : cur);
    if (c) { aim = targetOf(c); view = null; glide(0); draw(); }
  }).observe(canvas);

  resize();
  if (reel) {
    await get(0);
    stepReel((reduce() || startPaused || document.documentElement.classList.contains('motion-paused')) ? reel.shots[0].seconds * 0.6 : 0.2, false);
    draw();
  } else if (!story && (reduce() || startPaused)) { enter(0); await still(0); }
  else if (!story) {
    // Runde 6 (Marc: 2–3 s dunkel, bis das erste Motiv erscheint): die Show beginnt kurz vor ihrem ersten Motiv statt am
    // Anfang des dunklen Vorlaufs (scene.gaps[0] = Aufbau aus dem Dunkel bzw. der Wolke)
    const first = await get(0), lead = (scenes[0].gaps ?? []).find(([a]) => a === 0);
    tau = lead ? Math.max(0, Math.min(first.duration, lead[1]) - 0.6 * BASE * (scenes[0].speed ?? 1)) : 0;
    // Mit Highlight-Takt: gut eine Drittelsekunde vor dem ersten Motiv (Marc zur NFL: die langsame Wolke am Anfang rauslassen)
    // (NFL: der erste Ausschnitt ist nur Wolke vor dem Hufeisen, dann beginnt die Show an seinem Ende)
    if (paced) { const motif = paceOf(0).find((x) => x.kind !== 'dark'), at = motif ? motif.a : first.duration; tau = Math.max(0, at - 0.35 * rateOf(0, Math.max(0, at - 0.01))); }
    rate = rateOf(0, tau);
    sample(first, tau, M); lit.set(M); aim = targetOf(first); glide(0); enter(0); draw();
  }
  run();
  return {
    scenes, cardOf, go, groupEnd,
    get current() { return xf ? xf.to : cur; },
    setPaused(p) { paused = p; run(); },
    setSpeed(k) { userK = k; },
    setActive(a) { active = a; run(); },
  };
}

/** Einzelne Originalszene in einem dekorativen Ausschnitt derselben Show. */
export function mountShowExcerpt(canvas) {
  return createPlayer({
    canvas, src: canvas.dataset.showExcerpt, excerpt: canvas.dataset.scene,
    room: ({ width, height }) => ({ x: 0, y: 0, w: width, h: height }),
  });
}

/** Fortschritt der laufenden Karte als eine kleine Leinwand, die mit der Karte wandert. Sie zeichnet nur, wenn der Balken um
 * ein Gerätepixel wächst. Als CSS-Variable (--p, bis 23.12.2026) löste jeder Frame eine Stilberechnung aus, zusammen rund
 * 85 % der Stil- und Layoutarbeit während der Show. seqProgress lesen die Messwerkzeuge (tools/showfolge-takt). */
function progressBar() {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.className = 'c-seq-progress'; canvas.setAttribute('aria-hidden', 'true');
  let card = null, drawn = -1;
  return {
    moveTo(next) {
      card = next ?? null; drawn = -1;
      if (!card) { canvas.remove(); return; }
      card.append(canvas); card.seqProgress = 0;
      const ratio = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(card.clientWidth * ratio)); canvas.height = Math.round(2 * ratio);
      if (ctx) ctx.fillStyle = getComputedStyle(canvas).color;
    },
    set(value) {
      if (!card || !ctx) return;
      card.seqProgress = value;
      const width = Math.round(value * canvas.width);
      if (width === drawn) return;
      drawn = width;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(0, 0, width, canvas.height, canvas.height / 2); else ctx.rect(0, 0, width, canvas.height);
      ctx.fill();
    },
  };
}

/** Kopf der Fallstudie: Bühne rechts vom Titel, Karten darunter mit Pfeilen, Pause und Tempo (0,5× · 1× · 2×). */
export async function mountShowSequence(root) {
  const canvas = root.querySelector('[data-seq-stage]'), rail = root.querySelector('[data-seq-rail]');
  const cards = [...root.querySelectorAll('[data-seq-card]')], pauseBtn = root.querySelector('[data-seq-pause]');
  const speeds = [...root.querySelectorAll('[data-seq-speed]')];
  if (reduce()) { if (pauseBtn) pauseBtn.hidden = true; speeds.forEach((b) => { b.closest('[data-seq-speeds]')?.setAttribute('hidden', ''); }); }
  const bar = progressBar();
  let cur = 0;
  // A moving rail can put another button under the pointer before the click lands.
  const stopRail = () => rail?.scrollTo({ left: rail.scrollLeft, behavior: 'instant' });
  rail?.addEventListener('pointerenter', stopRail);
  rail?.addEventListener('pointerdown', stopRail);
  rail?.addEventListener('focusin', stopRail);
  const revealCard = (card, center = false) => {
    if (!card || !rail || rail.scrollWidth <= rail.clientWidth) return;
    const modality = document.documentElement.dataset;
    if (!center && ((modality.pointerType !== 'touch' && rail.matches(':hover')) ||
        (modality.input !== 'pointer' && rail.matches(':focus-within')))) return;
    const deck = rail.getBoundingClientRect(), item = card.getBoundingClientRect();
    if (center || item.left < deck.left || item.right > deck.right - 32) {
      rail.scrollTo({ left: rail.scrollLeft + item.left - deck.left - (deck.width - item.width) / 2, behavior: reduce() ? 'instant' : 'smooth' });
    }
  };
  const mark = (i) => {
    cur = i;
    cards.forEach((c, k) => { const on = k === i; c.classList.toggle('on', on); if (on) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); });
    bar.moveTo(cards[i]);
    revealCard(cards[i]);
  };
  // Platz für die Formation: unter der Kopfzeile, über den Karten, im Querformat rechts vom Titel
  const full = root.classList.contains('c-sequence-full');
  const room = (r) => {
    if (full) return { x: 0, y: 0, w: r.width, h: r.height };
    const top = Math.max(0, (root.querySelector('.c-top')?.getBoundingClientRect().bottom ?? r.top) - r.top) + 12;
    const bottom = rail ? Math.min(r.height, rail.getBoundingClientRect().top - r.top) - 16 : r.height;
    const wide = getComputedStyle(canvas.parentElement).position === 'absolute', left = wide ? r.width * 0.3 : 0;
    return { x: left, y: top, w: r.width - left, h: bottom - top };
  };
  const showPaused = (p) => {
    if (!pauseBtn) return;
    pauseBtn.setAttribute('aria-pressed', String(p));
    pauseBtn.setAttribute('aria-label', p ? pauseBtn.dataset.play : pauseBtn.dataset.pause); pauseBtn.title = pauseBtn.getAttribute('aria-label');
  };
  // Datensparmodus: wie die Videos nicht von selbst starten. Das erste Motiv steht, der Knopf spielt die Show ab.
  const { saveData } = readMotionPolicy();
  if (saveData) showPaused(true);
  let sceneOrder = null;
  if (root.dataset.sceneOrder) {
    try { const parsed = JSON.parse(root.dataset.sceneOrder); if (Array.isArray(parsed)) sceneOrder = parsed; } catch {}
  }
  const player = await createPlayer({
    canvas,
    src: root.dataset.seq,
    highlights: root.hasAttribute('data-highlights'),
    sceneOrder,
    room,
    startPaused: saveData,
    onScene: mark,
    onProgress: bar.set,
  });
  root.classList.add('seq-ready');
  cards.forEach((card) => card.addEventListener('click', () => {
    player.go(player.scenes.findIndex((scene) => scene.id === card.dataset.seqCard));
    revealCard(card, true);
  }));
  pauseBtn?.addEventListener('click', () => {
    const p = pauseBtn.getAttribute('aria-pressed') !== 'true';
    showPaused(p);
    player.setPaused(p);
  });
  speeds.forEach((b) => b.addEventListener('click', () => {
    speeds.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    player.setSpeed(Number(b.dataset.seqSpeed));
  }));
}

/**
 * Geschichte unter dem Kopf (c-story mit data-story-scene): die klebende Bühne zeigt die Szene des Schritts in der Mitte des
 * Bildschirms. Der Sweep verbindet die hellen Abschnitte der Originalspuren ohne Kamerafahrt.
 * Ein Schritt darf mehrere Szenen nennen („f02 f03“: LED-Wand mit Countdown, dann das Gesicht).
 */
export async function mountStoryShow(root) {
  const canvas = root.querySelector('[data-story-stage]');
  const steps = [...root.querySelectorAll('[data-story-step]')];
  const player = await createPlayer({ canvas, src: root.dataset.storySeq, advance: false, story: true, room: (r) => ({ x: 0, y: 0, w: r.width, h: r.height }) });
  const at = (id) => player.scenes.findIndex((s) => s.id === id);
  const ranges = steps.map((s) => {
    const ids = (s.dataset.storyScene ?? '').split(/\s+/).filter(Boolean), a = at(ids[0]), b = at(ids.at(-1));
    return a < 0 || b < 0 ? null : [a, player.groupEnd(b)];
  });
  root.classList.add('seq-ready');
  let shown = -1;
  const show = (k) => {
    const range = ranges[k];
    if (!range || k === shown) return;
    shown = k;
    player.go(range[0], { range, next: ranges[k + 1]?.[0] });
  };
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) show(steps.indexOf(e.target)); }), { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach((s) => io.observe(s));
  show(0);
}
