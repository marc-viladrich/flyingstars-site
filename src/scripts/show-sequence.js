// Showfolge einer Fallstudie (CaseStudy.astro). Marc, 02.12.2026: die Show ist das Hauptinterface, oben im Kopf mit den
// Motiven als Karten; darunter erzählt die Geschichte mit denselben Animationen statt Fotos (wie die Blog-Szenen).
// Daten: je Szene ein Ausschnitt aus der echten Showdatei (public/media/projekte/<slug>/showfolge/<id>.json, Format 3 aus
// showfolge-export.py, show-data.js). Jede Drohne spielt ihre Originalspur. Folgt eine Szene in der Show direkt auf die
// vorige, läuft die Wiedergabe ohne Schnitt weiter (der echte Übergang, auch durch die lebendigen Wolken der Show); sonst und
// bei einem Sprung fliegt jede Drohne auf geradem Weg zu ihrem Platz im nächsten Bild, gedimmt.
// Tempo: „1×“ ist fünffache Showzeit (Marc: „5x ist eigentlich ganz gut … das kann dann gerne einfach das 1x sein“).
// Bewegung nur, solange die Bühne sichtbar ist, die Seite nicht pausiert (Kopfzeile, eigener Knopf) und keine reduzierte
// Bewegung gewünscht ist; dann steht je Szene ihr Standbild, Karten und Schritte wechseln es ohne Flug.
import { unpackClip, sampleTrack } from './show-data.js';

