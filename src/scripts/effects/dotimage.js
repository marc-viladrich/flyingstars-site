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

// 18.11.2026 (Long Task an der Grenze warum-drohnen → projekte, Chromium 4×: eine Karte kostete am Stück 60–75 ms): der
// Aufbau als Folge kleiner Schritte. buildLayers() läuft sie wie bisher in einem Zug durch (erster Hover vor dem Leerlauf),
// prepare() verteilt sie auf kurze Leerlauf-Tasks. Das Ergebnis ist in beiden Fällen dasselbe.
function buildLayers(img, W, H, step, pos) {
  const it = layerSteps(img, W, H, step, pos);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}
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
    let m = 0, c2 = 0;
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const yy = y + v, xx = x + u; if (yy >= 0 && yy < rows && xx >= 0 && xx < cols) { m += L[yy * cols + xx]; c2++; } }
    if (lum > 0.5 && lum - m / c2 > 0.15) {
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
const idle = (work) => requestIdle((deadline) => {
  afterLayoutMotion(() => work(deadline));
});

// Bei Bildern mit srcset meldet naturalWidth die Größe geteilt durch die gewählte Pixeldichte (z. B. 331 statt 640 px),
// drawImage schneidet aber in echten Bildpixeln aus. Mit diesen Maßen abgetastet landete ein vergrößerter Ausschnitt
// oben links auf der Karte, je nach Fensterbreite stärker (Marc, 31.10.2026). Deshalb tasten wir eine Kopie der
// gerade geladenen Datei ab, deren Maße echte Pixel sind.
function source(img) {
  const url = img.currentSrc || img.src;
  if (img.__dotSrc?.url === url) return img.__dotSrc;
  img.__dotSrc?.bitmap?.close();
  const copy = new Image(); copy.decoding = 'async'; copy.src = url;
  // Ein Image kann nach decode() beim ersten Canvas-Zugriff erneut dekodieren. Das Bitmap hält die Pixel bereit.
  const entry = img.__dotSrc = { url, bitmap: null, decoded: null };
  entry.decoded = copy.decode().then(() => createImageBitmap(copy)).then((bitmap) => {
    if (img.__dotSrc === entry) entry.bitmap = bitmap;
    else bitmap.close();
  }, () => {});
  return entry;
}

function release(img, src) {
  if (img.__dotSrc === src) delete img.__dotSrc;
  src.bitmap?.close();
  src.bitmap = null;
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
  let built = '';
  const size = () => {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (W === w && H === h) return;
    W = w; H = h; cv.width = W; cv.height = H; layers = null;
    if (p > 0) {
      if (ready()) draw();
      else { img.style.opacity = ''; go(target); }
    }
  };
  const ready = () => {
    if (!img.complete || !img.naturalWidth || !W) return null;
    const pos = objectPos(img), key = `${img.currentSrc || img.src}|${pos.x}|${pos.y}`;
    if (layers && built === key) return layers;
    const src = source(img);
    if (!src.bitmap) return null;
    layers = buildLayers(src.bitmap, W, H, step, pos); built = key;
    release(img, src);
    return layers;
  };

  function draw() {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    // Foto bleibt stehen, bis die Welle es ganz überdeckt hat (sonst blitzen Ränder zwischen den Zellen)
    // Grunddeckkraft aus dem CSS übernehmen (z. B. abgedunkelte Teaser); ohne Effekt bleibt das CSS allein zuständig
    if (base === undefined) base = parseFloat(getComputedStyle(img).opacity) || 1;
    const k = 1 - ease(clamp01((p - 0.9) / 0.1));
    img.style.opacity = k >= 1 ? '' : String(base * k);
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
  const go = t => {
    target = t;
    if (reduceMotion() || motionPaused()) return;
    if (!ready()) {
      if (target && W && img.complete && img.naturalWidth) {
        const src = source(img);
        void src.decoded.then(() => { if (src.bitmap && target && img.__dotSrc === src) go(target); });
      }
      return;
    }
    if (!raf) raf = requestAnimationFrame(tick);
  };
  // Reveal auf Touch-Geräten: Bilder, die beim Laden schon im Bild sind, bleiben einfach Foto. Alle anderen sind bis
  // zum Erscheinen verborgen (.dot-pending); beim Hereinscrollen zeichnet eine Lichtpunkt-Welle das Bild, das kurz
  // glüht und dann zum Foto wird. Sicherung: Kommt das Bild nicht rechtzeitig, erscheint nach 250 ms einfach das Foto.
  // Ebenen im Leerlauf vorbereiten, sobald das Bild in der Nähe ist: der erste Hover bzw. Reveal startet ohne Wartezeit
  /** Ebenen in kurzen Leerlaufaufgaben vorbereiten; bei neuer Größe oder Bildquelle verfällt das Ergebnis. */
  function prepareLayers(deadline) {
    if (layers || !img.complete || !img.naturalWidth || !W) return;
    const src = source(img);
    if (!src.bitmap) { void src.decoded.then(() => { if (src.bitmap) idle(prepareLayers); }); return; }
    const pos = objectPos(img), key = `${src.url}|${pos.x}|${pos.y}`, w = W, h = H, it = layerSteps(src.bitmap, w, h, step, pos);
    const run = (deadline) => {
      if (layers || !src.bitmap) return;
      if (src.url !== (img.currentSrc || img.src)) { release(img, src); return; }
      if (w !== W || h !== H) { idle(prepareLayers); return; }
      const t = performance.now();
      let r;
      do { r = it.next(); } while (!r.done && performance.now() - t < 4 && (!deadline || deadline.timeRemaining() > 1));
      if (!r.done) { idle(run); return; }
      layers = r.value; built = key; release(img, src);
    };
    run(deadline);
  }
  function prepare() {
    new IntersectionObserver((es, o) => {
      if (!es[0].isIntersecting) return; o.disconnect();
      afterLayoutMotion(() => {
        if (img.loading === 'lazy') img.loading = 'eager';
        const prep = () => idle(prepareLayers);
        if (img.complete) prep(); else img.addEventListener('load', prep, { once: true });
      });
    }, { rootMargin: '600px' }).observe(wrap);
  }
  function reveal() {
    if (wrap.getBoundingClientRect().top < innerHeight) return;
    wrap.classList.add('dot-pending');
    let started = false, shown = false;
    const show = () => { shown = true; wrap.classList.remove('dot-pending'); };
    const run = () => {
      if (started) return; started = true;
      // Sind die Lichtpunkte beim Hereinscrollen nicht fertig, erscheint nach 250 ms das Foto (vorher 2,5 s leerer
      // Rahmen, Marc 03.11.2026: „viel zu spät“); eine verspätete Welle über dem schon sichtbaren Foto gibt es nicht.
      const fallback = setTimeout(show, 250);
      const begin = () => {
        if (shown) return;
        if (!ready()) return setTimeout(begin, 60);
        clearTimeout(fallback);
        go(1);
        const wait = () => { if (p < 1) return requestAnimationFrame(wait); show(); setTimeout(() => go(0), 450); };
        requestAnimationFrame(wait);
      };
      begin();
    };
    new IntersectionObserver((es, o) => { if (!es[0].isIntersecting) return; o.disconnect(); afterLayoutMotion(run); }, { rootMargin: REVEAL_MARGIN }).observe(wrap);
  }
  if (touch) { new ResizeObserver(size).observe(wrap); prepare(); reveal(); return; }
  // Auslöser ist die ganze Karte, nicht nur das Foto (Marc, 31.10.2026): Karten tragen data-dot-host
  const host = wrap.closest('[data-dot-host]') || wrap;
  host.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') go(1); });
  host.addEventListener('pointerleave', () => go(0));
  host.addEventListener('focusin', () => { if (host.matches(':focus-visible, :has(:focus-visible)')) go(1); });
  host.addEventListener('focusout', e => { if (!host.contains(e.relatedTarget)) go(0); });
  // nicht sofort messen: ein erzwungenes Layout beim Start ließ CSS-Reveals (Team, Vorhang) erst ein- und dann wieder
  // ausblenden; der ResizeObserver meldet die Größe ohnehin nach dem ersten Layout
  new ResizeObserver(size).observe(wrap);
  prepare();
}
