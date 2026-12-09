export const SPRITE_RAD = 8;
const HOT_SIZE = 1.47;
const TILE = 2 * Math.ceil(SPRITE_RAD * 3.4 * HOT_SIZE);
const WIDTH = TILE * 16;
const HALO_LEVELS = 8; // 2.0 to 3.4 in steps of 0.2
const HEIGHT = TILE * 2 * HALO_LEVELS;
const STRIDE = 7;

const VERTEX = `#version 300 es
layout(location = 0) in vec3 spriteRect;
layout(location = 1) in vec4 sprite;
uniform vec2 resolution;
out vec2 uv;
flat out vec3 channels;
flat out vec3 sampleData;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 px = spriteRect.xy + (corner * 2.0 - 1.0) * spriteRect.z;
  gl_Position = vec4(px / resolution * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  int code = int(sprite.x);
  channels = vec3((code >> 9) & 15, (code >> 5) & 15, (code >> 1) & 15) * ${TILE}.0;
  sampleData = sprite.yzw;
  uv = corner * sprite.y;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D palette;
in vec2 uv;
flat in vec3 channels;
flat in vec3 sampleData;
out vec4 color;
void main() {
  vec2 xy = clamp(uv, 0.5, sampleData.x - 0.5);
  xy.y += sampleData.y;
  vec2 size = vec2(${WIDTH}.0, ${HEIGHT}.0);
  vec4 red = texture(palette, (xy + vec2(channels.x, 0.0)) / size);
  vec4 green = texture(palette, (xy + vec2(channels.y, 0.0)) / size);
  vec4 blue = texture(palette, (xy + vec2(channels.z, 0.0)) / size);
  color = vec4(red.r, green.g, blue.b, red.a) * sampleData.z;
}`;

const radiusOf = (halo, hot) => Math.ceil(SPRITE_RAD * (hot ? halo * HOT_SIZE : halo));
const channelValue = (index) => index * 16 + 8;
const lighten = (v) => Math.min(255, v + 70);

function paintSprite(ctx, x, y, R, r, g, b, hot) {
  const gradient = ctx.createRadialGradient(x + R, y + R, 0, x + R, y + R, R);
  const core = `rgb(${lighten(r)},${lighten(g)},${lighten(b)})`;
  if (hot) {
    gradient.addColorStop(0, "rgba(255,255,255,0.95)");
    gradient.addColorStop(SPRITE_RAD / R, `rgba(${lighten(r)},${lighten(g)},${lighten(b)},0.55)`);
  } else {
    gradient.addColorStop(0, core);
    gradient.addColorStop((SPRITE_RAD * 0.8) / R, core);
    gradient.addColorStop((SPRITE_RAD * 1.15) / R, `rgba(${r},${g},${b},0.24)`);
  }
  gradient.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, R * 2, R * 2);
}

const palettes = new WeakMap();
function paletteOf(doc, level) {
  let levels = palettes.get(doc);
  if (!levels) { levels = []; palettes.set(doc, levels); }
  if (levels[level]) return levels[level];

  // The gradients and alpha are independent for each channel. One grayscale
  // sprite per channel value reproduces every RGB color with the same filtering.
  const canvas = doc.createElement("canvas");
  canvas.width = WIDTH; canvas.height = TILE * 2;
  const ctx = canvas.getContext("2d"), halo = (level + 10) / 5;
  for (const hot of [0, 1]) {
    const R = radiusOf(halo, hot);
    for (let i = 0; i < 16; i++) {
      const v = channelValue(i);
      paintSprite(ctx, i * TILE, hot * TILE, R, v, v, v, hot);
    }
  }
  const palette = { canvas, base: radiusOf(halo, false), hot: radiusOf(halo, true) };
  levels[level] = palette;
  return palette;
}

function makeProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program;
}

