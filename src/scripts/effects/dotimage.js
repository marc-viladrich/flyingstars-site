// Bilder mit Interaktion (Anlass-Karten, Referenzen, Team): Beim Hovern wird das ganze Bild zu Lichtpunkten,
// beim Verlassen wieder zum Foto, jederzeit umkehrbar.
// Ablauf wie eine Show am Nachthimmel: Eine organische Welle aus Lichtpunkten läuft direkt über das Foto und
// zeichnet es neu, danach glüht es ruhig weiter. Alles stetig: kein Effekt schaltet hart ein.
// Günstig: Die Lichter werden einmal (im Leerlauf) in sechs Bänder plus eine Schein-Ebene vorgerendert;
// pro Frame kopiert der Browser nur diese sieben fertigen Ebenen übereinander, statt tausende Punkte zu zeichnen.
// Erscheinen beim Scrollen übernimmt der Vorhang-Reveal aus dem Prototyp (CSS, .pre).
// Bewusst ohne Import aus swarm.js: das Modul läuft auf jeder Seite mit Bildkarten und soll klein bleiben (ca. 2 KB gzip),
// der Schwarm samt Formationsplaner kommt nur auf Seiten mit Formationen dazu.
import { REVEAL_MARGIN } from '../reveal-point.js';
import { afterLayoutMotion } from '../layout-motion.mjs';
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const motionPaused = () => document.documentElement.classList.contains('motion-paused');
function hash(a, b = 0) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const still = () => reduceMotion() || motionPaused();

const BANDS = 6;
const ease = u => u * u * (3 - 2 * u);
const clamp01 = u => Math.min(1, Math.max(0, u));

// object-position des sichtbaren Fotos (z. B. Porträts 50 % 25 %): der Ausschnitt der Lichtpunkte muss derselbe sein,
// sonst verrutscht das Bild beim Hover (Marc, 31.10.2026, Team auf dem Handy). Nur Prozentwerte und Schlüsselwörter.
function objectPos(el) {
  const kw = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 };
  const parts = getComputedStyle(el).objectPosition.split(/\s+/);
  const v = t => (t in kw ? kw[t] : t.endsWith('%') ? parseFloat(t) / 100 : 0.5);
  return { x: v(parts[0] || '50%'), y: v(parts[1] || '50%') };
}

/** Bildausschnitt (in echten Bildpixeln), den das Zellraster zeigt: genau wie object-fit: cover mit object-position auf
 *  den Rahmen W×H, davon der Teil, den das zentrierte Raster aus cols×rows Zellen à step px abdeckt. Getestet in
 *  dotimage.test.mjs: Ein Bildpunkt muss in Foto und Lichtpunkten an derselben Stelle des Rahmens liegen. */
export function coverCrop(nw, nh, W, H, cols, rows, step, pos = { x: 0.5, y: 0.5 }) {
  const k = Math.max(W / nw, H / nh);
  const rx = (nw - W / k) * pos.x, ry = (nh - H / k) * pos.y;
  const gx = (W - cols * step) / 2, gy = (H - rows * step) / 2;
  return { sx: rx + gx / k, sy: ry + gy / k, sw: (cols * step) / k, sh: (rows * step) / k, k, rx, ry, gx, gy };
}

// WebKit zeichnet beim ImageBitmap keinen Ausschnitt, der über seine Kanten reicht. Das Raster darf überstehen.
// Die Bildkante wird deshalb vor drawImage abgeschnitten. Der Zielausschnitt behält seine Lage und Skalierung.
export function clipSample({ sx, sy, sw, sh }, width, height, tw, th) {
  const x = Math.max(0, sx), y = Math.max(0, sy);
  const w = Math.max(0, Math.min(width, sx + sw) - x), h = Math.max(0, Math.min(height, sy + sh) - y);
  const scaleX = tw / sw, scaleY = th / sh;
  return [x, y, w, h, (x - sx) * scaleX, (y - sy) * scaleY, w * scaleX, h * scaleY];
}

