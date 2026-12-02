// Showfolge einer Fallstudie im Kopf der Seite (CaseStudy.astro, .c-hero.has-seq). Marc, 02.12.2026: die Show soll das
// Hauptinterface der Fallstudie sein, groß oben, die Motive als Karten darunter, und sie muss sich bewegen („die Farbe und
// die Helligkeit … das ist das essentielle Ding, was so eine LED-Wand zum Leben erweckt“).
// Daten: je Szene ein Ausschnitt aus der echten Showdatei (public/media/projekte/<slug>/showfolge/<id>.json, erzeugt mit
// showfolge-export.py, Format show-data.js). Jede Drohne spielt ihre Originalspur, Position, Farbe und Helligkeit. Zwischen
// zwei Ausschnitten fliegt jede Drohne auf geradem Weg von ihrem Platz zu ihrem Platz im nächsten, gedimmt (wie die gemessenen
// FlyingStars-Übergänge). Ausschnitte laden einzeln nach, der nächste schon während des laufenden.
// Bewegung nur, solange die Bühne sichtbar ist, die Seite nicht pausiert (Kopfzeile, eigener Knopf) und keine reduzierte
// Bewegung gewünscht ist; dann steht je Szene ein Bild aus ihrer Mitte, die Karten wechseln es ohne Flug.
import { unpackClip, sampleTrack } from './show-data.js';

const FLY = 1.9;
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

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

