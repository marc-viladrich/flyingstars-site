// Schlanker Canvas-2D-Player für die kuratierten Referenzen-Hover-Teaser (FST1).
// Wird erst beim ersten echten Nutzerkontakt (Hover, Tastaturfokus, Vorschau-Knopf) dynamisch
// nachgeladen — null Bytes Download und null Dekodierarbeit beim initialen Seitenaufbau.
import { decodeTeaserFsb, sampleTeaserFrame } from './reference-teaser-format.mjs';

const MAX_CACHED_TEASERS = 6;
const MAX_SPRITES = 512;
const DPR_CAP = 1.5;

const decodedCache = new Map();
const sprites = new Map();

function glowSprite(r, g, b, dotRatio) {
  const qr = r >> 4;
  const qg = g >> 4;
  const qb = b >> 4;
  const qd = Math.min(31, Math.max(1, Math.round(dotRatio * 40)));
  const key = (((qr << 8) | (qg << 4) | qb) << 5) | qd;
  let sprite = sprites.get(key);
  if (sprite) return sprite;

  const R = 24;
  const cr = qr * 16 + 8;
  const cg = qg * 16 + 8;
  const cb = qb * 16 + 8;
  sprite = document.createElement('canvas');
  sprite.width = sprite.height = R * 2;
  const ctx = sprite.getContext('2d');
  if (!ctx) return sprite;

  const gr = ctx.createRadialGradient(R, R, 0, R, R, R);
  gr.addColorStop(0, `rgba(${cr},${cg},${cb},0.26)`);
  gr.addColorStop(0.35, `rgba(${cr},${cg},${cb},0.07)`);
  gr.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, R * 2, R * 2);

  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgb(${Math.min(255, cr + 18)},${Math.min(255, cg + 18)},${Math.min(255, cb + 18)})`;
  ctx.beginPath();
  ctx.arc(R, R, (qd / 40) * R, 0, Math.PI * 2);
  ctx.fill();

  if (sprites.size >= MAX_SPRITES) {
    let drop = 128;
    for (const oldKey of sprites.keys()) {
      sprites.delete(oldKey);
      if (--drop <= 0) break;
    }
  }
  sprites.set(key, sprite);
  return sprite;
}

/**
 * @param {string} src
 * @param {{ signal?: AbortSignal, fetchImpl?: typeof fetch }} [opts]
 */
export async function loadTeaser(src, { signal, fetchImpl = fetch } = {}) {
  if (decodedCache.has(src)) {
    const hit = decodedCache.get(src);
    decodedCache.delete(src);
    decodedCache.set(src, hit);
    return hit;
  }
  const res = await fetchImpl(src, { signal });
  if (!res.ok) throw new Error(`Teaser ${src}: HTTP ${res.status}`);
  const buffer = await res.arrayBuffer();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const teaser = decodeTeaserFsb(buffer);
  decodedCache.set(src, teaser);
  if (decodedCache.size > MAX_CACHED_TEASERS) {
    const oldest = decodedCache.keys().next().value;
    if (oldest) decodedCache.delete(oldest);
  }
  return teaser;
}

/**
 * Startet eine einzelne Teaser-Wiedergabe auf `canvas` und gibt eine Stopp-Funktion zurück.
 * Beim Stoppen werden rAF, ResizeObserver und Canvas-Puffer sofort freigegeben.
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   teaser: ReturnType<typeof decodeTeaserFsb>,
 *   segments?: HTMLElement[],
 *   onFirstFrame?: () => void,
 * }} opts
 * @returns {() => void}
 */
export function startTeaserPlayback({
  canvas,
  teaser,
  segments = [],
  onFirstFrame = () => {},
}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const sampleOut = new Float32Array(teaser.maxTracks * 6);
  let stopped = false;
  let rafId = 0;
  let startedAt = 0;
  let firstPainted = false;
  let lastShot = -1;
  let cw = 0;
  let ch = 0;
  let dpr = 1;

  const measure = () => {
    dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width * dpr));
    const nextH = Math.max(1, Math.round(rect.height * dpr));
    if (nextW !== cw || nextH !== ch) {
      cw = nextW;
      ch = nextH;
      canvas.width = cw;
      canvas.height = ch;
    }
  };

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => { if (!stopped) measure(); });
    ro.observe(canvas);
  }
  measure();

  const updateProgress = (shotIndex, progress) => {
    if (!segments.length) return;
    if (shotIndex !== lastShot) {
      lastShot = shotIndex;
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        seg.classList.toggle('is-done', i < shotIndex);
        seg.classList.toggle('is-active', i === shotIndex);
        if (i !== shotIndex) seg.style.setProperty('--p', i < shotIndex ? '1' : '0');
      }
    }
    const activeSeg = segments[shotIndex];
    if (activeSeg) activeSeg.style.setProperty('--p', progress.toFixed(3));
  };

  const drawFrame = (timeSec) => {
    if (!cw || !ch) return;
    const { shotIndex, progress, count, spacing } = sampleTeaserFrame(teaser, timeSec, sampleOut, true);
    ctx.clearRect(0, 0, cw, ch);

    // 16:9-Normkoordinaten (Höhe = 1): auf schmaleren 16:10-Karten isotrop einpassen, nie beschneiden
    const scale = Math.min(cw * (9 / 16), ch);
    const ox = cw * 0.5;
    const oy = ch * 0.5;
    const spacingPx = spacing * scale;
    const dot = Math.max(1.1 * dpr, Math.min(3.1 * dpr, spacingPx * 0.18));
    const halo = Math.max(dot * 1.6, Math.min(dot * 4.6 + 2.5 * dpr, spacingPx * 0.52));
    const R = Math.max(2, Math.round(halo));
    const dotRatio = dot / R;

    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0, o = 0; k < count; k++, o += 6) {
      const a = sampleOut[o + 5];
      if (a < 0.015) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(
        glowSprite(sampleOut[o + 2] | 0, sampleOut[o + 3] | 0, sampleOut[o + 4] | 0, dotRatio),
        ox + sampleOut[o] * scale - R,
        oy - sampleOut[o + 1] * scale - R,
        R * 2,
        R * 2,
      );
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    updateProgress(shotIndex, progress);

    if (!firstPainted) {
      firstPainted = true;
      onFirstFrame();
    }
  };

  const START_OFFSET = 0.16;
  const tick = (now) => {
    if (stopped) return;
    if (!startedAt) startedAt = now;
    const elapsedSec = START_OFFSET + (now - startedAt) / 1000;
    drawFrame(elapsedSec);
    rafId = requestAnimationFrame(tick);
  };

  // Erstes Bild sofort zeichnen, damit die Überblendung nahtlos ohne dunklen Blitz greift
  drawFrame(START_OFFSET);
  rafId = requestAnimationFrame(tick);

  return () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(rafId);
    ro?.disconnect();
    for (const seg of segments) {
      seg.classList.remove('is-done', 'is-active');
      seg.style.removeProperty('--p');
    }
    canvas.width = 0;
    canvas.height = 0;
  };
}
