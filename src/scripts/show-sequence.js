// Showfolge einer Fallstudie (CaseStudy.astro, .c-seq): die Standbilder der echten Showdatei (showfolge.json, erzeugt mit
// scripts/showfolge-export.mjs) auf einer Bühne. Jede Drohne behält ihre Spur-ID und fliegt von Bild zu Bild auf geradem
// Weg, alle gemeinsam getaktet und während des Flugs gedimmt, wie in den gemessenen FlyingStars-Übergängen
// (20-katalog-…/show-bewegung-messung). Drohnen, die im nächsten Bild nicht leuchten, gehen aus; neue gehen am Ziel an.
// Keine 3D-Umgebung: 3D-Bilder schwenken nur leicht um die Hochachse, damit die Tiefe sichtbar wird.
// Bewegung nur, solange die Bühne sichtbar ist, die Seite nicht pausiert (Kopfzeile) und keine reduzierte Bewegung gewünscht
// ist; dann wechseln die Bilder nur auf Klick und ohne Flug.
const HOLD = 4200, FLY = 1900, SWAY = 0.2;
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

const sprites = new Map();
function sprite(c) {
  const key = c & 0xf0f0f0;
  if (!sprites.has(key)) {
    const s = document.createElement('canvas'), R = 32, r = ((c >> 16) & 255) | 8, g = ((c >> 8) & 255) | 8, b = (c & 255) | 8;
    s.width = s.height = R * 2;
    const x = s.getContext('2d'), gr = x.createRadialGradient(R, R, 0, R, R, R);
    gr.addColorStop(0, `rgba(${r},${g},${b},0.3)`); gr.addColorStop(0.35, `rgba(${r},${g},${b},0.08)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, R * 2, R * 2); sprites.set(key, s);
  }
  return sprites.get(key);
}
const rgb = (c, a) => `rgba(${Math.min(255, ((c >> 16) & 255) + 20)},${Math.min(255, ((c >> 8) & 255) + 20)},${Math.min(255, (c & 255) + 20)},${a.toFixed(3)})`;
const mix = (a, b, u) => {
  const ch = (s) => Math.round(((a >> s) & 255) * (1 - u) + ((b >> s) & 255) * u);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

// Szene → Lookup je Spur: [x, y, z, Farbe] in Einheiten (längste Bildseite 1000)
function unpack(scene, tracks) {
  const at = new Array(tracks).fill(null), p = scene.p;
  for (let i = 0; i < p.length; i += 5) at[p[i]] = [p[i + 1], p[i + 2], p[i + 3], p[i + 4]];
  // Punktgröße aus der mittleren Fläche je Drohne: dichte Raster (Porträts) bekommen kleinere Punkte
  scene.spacing = Math.sqrt((Math.max(scene.w, 80) * Math.max(scene.h, 80)) / scene.n);
  return at;
}

// Kleines Standbild für die Karte (einmal gezeichnet, kein Leuchten)
function thumb(cv, scene, at) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (!r.width) return;
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, s = Math.min((W * 0.8) / Math.max(scene.w, 1), (H * 0.8) / Math.max(scene.h, 1));
  const dot = Math.max(0.7 * dpr, Math.min(2.2 * dpr, scene.spacing * s * 0.22));
  for (const q of at) {
    if (!q) continue;
    ctx.fillStyle = rgb(q[3], 1);
    ctx.beginPath(); ctx.arc(W / 2 + q[0] * s, H / 2 - q[1] * s, dot, 0, 7); ctx.fill();
  }
}

export async function mountShowSequence(root) {
  const cv = root.querySelector('[data-seq-stage]'), cards = [...root.querySelectorAll('[data-seq-card]')];
  const now = root.querySelector('[data-seq-now]'), pauseBtn = root.querySelector('[data-seq-pause]');
  const data = await fetch(root.dataset.seq).then((r) => r.json());
  const scenes = data.scenes, T = data.tracks, at = scenes.map((s) => unpack(s, T));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, cur = 0, from = 0, flyStart = -1, holdStart = 0, visible = false, paused = false, frame = 0;
  if (reduce && pauseBtn) pauseBtn.hidden = true;
  root.classList.add('is-ready');

  const resize = () => {
    DPR = Math.min(2, devicePixelRatio || 1);
    const r = cv.getBoundingClientRect(); W = r.width * DPR; H = r.height * DPR;
    cv.width = Math.round(W); cv.height = Math.round(H);
    cards.forEach((c, i) => thumb(c.querySelector('canvas'), scenes[i], at[i]));
  };
  // Bild i auf die Bühne eingepasst; unten bleibt Platz für die Beschriftung
  const fitOf = (i) => {
    const s = scenes[i], narrow = W < 700 * DPR;
    const k = Math.min((W * (narrow ? 0.86 : 0.7)) / Math.max(s.w, 1), (H * 0.7) / Math.max(s.h, 1));
    return { k, cx: W / 2, cy: H * (narrow ? 0.44 : 0.46), dot: Math.max(1.1 * DPR, Math.min(3.4 * DPR, s.spacing * k * 0.17)) };
  };
  const place = (q, f, yaw) => {
    const ca = Math.cos(yaw), sa = Math.sin(yaw), X = q[0] * ca + q[2] * sa;
    return [f.cx + X * f.k, f.cy - q[1] * f.k];
  };

  const draw = (t) => {
    ctx.clearRect(0, 0, W, H);
    const flying = flyStart >= 0, u = flying ? Math.min(1, (t - flyStart) / FLY) : 1, e = ease(u);
    const a = at[from], b = at[cur], fa = fitOf(from), fb = fitOf(cur);
    const sway = (i) => (scenes[i].form === '3d' && !reduce ? Math.sin(t / 2600) * SWAY : 0);
    const ya = sway(from), yb = sway(cur), dim = flying ? 1 - 0.5 * Math.sin(Math.PI * u) : 1, dot = fa.dot + (fb.dot - fa.dot) * e;
    const list = [];
    for (let id = 0; id < T; id++) {
      const p = flying ? a[id] : null, q = b[id];
      if (!p && !q) continue;
      let x, y, c, al;
      if (p && q) { const [x0, y0] = place(p, fa, ya), [x1, y1] = place(q, fb, yb); x = x0 + (x1 - x0) * e; y = y0 + (y1 - y0) * e; c = mix(p[3], q[3], e); al = dim; }
      else if (q) { [x, y] = place(q, fb, yb); c = q[3]; al = flying ? Math.max(0, (u - 0.55) / 0.45) : 1; }
      else { [x, y] = place(p, fa, ya); c = p[3]; al = Math.max(0, 1 - u / 0.4); }
      if (al > 0.01) list.push(x, y, c, al);
    }
    ctx.globalCompositeOperation = 'lighter';
    const R = dot * 5 + 3 * DPR;
    for (let i = 0; i < list.length; i += 4) { ctx.globalAlpha = list[i + 3] * 0.8; ctx.drawImage(sprite(list[i + 2]), list[i] - R, list[i + 1] - R, R * 2, R * 2); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < list.length; i += 4) { ctx.fillStyle = rgb(list[i + 2], list[i + 3]); ctx.beginPath(); ctx.arc(list[i], list[i + 1], dot, 0, 7); ctx.fill(); }
    if (flying && u >= 1) { flyStart = -1; holdStart = t; }
  };

  const held = () => reduce || paused || !visible || document.hidden || document.documentElement.classList.contains('motion-paused');
  const label = () => {
    cards.forEach((c, i) => { c.classList.toggle('on', i === cur); c.setAttribute('aria-current', i === cur ? 'step' : 'false'); });
    const card = cards[cur];
    if (now && card) {
      const k = document.createElement('span'), b = document.createElement('b');
      k.className = 'mono'; k.textContent = card.dataset.k; b.textContent = card.querySelector('b').textContent;
      now.replaceChildren(k, b);
    }
    root.style.setProperty('--seq-hold', `${HOLD}ms`);
    root.classList.remove('is-holding'); void root.offsetWidth; if (!held()) root.classList.add('is-holding');
  };
  const go = (i, t = performance.now()) => {
    if (i === cur && flyStart < 0) return;
    from = cur; cur = (i + scenes.length) % scenes.length;
    flyStart = reduce ? -1 : t; holdStart = t; label();
    if (reduce || held()) draw(t);
    const card = cards[cur], rail = card?.parentElement?.parentElement;
    if (card && rail && rail.scrollWidth > rail.clientWidth) rail.scrollTo({ left: card.offsetLeft - (rail.clientWidth - card.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
  };
  const loop = (t) => {
    frame = 0;
    if (held()) { draw(t); return; }
    if (flyStart < 0 && t - holdStart > HOLD) go(cur + 1, t);
    draw(t);
    frame = requestAnimationFrame(loop);
  };
  // Nach jeder Unterbrechung beginnt die Haltezeit des aktuellen Bilds neu (der Fortschrittsbalken der Karte ebenso)
  const run = () => { if (!frame && !held()) { holdStart = performance.now(); label(); frame = requestAnimationFrame(loop); } };

  cards.forEach((c, i) => c.addEventListener('click', () => { go(i); run(); }));
  pauseBtn?.addEventListener('click', () => {
    paused = !paused; pauseBtn.setAttribute('aria-pressed', String(paused));
    pauseBtn.querySelector('[data-seq-pause-label]').textContent = paused ? pauseBtn.dataset.play : pauseBtn.dataset.pause;
    root.classList.toggle('is-paused', paused);
    if (paused) root.classList.remove('is-holding'); else run();
  });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) run(); else root.classList.remove('is-holding'); }, { threshold: 0.25 }).observe(cv);
  document.addEventListener('visibilitychange', run);
  document.addEventListener('flyingstars:motion-change', () => { if (held()) root.classList.remove('is-holding'); run(); });
  if ('ResizeObserver' in window) new ResizeObserver(() => { resize(); draw(performance.now()); }).observe(cv);
  resize(); label(); draw(performance.now()); run();
}