export async function mountShowSequence(root) {
  const cv = root.querySelector('[data-seq-stage]'), rail = root.querySelector('[data-seq-rail]');
  const cards = [...root.querySelectorAll('[data-seq-card]')], pauseBtn = root.querySelector('[data-seq-pause]');
  const base = root.dataset.seq.replace(/\.json$/, '/');
  const index = await fetch(root.dataset.seq).then((r) => r.json());
  const scenes = index.scenes, T = index.tracks, N = scenes.length;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = cv.getContext('2d');
  const clips = new Map();
  const load = (i) => {
    const id = scenes[(i + N) % N].id;
    if (!clips.has(id)) clips.set(id, fetch(`${base}${id}.json`).then((r) => { if (!r.ok) throw new Error(`Showfolge ${id}: HTTP ${r.status}`); return r.json(); }).then(unpackClip).catch((e) => { clips.delete(id); throw e; }));
    return clips.get(id);
  };
  const ready = new Map(); // id → entpackter Ausschnitt, sobald geladen
  const get = async (i) => { const c = await load(i); ready.set(c.id, c); return c; };

  // Zustand: aktuelle Szene und Zeit darin; während eines Flugs der Ausgangszustand jeder Drohne (Bildschirm) und ihr Ziel
  let W = 0, H = 0, DPR = 1, cur = 0, tau = 0, flying = false, flyT = 0, next = 0, visible = false, paused = false, frame = 0, last = 0;
  const shown = new Float32Array(T * 7), from = new Float32Array(T * 7), tmp = new Float32Array(7);
  let room = { x: 0, y: 0, w: 1, h: 1 };
  if (reduce && pauseBtn) pauseBtn.hidden = true;

  const resize = () => {
    DPR = Math.min(2, devicePixelRatio || 1);
    const r = cv.getBoundingClientRect(); W = r.width * DPR; H = r.height * DPR;
    cv.width = Math.round(W); cv.height = Math.round(H);
    // Platz für die Formation: unter der Kopfzeile, über den Karten, im Querformat rechts vom Titel (die Bühne liegt dort
    // ohnehin im rechten Teil des Kopfes, ihr linker Rand blendet aus)
    const top = Math.max(0, (root.querySelector('.c-top')?.getBoundingClientRect().bottom ?? r.top) - r.top) + 12;
    const bottom = rail ? Math.min(r.height, rail.getBoundingClientRect().top - r.top) - 16 : r.height;
    const wide = r.width > 0 && getComputedStyle(cv.parentElement).position === 'absolute';
    const left = wide ? r.width * 0.3 : 0;
    room = { x: left * DPR, y: top * DPR, w: (r.width - left) * DPR, h: Math.max(80, bottom - top) * DPR };
  };
  // Einpassung je Ausschnitt: die Box aus dem Export, mittig im freien Raum
  const fitOf = (c) => {
    const [lo, hi] = c.box, w = Math.max(hi[0] - lo[0], 0.2), h = Math.max(hi[1] - lo[1], 0.2);
    const k = Math.min((room.w * 0.88) / w, (room.h * 0.9) / h), spacing = Math.sqrt((w * h) / Math.max(1, c.lit));
    return { k, cx: room.x + room.w / 2 - ((lo[0] + hi[0]) / 2) * k, cy: room.y + room.h / 2 + ((lo[1] + hi[1]) / 2) * k, dot: Math.max(1.1 * DPR, Math.min(3.4 * DPR, spacing * k * 0.17)) };
  };
  /** Zustand aller Drohnen eines Ausschnitts zur Zeit t, in Bildschirmpunkten, nach out (x, y, Punktgröße, r, g, b, a). */
  const state = (c, t, out) => {
    const f = fitOf(c);
    for (let j = 0; j < T; j++) {
      const o = j * 7;
      if (j >= c.K || !sampleTrack(c, j, t, tmp)) { out[o + 6] = 0; continue; }
      out[o] = f.cx + tmp[0] * f.k; out[o + 1] = f.cy - tmp[1] * f.k; out[o + 2] = f.dot;
      out[o + 3] = tmp[3]; out[o + 4] = tmp[4]; out[o + 5] = tmp[5]; out[o + 6] = tmp[6];
    }
  };
  const target = new Float32Array(T * 7);

  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (let o = 0; o < shown.length; o += 7) {
      const a = shown[o + 6]; if (a < 0.01) continue;
      const R = shown[o + 2] * 5 + 3 * DPR; ctx.globalAlpha = a * 0.8;
      ctx.drawImage(sprite(shown[o + 3] | 0, shown[o + 4] | 0, shown[o + 5] | 0), shown[o] - R, shown[o + 1] - R, R * 2, R * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    for (let o = 0; o < shown.length; o += 7) {
      const a = shown[o + 6]; if (a < 0.01) continue;
      ctx.fillStyle = `rgba(${Math.min(255, shown[o + 3] + 20) | 0},${Math.min(255, shown[o + 4] + 20) | 0},${Math.min(255, shown[o + 5] + 20) | 0},${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(shown[o], shown[o + 1], shown[o + 2], 0, 7); ctx.fill();
    }
  };

  const mark = () => {
    cards.forEach((c, i) => { const on = i === (flying ? next : cur); c.classList.toggle('on', on); if (on) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); });
    const card = cards[flying ? next : cur];
    // die aktive Karte sichtbar halten, ohne die Seite zu scrollen (nur die Kartenleiste)
    if (card && rail && rail.scrollWidth > rail.clientWidth) {
      const l = card.parentElement.offsetLeft, rw = rail.clientWidth;
      if (l < rail.scrollLeft || l + card.offsetWidth > rail.scrollLeft + rw) rail.scrollTo({ left: l - (rw - card.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
    }
  };
  const progress = (u) => { const card = cards[cur]; if (card) card.style.setProperty('--p', String(Math.max(0, Math.min(1, u)))); };

  const go = async (i) => {
    i = (i + N) % N;
    if (reduce) { cur = i; const c = await get(i); state(c, c.duration / 2, shown); mark(); draw(); return; }
    // Flug vom gerade gezeigten Zustand zum Anfang des Ziels
    from.set(shown); next = i; flying = true; flyT = -1; mark();
    const c = await get(i);
    if (next !== i) return; // inzwischen anderes Ziel gewählt
    state(c, 0, target); flyT = 0;
    get(i + 1).catch(() => {});
    run();
  };

  const step = (dt) => {
    if (flying) {
      if (flyT < 0) return; // Ziel lädt noch: der letzte Zustand bleibt stehen
      flyT += dt;
      const u = Math.min(1, flyT / FLY), e = ease(u), dim = 1 - 0.45 * Math.sin(Math.PI * u);
      for (let o = 0; o < shown.length; o += 7) {
        const a0 = from[o + 6], a1 = target[o + 6];
        if (a0 > 0.01 && a1 > 0.01) {
          for (let d = 0; d < 6; d++) shown[o + d] = from[o + d] + (target[o + d] - from[o + d]) * e;
          shown[o + 6] = (a0 + (a1 - a0) * e) * dim;
        } else if (a1 > 0.01) { for (let d = 0; d < 6; d++) shown[o + d] = target[o + d]; shown[o + 6] = a1 * Math.max(0, (u - 0.55) / 0.45); }
        else if (a0 > 0.01) { for (let d = 0; d < 6; d++) shown[o + d] = from[o + d]; shown[o + 6] = a0 * Math.max(0, 1 - u / 0.4); }
        else shown[o + 6] = 0;
      }
      if (u >= 1) { flying = false; cur = next; tau = 0; mark(); }
      return;
    }
    const c = ready.get(scenes[cur].id);
    if (!c) return;
    tau += dt;
    if (tau >= c.duration) { go(cur + 1); return; }
    state(c, tau, shown); progress(tau / c.duration);
  };

  const held = () => reduce || paused || !visible || document.hidden || document.documentElement.classList.contains('motion-paused');
  const loop = (now) => {
    frame = 0;
    if (held()) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    step(dt); draw();
    frame = requestAnimationFrame(loop);
  };
  function run() { if (!frame && !held()) { last = 0; root.classList.add('is-playing'); frame = requestAnimationFrame(loop); } }

  cards.forEach((c, i) => c.addEventListener('click', () => go(i)));
  pauseBtn?.addEventListener('click', () => {
    paused = !paused; pauseBtn.setAttribute('aria-pressed', String(paused));
    pauseBtn.setAttribute('aria-label', paused ? pauseBtn.dataset.play : pauseBtn.dataset.pause);
    pauseBtn.title = pauseBtn.getAttribute('aria-label');
    root.classList.toggle('is-paused', paused);
    run();
  });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }, { threshold: 0.15 }).observe(cv);
  document.addEventListener('visibilitychange', run);
  document.addEventListener('flyingstars:motion-change', run);
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    resize();
    const c = ready.get(scenes[cur].id);
    if (c && !flying) { state(c, reduce ? c.duration / 2 : tau, shown); draw(); }
  }).observe(cv);

  resize();
  const first = await get(0);
  state(first, reduce ? first.duration / 2 : 0, shown);
  get(1).catch(() => {});
  root.classList.add('seq-ready');
  mark(); draw(); run();
}