// Bilddekodierung, Abtastung und Zeichnen laufen vor der Interaktion in getrennten Leerlaufaufgaben.
function* layerSteps(img, W, H, step, pos = { x: 0.5, y: 0.5 }) {
  // Raster immer mindestens so groß wie der Rahmen (aufgerundet, mittig, Überstand wird abgeschnitten). Abgerundet blieb
  // ein dunkler Rand von bis zu einer Zelle, und beim Zurückwechseln aufs Foto „schnappte“ das Bild (Marc, 31.10.2026, Team)
  const cols = Math.max(1, Math.ceil(W / step)), rows = Math.max(1, Math.ceil(H / step));
  // Die Quelle ist ein Bitmap mit echten Bildpixeln, unabhängig von der für srcset gewählten Dichte.
  const crop = coverCrop(img.width, img.height, W, H, cols, rows, step, pos);
  // 4× feiner abtasten und je Zelle das hellste Pixel nehmen: Drohnen und Stadtlichter bleiben Lichter
  const F = 4, t = document.createElement('canvas'); t.width = cols * F; t.height = rows * F;
  const tg = t.getContext('2d', { willReadFrequently: true });
  tg.drawImage(img, ...clipSample(crop, img.width, img.height, t.width, t.height));
  const px = tg.getImageData(0, 0, cols * F, rows * F).data, TW = cols * F;
  yield;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const bands = Array.from({ length: BANDS }, mk), ctx = bands.map(c => c.getContext('2d'));
  const halo = mk(), hg = halo.getContext('2d'); hg.globalCompositeOperation = 'lighter';
  const ox = (W - cols * step) / 2 + step / 2, oy = (H - rows * step) / 2 + step / 2;
  const L = new Float32Array(cols * rows), K = new Int32Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let best = -1, k = 0, sum = 0;
    for (let v = 0; v < F; v++) for (let u = 0; u < F; u++) {
      const q = ((y * F + v) * TW + x * F + u) * 4, l = 0.299 * px[q] + 0.587 * px[q + 1] + 0.114 * px[q + 2];
      sum += l; if (l > best) { best = l; k = q; }
    }
    L[y * cols + x] = (0.65 * best + 0.35 * sum / (F * F)) / 255; K[y * cols + x] = k;
    if (x === cols - 1 && y % 8 === 7) yield;
  }
  yield;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (x === 0 && y % 4 === 3) yield;
    const lum = L[y * cols + x], k = K[y * cols + x], r = px[k], g = px[k + 1], b = px[k + 2];
    // Band: schräge Welle von links unten nach rechts oben, mit Rauschen, damit die Kante organisch wirkt
    const sweep = 0.62 * (x / cols) + 0.38 * (1 - y / rows) + (hash(x, y) - 0.5) * 0.28;
    const c = ctx[Math.min(BANDS - 1, Math.max(0, Math.floor(sweep * BANDS)))];
    // jede Zelle bringt ihr Stück Nachthimmel mit: die Welle läuft direkt über das Foto, ohne vorheriges Abdunkeln
    c.globalCompositeOperation = 'source-over'; c.fillStyle = '#0a0908';
    c.fillRect(ox + x * step - step / 2, oy + y * step - step / 2, step + 0.5, step + 0.5);
    if (lum < 0.06) continue; // dunkle Stellen bleiben Nachthimmel
    const rad = step * (0.16 + 0.34 * Math.sqrt(lum)), lift = v => Math.min(255, Math.round(v * 0.9 + 40 * lum + 10));
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = `rgba(${lift(r)},${lift(g)},${lift(b)},${0.25 + 0.75 * lum})`;
    c.beginPath(); c.arc(ox + x * step, oy + y * step, rad, 0, 6.2832); c.fill();
    // weicher Hof nur um echte Lichtspitzen (heller als die Umgebung), sonst überstrahlt ein heller Hintergrund alles
    if (lum <= 0.5) continue;
    let m = 0, c2 = 0;
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const yy = y + v, xx = x + u; if (yy >= 0 && yy < rows && xx >= 0 && xx < cols) { m += L[yy * cols + xx]; c2++; } }
    if (lum - m / c2 > 0.15) {
      const cx = ox + x * step, cy = oy + y * step, R = step * 2.2, gr = hg.createRadialGradient(cx, cy, 0, cx, cy, R);
      gr.addColorStop(0, `rgba(${lift(r)},${lift(g)},${lift(b)},${0.22 * lum})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      hg.fillStyle = gr; hg.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
  }
  return { bands, halo };
}

// WebKit ohne requestIdleCallback: Alle Karten teilen sich den Leerlauf zwischen zwei Frames.
const pendingLayers = [];
function nextLayerTask() {
  requestAnimationFrame(() => setTimeout(() => {
    try { pendingLayers[0](); }
    finally {
      pendingLayers.shift();
      if (pendingLayers.length) nextLayerTask();
    }
  }, 0));
}
const requestIdle = typeof requestIdleCallback === 'function' ? requestIdleCallback : (work) => {
  pendingLayers.push(work);
  if (pendingLayers.length === 1) nextLayerTask();
};
// Ein Bitmap hat echte Bildpixel; naturalWidth kann bei srcset bereits durch die Pixeldichte geteilt sein.
// Aus den Bilddaten (Blob) dekodiert der Browser im Hintergrund. Aus einem <img> dekodierte Chromium synchron im
// Hauptthread: 25–67 ms je Foto bei 6× Drossel, als Frames ohne Skript mitten im Überfahren der Referenzkarten
// (Trace 09.12.2026). Die Datei kommt aus dem HTTP-Cache, das <img> hat sie schon geladen (prepare wartet auf complete).
// Scheitert das Laden (fremder Host ohne CORS, Richtlinie, kein Netz), dekodiert die Kopie des Fotos wie bisher.
async function imageBitmap(url) {
  try {
    const response = await fetch(url, { cache: 'force-cache' });
    if (response.ok) return await createImageBitmap(await response.blob());
  } catch { /* Rückweg unten */ }
  const copy = new Image();
  copy.decoding = 'async';
  copy.src = url;
  await copy.decode();
  return createImageBitmap(copy);
}

const IN = 0.7, OUT = 0.45; // Sekunden für Welle hin und zurück (Marc, 31.10.2026: „gerne ein ganzes Stück schneller“)

export function dotImage(wrap, { step = 8 } = {}) {
  const img = wrap.querySelector('img');
  if (!img) return;
  // Maus: Lichtpunkte beim Hovern. Touch: Lichtpunkte als Reveal beim Scrollen (Marc, 31.10.2026: der Effekt soll auf
  // dem Handy nicht verloren gehen und ersetzt dort den Vorhang)
  const touch = !matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (touch && (still() || !document.documentElement.classList.contains('reveal'))) return;
  if (wrap.dataset.dotReady) return; // schon eingerichtet (Seite und Probe rufen beide auf)
  wrap.dataset.dotReady = '1';
  const cv = document.createElement('canvas'); cv.className = 'dot-cv'; cv.setAttribute('aria-hidden', 'true');
  img.after(cv); // direkt über dem Foto, unter Abdunklung, Text und Zählern
  const g = cv.getContext('2d');
  // weiche Lichtpunkte brauchen keine Retina-Auflösung: 1× halbiert die Pixelarbeit je Frame
  let base, layers = null, p = 0, target = 0, raf = 0, last = 0, W = 0, H = 0, T = 0, amp = 0, slow = 0, calm = false;
  let near = false, preparing = false, version = 0, preparedKey = '';
  let onPrepared = null;

  function draw() {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    // Das Foto bleibt bis zum Ende der Welle stehen. Die Grunddeckkraft stammt aus der Vorbereitung.
    const k = 1 - ease(clamp01((p - 0.9) / 0.1));
    const opacity = k >= 1 ? '' : String(base * k);
    if (img.style.opacity !== opacity) img.style.opacity = opacity;
    if (p <= 0.001) return;
    // die Lichter zeichnen das Bild Band für Band neu, direkt über dem Foto; danach ruhiges Glühen (amp gleitet von 0 hoch)
    for (let i = 0; i < BANDS; i++) {
      const k = ease(clamp01((p - (i / BANDS) * 0.7) / 0.3));
      if (k <= 0) continue;
      const glow = 1 - amp * (0.5 + 0.5 * Math.sin(T * (0.9 + i * 0.37) + i * 1.7));
      g.globalAlpha = k * glow; g.drawImage(layers.bands[i], 0, 0);
    }
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = ease(clamp01((p - 0.6) / 0.4)) * (0.6 + amp * 2 * (0.5 + 0.5 * Math.sin(T * 0.7)));
    g.drawImage(layers.halo, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  const tick = now => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now; T = now / 1000;
    p = clamp01(p + Math.sign(target - p) * dt / (target ? IN : OUT));
    // Glüh-Stärke gleitet: erst wenn das Bild fertig gezeichnet ist, weich hoch; beim Verlassen weich runter
    const want = target === 1 && p === 1 && !calm ? 0.2 : 0;
    amp += (want - amp) * Math.min(1, dt * 1.2);
    if (layers) draw();
    // Sicherung für Geräte ohne Grafikbeschleunigung: dauerhaft langsame Frames → Bild bleibt ruhig stehen
    slow = slow * 0.9 + (dt > 0.034 ? 0.1 : 0); if (slow > 0.35) calm = true;
    const busy = p !== target || amp > 0.002 || (target === 1 && !calm && !still());
    if (busy) raf = requestAnimationFrame(tick); else { raf = 0; last = 0; }
  };
  function animate() {
    if (layers && (p !== target || amp > 0) && !raf && !still()) raf = requestAnimationFrame(tick);
  }

  function go(t) {
    target = t;
    animate();
  }

  // Genau eine Vorbereitung je Karte. Alte Ergebnisse verwerfen, wenn während der Arbeit Bildquelle oder Größe wechselt.
  function prepare() {
    if (preparing || !near || !img.complete || !img.naturalWidth || !W || !H) return;
    preparing = true;
    const generation = version, url = img.currentSrc || img.src, w = W, h = H;
    const current = () => generation === version && url === (img.currentSrc || img.src);
    let bitmap, it, opacity, key;
    const idle = fn => requestIdle(deadline => {
      if (target || onPrepared) fn(deadline);
      else afterLayoutMotion(() => fn(deadline));
    });
    function finish(prepared) {
      bitmap?.close();
      preparing = false;
      if (!current()) { prepare(); return; }
      if (!prepared) return;
      base = opacity;
      preparedKey = key;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      layers = prepared;
      if (p > 0) draw();
      onPrepared?.();
      animate();
    }
    function run(deadline) {
      if (!current()) { finish(); return; }
      const t = performance.now();
      let r;
      do { r = it.next(); } while (!r.done && performance.now() - t < 4 && (!deadline || deadline.timeRemaining() > 1));
      if (r.done) finish(r.value);
      else idle(run);
    }
    idle(() => {
      if (!current()) { finish(); return; }
      const pos = objectPos(img);
      key = `${url}|${w}|${h}|${pos.x}|${pos.y}`;
      if (key === preparedKey) { finish(); return; }
      opacity = img.style.opacity && base !== undefined ? base : parseFloat(getComputedStyle(img).opacity) || 1;
      void imageBitmap(url).then(decoded => {
        bitmap = decoded;
        it = layerSteps(bitmap, w, h, step, pos);
        idle(run);
      }, () => finish());
    });
  }

  const invalidate = () => { version++; prepare(); };
  img.addEventListener('load', invalidate);
  new ResizeObserver(() => {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (W === w && H === h) return;
    W = w; H = h;
    invalidate();
  }).observe(wrap);
  new IntersectionObserver(([entry]) => {
    near = entry.isIntersecting;
    if (!near) return;
    afterLayoutMotion(() => {
      if (!near) return;
      if (img.loading === 'lazy') img.loading = 'eager';
      prepare();
    });
  }, { rootMargin: '600px' }).observe(wrap);
  // Ein Breakpoint kann object-position ändern, auch wenn der Bildrahmen gleich groß bleibt.
  addEventListener('resize', () => { if (near) invalidate(); }, { passive: true });

  // Auf Touch-Geräten löst Scrollen die Welle aus. Wenn das Bild nach 250 ms fehlt, erscheint das Foto.
  if (touch) {
    // Die erste Meldung des Beobachters sagt, ob das Bild schon zu sehen ist (dann kein Effekt). Eine eigene Abfrage direkt
    // nach dem Einfügen der Leinwand erzwang je Karte ein Layout der ganzen Seite.
    let placed = false;
    const show = () => { onPrepared = null; wrap.classList.remove('dot-pending'); };
    new IntersectionObserver(([entry], observer) => {
      if (!placed) {
        placed = true;
        if (entry.boundingClientRect.top < innerHeight) { observer.disconnect(); return; }
        wrap.classList.add('dot-pending');
      }
      if (!entry.isIntersecting) return;
      observer.disconnect();
      afterLayoutMotion(() => {
        if (still()) { show(); return; }
        const fallback = setTimeout(show, 250);
        const begin = () => {
          if (still()) { show(); return; }
          clearTimeout(fallback);
          onPrepared = null;
          go(1);
          const wait = () => { if (p < 1 && !still()) return requestAnimationFrame(wait); show(); setTimeout(() => go(0), 450); };
          requestAnimationFrame(wait);
        };
        if (layers) begin();
        else onPrepared = begin;
      });
    }, { rootMargin: REVEAL_MARGIN }).observe(wrap);
    return;
  }

  // Auslöser ist die ganze Karte (data-dot-host). Eingaben ändern nur das Ziel der bereits vorbereiteten Welle.
  const host = wrap.closest('[data-dot-host]') || wrap;
  host.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') go(1); });
  host.addEventListener('pointerleave', () => go(0));
  host.addEventListener('focusin', () => { if (host.matches(':focus-visible, :has(:focus-visible)')) go(1); });
  host.addEventListener('focusout', e => { if (!host.contains(e.relatedTarget)) go(0); });
}