function webglRenderer(canvas, onRestore) {
  let gl;
  try {
    gl = canvas.getContext("webgl2", {
      alpha: true, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: true, failIfMajorPerformanceCaveat: true,
    });
  } catch {
    return null;
  }
  if (!gl?.drawArraysInstanced) return null;

  const doc = canvas.ownerDocument;
  const uploaded = new Array(HALO_LEVELS);
  const firstHaloByKey = new Map();
  let resolution, instances = new Float32Array(0), count = 0, capacity = 0, lost = false;

  function setup() {
    const program = makeProgram(gl);
    gl.useProgram(program);
    resolution = gl.getUniformLocation(program, "resolution");
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE * 4, 0);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE * 4, 3 * 4);
    for (let attr = 0; attr < 2; attr++) {
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribDivisor(attr, 1);
    }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, WIDTH, HEIGHT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(0, 0, 0, 0);
    uploaded.fill(null);
    capacity = 0;
  }
  setup();
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); lost = true; });
  canvas.addEventListener("webglcontextrestored", () => { setup(); lost = false; onRestore(); });

  return {
    begin(width, height, maxSprites) {
      if (lost || !width || !height) return false;
      if (maxSprites > capacity) {
        capacity = Math.max(maxSprites, capacity * 2, 256);
        if (instances.length < capacity * STRIDE) instances = new Float32Array(capacity * STRIDE);
        gl.bufferData(gl.ARRAY_BUFFER, capacity * STRIDE * 4, gl.DYNAMIC_DRAW);
      }
      gl.viewport(0, 0, width, height);
      gl.uniform2f(resolution, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return true;
    },
    sprite(key, halo, x, y, scale, opacity) {
      const level = firstHaloByKey.get(key) ?? cacheSprite(firstHaloByKey, key, Math.round(halo * 5) - 10);
      let palette = uploaded[level];
      if (!palette) {
        palette = paletteOf(doc, level);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, level * TILE * 2, gl.RGBA, gl.UNSIGNED_BYTE, palette.canvas);
        uploaded[level] = palette;
      }
      const code = Math.floor(key / 10_000), hot = code & 1, R = hot ? palette.hot : palette.base;
      const i = count++ * STRIDE;
      instances[i] = x; instances[i + 1] = y; instances[i + 2] = R * scale;
      instances[i + 3] = code; instances[i + 4] = R * 2; instances[i + 5] = (level * 2 + hot) * TILE; instances[i + 6] = opacity;
    },
    end() {
      if (!count) return;
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances, 0, count * STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      count = 0;
    },
  };
}

// The stage quantizes halo keys to half-radius steps. A color keeps its first
// sprite within that bucket when the stage is resized, including in the GPU path.
function cacheSprite(cache, key, entry) {
  if (cache.size >= 6000) {
    let count = 500;
    for (const old of cache.keys()) { cache.delete(old); if (--count === 0) break; }
  }
  cache.set(key, entry);
  return entry;
}

// Vorbereitete WebGL-Renderer je Leinwand (prepareFieldRenderer). Der erste show() einer Bühne legte Kontext, Shader und
// Puffer am Stück an, genau wenn sie in die Nähe kommt (Show-Teaser: rund 8 ms getContext plus Warten auf die GPU bei 6×
// Drossel, 09.12.2026). Wer die Bühne kennt, bevor sie zu sehen ist, legt den Renderer im Leerlauf an; createFieldRenderer()
// übernimmt ihn dann. Gleicher Kontext, gleiche Einstellungen, gleiches Bild.
const prepared = new WeakMap(), taken = new WeakSet();
export function prepareFieldRenderer(canvas) {
  if (prepared.has(canvas) || taken.has(canvas)) return; // schon vorbereitet oder schon in Gebrauch
  let restore = () => {};
  const renderer = webglRenderer(canvas, () => restore());
  prepared.set(canvas, renderer && { renderer, adopt: (onRestore) => { restore = onRestore; } });
}

export function createFieldRenderer(canvas, onRestore) {
  const ready = prepared.get(canvas);
  prepared.delete(canvas); taken.add(canvas);
  if (ready) ready.adopt(onRestore);
  const renderer = ready === undefined ? webglRenderer(canvas, onRestore) : ready?.renderer;
  if (renderer) return renderer;

  const ctx = canvas.getContext("2d"), sprites = new Map();
  const doc = canvas.ownerDocument ?? document;
  function makeSprite(key, halo) {
    const code = Math.floor(key / 10_000), hot = code & 1, R = radiusOf(halo, hot);
    const source = doc.createElement("canvas");
    source.width = source.height = R * 2;
    paintSprite(source.getContext("2d"), 0, 0, R, channelValue((code >> 9) & 15), channelValue((code >> 5) & 15), channelValue((code >> 1) & 15), hot);
    return cacheSprite(sprites, key, { source, R });
  }
  return {
    begin(width, height) {
      if (!width || !height) return false;
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      return true;
    },
    sprite(key, halo, x, y, scale, opacity) {
      const { source, R } = sprites.get(key) ?? makeSprite(key, halo);
      const r = R * scale;
      ctx.globalAlpha = opacity;
      ctx.drawImage(source, x - r, y - r, r * 2, r * 2);
    },
    end() {
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    },
  };
}