const FLY = 1.6, FADE = 0.7;
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const sprites = new Map();
function sprite(r, g, b) {
  const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
  if (!sprites.has(key)) {
    const s = document.createElement('canvas'), R = 32, c = `${(r >> 4) * 16 + 8},${(g >> 4) * 16 + 8},${(b >> 4) * 16 + 8}`;
    s.width = s.height = R * 2;
    const x = s.getContext('2d'), gr = x.createRadialGradient(R, R, 0, R, R, R);
    gr.addColorStop(0, `rgba(${c},0.3)`); gr.addColorStop(0.35, `rgba(${c},0.08)`); gr.addColorStop(1, `rgba(${c},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, R * 2, R * 2); sprites.set(key, s);
  }
  return sprites.get(key);
}

const indexes = new Map(), clips = new Map();
const loadIndex = (url) => { if (!indexes.has(url)) indexes.set(url, fetch(url).then((r) => r.json())); return indexes.get(url); };
function loadClip(base, id) {
  const url = `${base}${id}.json`;
  if (!clips.has(url)) clips.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(`Showfolge ${id}: HTTP ${r.status}`); return r.json(); }).then(unpackClip).catch((e) => { clips.delete(url); throw e; }));
  return clips.get(url);
}

/**
 * Eine Bühne. opts: canvas, src (showfolge.json), room() → freier Platz in CSS-Pixeln {x, y, w, h} relativ zur Leinwand,
 * advance (true: nach der Szene weiter zur nächsten; false: die Szene wiederholt sich), onScene(i), onProgress(u).
 */
async function createPlayer({ canvas, src, room: roomOf, advance = true, story = false, onScene = () => {}, onProgress = () => {} }) {
  const index = await loadIndex(src), base = src.replace(/\.json$/, '/');
  // Szenen nur für die Geschichte (storyOnly, z. B. der QR-Code des Teasers) stehen nicht in der Show oben
  const scenes = story ? index.scenes : index.scenes.filter((s) => !s.storyOnly), T = index.tracks, N = scenes.length, ctx = canvas.getContext('2d');
  // Tempo je Show und Szene (Marc, Runde 3: Bokkenrijders fünffach, Triple Z in Echtzeit, das flackernde Herz halb so schnell)
  const BASE = index.speed ?? 5, sceneSpeed = (i) => scenes[i]?.speed ?? 1;
  const shown = new Float32Array(T * 7), from = new Float32Array(T * 7), target = new Float32Array(T * 7), tmp = new Float32Array(7);
  const ready = new Map();
  const get = async (i) => { const c = await loadClip(base, scenes[(i + N) % N].id); ready.set(c.id, c); return c; };
  let W = 0, H = 0, DPR = 1, cur = 0, tau = 0, flying = false, flyT = 0, next = 0, speed = BASE, fade = -1, room = { x: 0, y: 0, w: 1, h: 1 };
  let visible = false, paused = false, frame = 0, last = 0, active = true;

  const resize = () => {
    DPR = Math.min(2, devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect(); W = r.width * DPR; H = r.height * DPR;
    canvas.width = Math.round(W); canvas.height = Math.round(H);
    const q = roomOf(r); room = { x: q.x * DPR, y: q.y * DPR, w: Math.max(40, q.w) * DPR, h: Math.max(40, q.h) * DPR };
  };
  const fitOf = (c) => {
    const [lo, hi] = c.box, w = Math.max(hi[0] - lo[0], 0.2), h = Math.max(hi[1] - lo[1], 0.2);
    const k = Math.min((room.w * 0.9) / w, (room.h * 0.92) / h), spacing = Math.sqrt((w * h) / Math.max(1, c.lit)) * k;
    // Punkte wie in Runde 1 (Marc, Runde 3: größere Punkte wirkten „nach Plastik … nicht mehr haptisch“). Nur der Halo
    // bleibt unter dem halben Rasterabstand: dichte LED-Raster (Porträts) verschwimmen sonst und verlieren den Kontrast.
    const dot = Math.max(1.1 * DPR, Math.min(3.4 * DPR, spacing * 0.17));
    return { k, cx: room.x + room.w / 2 - ((lo[0] + hi[0]) / 2) * k, cy: room.y + room.h / 2 + ((lo[1] + hi[1]) / 2) * k, dot, halo: Math.max(dot * 1.6, Math.min(dot * 5 + 3 * DPR, spacing * 0.5)) };
  };
  /** Zustand aller Drohnen eines Ausschnitts zur Zeit t in Bildschirmpunkten: x, y, Punkt, Halo, r, g, b … a (7 Werte: Halo über Punktgröße kodiert). */
  const state = (c, t, out) => {
    const f = fitOf(c);
    for (let j = 0; j < T; j++) {
      const o = j * 7;
      if (j >= c.K || !sampleTrack(c, j, t, tmp)) { out[o + 6] = 0; continue; }
      out[o] = f.cx + tmp[0] * f.k; out[o + 1] = f.cy - tmp[1] * f.k; out[o + 2] = Math.min(f.dot, 999) + Math.round(f.halo) * 1000; // Halo (ganze Pixel) ×1000 + Punktradius
      out[o + 3] = tmp[3]; out[o + 4] = tmp[4]; out[o + 5] = tmp[5]; out[o + 6] = tmp[6];
    }
  };

  // Schleife der Geschichte: aus- und wieder einblenden statt zurückzufliegen (Marc: die Rücksprünge wirkten „awkward“)
  const fadeK = () => (fade < 0 ? 1 : fade < FADE ? 1 - fade / FADE : Math.min(1, (fade - FADE) / FADE));
  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (let o = 0; o < shown.length; o += 7) {
      const a = shown[o + 6] * fadeK(); if (a < 0.01) continue;
      const R = Math.floor(shown[o + 2] / 1000) || 3 * DPR; ctx.globalAlpha = a * 0.8;
      ctx.drawImage(sprite(shown[o + 3] | 0, shown[o + 4] | 0, shown[o + 5] | 0), shown[o] - R, shown[o + 1] - R, R * 2, R * 2);
    }
    // Kerne ebenfalls additiv: eine gedimmte Drohne legt sich nie dunkel über eine helle (Marc: dunkle Punkte „überdecken“
    // die farbigen, Sternenfunkeln, Mondsichel); ein dunkler Kern addiert fast nichts, wie eine Drohne am Himmel
    ctx.globalAlpha = 1;
    for (let o = 0; o < shown.length; o += 7) {
      const a = shown[o + 6] * fadeK(); if (a < 0.01) continue;
      ctx.fillStyle = `rgba(${Math.min(255, shown[o + 3] + 16) | 0},${Math.min(255, shown[o + 4] + 16) | 0},${Math.min(255, shown[o + 5] + 16) | 0},${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(shown[o], shown[o + 1], shown[o + 2] % 1000, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  const go = async (i, { seamless = false } = {}) => {
    i = (i + N) % N;
    if (reduce()) { cur = i; onScene(i); const c = await get(i); if (cur === i) { state(c, c.duration / 2, shown); draw(); } return; }
    if (seamless) {
      const c = await get(i); cur = i; tau = 0; flying = false; onScene(i); state(c, 0, shown); get(i + 1).catch(() => {}); return;
    }
    from.set(shown); next = i; flying = true; flyT = -1; onScene(i);
    const c = await get(i);
    if (next !== i) return;
    state(c, 0, target); flyT = 0;
    get(i + 1).catch(() => {});
    run();
  };

  const step = (dt) => {
    if (flying) {
      if (flyT < 0) return;
      flyT += dt;
      const u = Math.min(1, flyT / FLY), e = ease(u), dim = 1 - 0.45 * Math.sin(Math.PI * u);
      for (let o = 0; o < shown.length; o += 7) {
        const a0 = from[o + 6], a1 = target[o + 6];
        if (a0 > 0.01 && a1 > 0.01) {
          for (const d of [0, 1, 3, 4, 5]) shown[o + d] = from[o + d] + (target[o + d] - from[o + d]) * e;
          shown[o + 2] = e < 0.5 ? from[o + 2] : target[o + 2];
          shown[o + 6] = (a0 + (a1 - a0) * e) * dim;
        } else if (a1 > 0.01) { for (let d = 0; d < 6; d++) shown[o + d] = target[o + d]; shown[o + 6] = a1 * Math.max(0, (u - 0.55) / 0.45); }
        else if (a0 > 0.01) { for (let d = 0; d < 6; d++) shown[o + d] = from[o + d]; shown[o + 6] = a0 * Math.max(0, 1 - u / 0.4); }
        else shown[o + 6] = 0;
      }
      if (u >= 1) { flying = false; cur = next; tau = 0; }
      return;
    }
    const c = ready.get(scenes[cur].id);
    if (!c) return;
    if (fade >= 0) {
      fade += dt;
      if (fade >= FADE && tau >= c.duration) tau = 0; // dunkel: von vorn
      if (fade >= 2 * FADE) fade = -1;
      if (tau > 0) { state(c, tau, shown); return; }
    }
    tau += dt * speed * sceneSpeed(cur);
    if (tau >= c.duration) {
      if (!advance) { tau = c.duration; if (fade < 0) fade = 0; state(c, tau, shown); return; }
      // direkt anschließende Szene: ohne Schnitt weiter (echter Übergang der Show)
      const n = (cur + 1) % N, seamless = n > 0 && Math.abs(scenes[n].from - scenes[cur].to) < 0.05;
      go(n, { seamless }); return;
    }
    state(c, tau, shown); onProgress(tau / c.duration);
  };

  const held = () => !active || reduce() || paused || !visible || document.hidden || document.documentElement.classList.contains('motion-paused');
  const loop = (now) => {
    frame = 0;
    if (held()) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    step(dt); draw();
    frame = requestAnimationFrame(loop);
  };
  function run() { if (!frame && !held()) { last = 0; frame = requestAnimationFrame(loop); } }

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }, { threshold: 0.1 }).observe(canvas);
  document.addEventListener('visibilitychange', run);
  document.addEventListener('flyingstars:motion-change', run);
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    resize();
    const c = ready.get(scenes[cur].id);
    if (c && !flying) { state(c, reduce() ? c.duration / 2 : tau, shown); draw(); }
  }).observe(canvas);

  resize();
  const first = await get(0);
  state(first, reduce() ? first.duration / 2 : 0, shown);
  get(1).catch(() => {});
  draw(); onScene(0); run();
  return {
    scenes, go,
    get current() { return flying ? next : cur; },
    setPaused(p) { paused = p; run(); },
    setSpeed(k) { speed = BASE * k; },
    setActive(a) { active = a; run(); },
  };
}

/** Kopf der Fallstudie: Bühne rechts vom Titel, Karten darunter mit Pfeilen, Pause und Tempo (0,5× · 1× · 2×). */
export async function mountShowSequence(root) {
  const canvas = root.querySelector('[data-seq-stage]'), rail = root.querySelector('[data-seq-rail]');
  const cards = [...root.querySelectorAll('[data-seq-card]')], pauseBtn = root.querySelector('[data-seq-pause]');
  const speeds = [...root.querySelectorAll('[data-seq-speed]')];
  if (reduce()) { if (pauseBtn) pauseBtn.hidden = true; speeds.forEach((b) => { b.closest('[data-seq-speeds]')?.setAttribute('hidden', ''); }); }
  let cur = 0;
  const mark = (i) => {
    cur = i;
    cards.forEach((c, k) => { const on = k === i; c.classList.toggle('on', on); if (on) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); c.style.setProperty('--p', '0'); });
    const card = cards[i];
    if (card && rail && rail.scrollWidth > rail.clientWidth) {
      const l = card.parentElement.offsetLeft, rw = rail.clientWidth;
      if (l < rail.scrollLeft || l + card.offsetWidth > rail.scrollLeft + rw) rail.scrollTo({ left: l - (rw - card.offsetWidth) / 2, behavior: reduce() ? 'auto' : 'smooth' });
    }
  };
  // Platz für die Formation: unter der Kopfzeile, über den Karten, im Querformat rechts vom Titel
  const room = (r) => {
    const top = Math.max(0, (root.querySelector('.c-top')?.getBoundingClientRect().bottom ?? r.top) - r.top) + 12;
    const bottom = rail ? Math.min(r.height, rail.getBoundingClientRect().top - r.top) - 16 : r.height;
    const wide = getComputedStyle(canvas.parentElement).position === 'absolute', left = wide ? r.width * 0.3 : 0;
    return { x: left, y: top, w: r.width - left, h: bottom - top };
  };
  const player = await createPlayer({ canvas, src: root.dataset.seq, room, onScene: mark, onProgress: (u) => cards[cur]?.style.setProperty('--p', u.toFixed(3)) });
  root.classList.add('seq-ready');
  cards.forEach((c, i) => c.addEventListener('click', () => player.go(i)));
  pauseBtn?.addEventListener('click', () => {
    const p = pauseBtn.getAttribute('aria-pressed') !== 'true';
    pauseBtn.setAttribute('aria-pressed', String(p));
    pauseBtn.setAttribute('aria-label', p ? pauseBtn.dataset.play : pauseBtn.dataset.pause); pauseBtn.title = pauseBtn.getAttribute('aria-label');
    player.setPaused(p);
  });
  speeds.forEach((b) => b.addEventListener('click', () => {
    speeds.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    player.setSpeed(Number(b.dataset.seqSpeed));
  }));
}

/**
 * Geschichte unter dem Kopf (c-story mit data-story-scene): die klebende Bühne zeigt die Szene des Schritts in der Mitte des
 * Bildschirms und wiederholt sie; beim Wechsel fliegt die Formation ins nächste Bild (wie die Blog-Szenen).
 */
export async function mountStoryShow(root) {
  const canvas = root.querySelector('[data-story-stage]');
  const steps = [...root.querySelectorAll('[data-story-step]')];
  const ids = steps.map((s) => s.dataset.storyScene);
  const player = await createPlayer({ canvas, src: root.dataset.storySeq, advance: false, story: true, room: (r) => ({ x: 0, y: 0, w: r.width, h: r.height }) });
  const at = (id) => player.scenes.findIndex((s) => s.id === id);
  root.classList.add('seq-ready');
  const show = (k) => { const i = at(ids[k]); if (i >= 0 && i !== player.current) player.go(i); };
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) show(steps.indexOf(e.target)); }), { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach((s) => io.observe(s));
  show(0);
}
