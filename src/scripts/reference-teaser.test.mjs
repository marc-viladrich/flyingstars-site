// Deterministische Wächtertests für die kuratierten Referenzen-Hover-Teaser (FST1).
// Aufruf: taskpolicy -b /opt/homebrew/bin/node --test src/scripts/reference-teaser.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { parse as parseYaml } from 'yaml';
import { cuts } from '../content/show-reels.mjs';
import { TEASER_SHOTS, TEASER_SLUGS, referenceTeaserOf, teaserLabels } from '../content/reference-teasers.mjs';
import { decodeTeaserFsb, encodeTeaserFsb, sampleTeaserFrame } from './reference-teaser-format.mjs';
import { referencePoster } from '../lib/reference-poster.mjs';
import { lightSize } from './show-light-size.mjs';
import { PAYLOAD_BUDGETS } from '../../tools/referenzen-teaser/generate.mjs';

const ROOT = new URL('../../', import.meta.url);
const PROJEKTE = new URL('public/media/projekte/', ROOT);

test('FST1-Codec übersteht Roundtrip (direkt und affin), Sampler und Beschädigungsschutz', () => {
  const bytes = encodeTeaserFsb({
    q: 384,
    palette: [[255, 160, 40], [50, 237, 242]],
    shots: [
      {
        durationMs: 1200,
        spacingQ: 420,
        F: 5,
        K: 2,
        hasAffine: false,
        pKnots: [[0, 4], [0]],
        rx: [new Int16Array([-100, -50, 0, 50, 100]), new Int16Array([40, 40, 40, 40, 40])],
        ry: [new Int16Array([20, 30, 40, 50, 60]), new Int16Array([-30, -30, -30, -30, -30])],
        cKnots: [[0, 4], [0]],
        cids: [new Uint8Array([0, 0, 0, 0, 0]), new Uint8Array([1, 1, 1, 1, 1])],
        lumas: [new Uint8Array([5, 8, 10, 13, 15]), new Uint8Array([15, 15, 15, 15, 15])],
      },
      {
        durationMs: 1000,
        spacingQ: 360,
        F: 3,
        K: 1,
        hasAffine: true,
        baseX: new Int16Array([100]),
        baseY: new Int16Array([-40]),
        aff: new Int32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 10, -5, 0, 0, 0, 0, 20, -10]),
        pKnots: [[0]],
        rx: [new Int16Array([0, 0, 0])],
        ry: [new Int16Array([0, 0, 0])],
        cKnots: [[0]],
        cids: [new Uint8Array([1, 1, 1])],
        lumas: [new Uint8Array([15, 15, 15])],
      },
    ],
  });

  const dec = decodeTeaserFsb(bytes);
  assert.equal(dec.shots.length, 2);
  assert.equal(dec.maxTracks, 2);
  assert.ok(Math.abs(dec.duration - 2.2) < 1e-6);
  // Affin-Shot: Position verschiebt sich im letzten Bild um +20 / -10 Einheiten
  assert.ok(Math.abs(dec.shots[1].pos[4] - 120 / 384) < 1e-4);
  assert.ok(Math.abs(dec.shots[1].pos[5] - -50 / 384) < 1e-4);

  const out = new Float32Array(dec.maxTracks * 6);
  const mid0 = sampleTeaserFrame(dec, 0.6, out, true);
  assert.equal(mid0.shotIndex, 0);
  assert.equal(mid0.count, 2);
  assert.ok(Math.abs(out[0]) < 0.02);
  assert.ok(out[5] > 0.5 && out[11] > 0.9);

  const mid1 = sampleTeaserFrame(dec, 1.7, out, true);
  assert.equal(mid1.shotIndex, 1);
  assert.ok(Math.abs(out[0] - 110 / 384) < 0.01);

  assert.throws(() => decodeTeaserFsb(bytes.subarray(0, -1)), /FST1/);
  assert.throws(() => decodeTeaserFsb(new Uint8Array([...bytes, 0])), /FST1/);
  const badMagic = new Uint8Array(bytes);
  badMagic[0] = 0;
  assert.throws(() => decodeTeaserFsb(badMagic), /FST1/);
});

test('alle 12 Hero-Highlight-Shows besitzen gültige, budgettreue teaser.fsb + .fsb.br Dateien', () => {
  assert.deepEqual(new Set(TEASER_SLUGS), new Set(Object.keys(cuts)));
  assert.equal(TEASER_SLUGS.length, 12);

  let totalBr = 0;
  for (const slug of TEASER_SLUGS) {
    const fsbUrl = new URL(`${slug}/showfolge/teaser.fsb`, PROJEKTE);
    const brUrl = new URL(`${slug}/showfolge/teaser.fsb.br`, PROJEKTE);
    assert.ok(existsSync(fsbUrl), `${slug}: teaser.fsb fehlt`);
    assert.ok(existsSync(brUrl), `${slug}: teaser.fsb.br fehlt`);

    const raw = readFileSync(fsbUrl);
    const br = readFileSync(brUrl);
    assert.ok(brotliDecompressSync(br).equals(raw), `${slug}: .fsb.br stimmt nicht mit .fsb überein`);
    assert.ok(br.length <= PAYLOAD_BUDGETS.maxShowBrBytes, `${slug}: ${br.length} B über Einzelbudget`);
    totalBr += br.length;

    const dec = decodeTeaserFsb(raw);
    assert.equal(dec.shots.length, TEASER_SHOTS[slug].length, `${slug}: Einstellungszahl`);
    const out = new Float32Array(dec.maxTracks * 6);
    for (const shot of dec.shots) {
      let peakLit = 0;
      for (const frac of [0.25, 0.5, 0.75]) {
        const res = sampleTeaserFrame(dec, shot.start + shot.seconds * frac, out, true);
        let lit = 0;
        for (let k = 0, o = 0; k < res.count; k++, o += 6) {
          assert.ok(Number.isFinite(out[o]) && Number.isFinite(out[o + 1]));
          if (out[o + 5] > 0.05) lit++;
        }
        if (lit > peakLit) peakLit = lit;
      }
      assert.ok(peakLit > 0, `${slug}: leere Einstellung`);
    }
  }
  assert.ok(totalBr <= PAYLOAD_BUDGETS.maxTotalBrBytes, `Gesamtbudget überschritten: ${totalBr}`);
  assert.ok(totalBr / TEASER_SLUGS.length <= PAYLOAD_BUDGETS.maxAvgBrBytes, 'Durchschnittsbudget überschritten');
});

test('Referenz-Zuordnung deckt alle 12 Projekte mit Showfolge ab und liefert DE/EN/NL-Labels', () => {
  const projDir = new URL('src/content/projects/', ROOT);
  const found = [];
  for (const name of readdirSync(projDir).filter((f) => f.endsWith('.md')).sort()) {
    const fm = parseYaml(readFileSync(new URL(name, projDir), 'utf8').split('---')[1]);
    const info = referenceTeaserOf(fm.showcase?.sequence?.src);
    if (fm.showcase?.sequence?.src) {
      assert.ok(info, `${name}: Showfolge ohne Teaser-Zuordnung`);
      assert.ok(existsSync(new URL(`public${info.src}`, ROOT)), `${name}: ${info.src} fehlt`);
      found.push(info.slug);
    } else {
      assert.equal(info, null, `${name}: Projekt ohne Showfolge darf keinen Teaser haben`);
    }
  }
  assert.deepEqual(new Set(found), new Set(TEASER_SLUGS));
  assert.equal(referenceTeaserOf(null), null);
  assert.equal(referenceTeaserOf('/media/projekte/unbekannt/showfolge.json'), null);

  for (const locale of ['de', 'en', 'nl']) {
    const lbl = teaserLabels(locale, 'Bokkenrijders');
    assert.ok(lbl.idle.length > 0 && lbl.playing.length > 0);
    assert.ok(lbl.playAria.includes('Bokkenrijders'));
    assert.ok(lbl.pauseAria.includes('Bokkenrijders'));
  }
});

test('Controller: kein Autoplay/Netzwerk beim Start, genau eine Animation, Tastatur, Touch und Bewegungspolitik', async () => {
  const { initReferenceTeasers, REF_MEDIA_EVENT } = await import('./reference-teaser.ts');

  class MockClassList {
    set = new Set();
    add(...c) { c.forEach((x) => this.set.add(x)); }
    remove(...c) { c.forEach((x) => this.set.delete(x)); }
    toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); }
    contains(c) { return this.set.has(c); }
  }
  class MockElement extends EventTarget {
    classList = new MockClassList();
    dataset = {};
    attrs = new Map();
    children = [];
    parent = null;
    hidden = false;
    focusVisible = false;
    textContent = '';
    title = '';
    style = { setProperty() {}, removeProperty() {} };
    constructor(tag) { super(); this.tagName = tag; }
    append(child) { child.parent = this; this.children.push(child); return child; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    matches(sel) {
      if (sel === ':focus-visible') return this.focusVisible;
      return false;
    }
    contains(node) {
      if (!node) return false;
      if (node === this) return true;
      return this.children.some((c) => c.contains(node));
    }
    closest(sel) {
      if (sel === '.ref-item') {
        let u = this;
        while (u) { if (u.classList.contains('ref-item')) return u; u = u.parent; }
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (
            (sel === '[data-loop-manual]' && c.dataset.loopManual !== undefined) ||
            (sel === '[data-reel-teaser]' && c.dataset.reelTeaser) ||
            (sel === '[data-teaser-seg]' && c.dataset.teaserSeg !== undefined)
          ) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      const walk = (n) => {
        for (const c of n.children) {
          if (
            (sel === 'video.loop' && c.tagName === 'VIDEO') ||
            (sel === '[data-teaser-canvas]' && c.tagName === 'CANVAS') ||
            (sel === '[data-teaser-toggle]' && c.tagName === 'BUTTON') ||
            (sel === '[data-teaser-label]' && c.dataset.teaserLabel !== undefined)
          ) return c;
          const hit = walk(c);
          if (hit) return hit;
        }
        return null;
      };
      return walk(this);
    }
  }

  const saved = Object.fromEntries(
    ['document', 'navigator', 'matchMedia', 'MutationObserver', 'IntersectionObserver', 'window', 'requestAnimationFrame', 'cancelAnimationFrame'].map((k) => [
      k,
      Object.getOwnPropertyDescriptor(globalThis, k),
    ]),
  );

  const doc = new EventTarget();
  doc.hidden = false;
  doc.documentElement = { classList: new MockClassList(), dataset: {} };
  const touch = Object.assign(new EventTarget(),{matches:false});
  const mqReduced = new EventTarget();
  mqReduced.matches = false;
  const conn = new EventTarget();
  conn.saveData = false;
  const mutCallbacks = [];
  const ioCallbacks = [];

  Object.defineProperties(globalThis, {
    document: { configurable: true, value: doc },
    window: { configurable: true, value: Object.assign(new EventTarget(), {innerHeight:800, innerWidth:400}) },
    requestAnimationFrame: { configurable:true,value:cb=>setTimeout(cb,0) },
    cancelAnimationFrame: { configurable:true,value:clearTimeout },
    navigator: { configurable: true, value: { connection: conn } },
    matchMedia: { configurable: true, value: query => query.includes("hover") ? touch : mqReduced },
    MutationObserver: {
      configurable: true,
      value: class {
        constructor(cb) { mutCallbacks.push(cb); }
        observe() {}
        disconnect() {}
      },
    },
    IntersectionObserver: {
      configurable: true,
      value: class {
        constructor(cb) { this.cb = cb; ioCallbacks.push(cb); }
        observe() {}
        disconnect() {}
      },
    },
  });

  try {
    const root = new MockElement('SECTION');
    const mkCard = (slug) => {
      const item = root.append(new MockElement('DIV'));
      item.classList.add('ref-item');
      const card = item.append(new MockElement('A'));
      card.dataset.reelTeaser = `/media/projekte/${slug}/showfolge/teaser.fsb`;
      card.append(new MockElement('CANVAS'));
      const btn = item.append(new MockElement('BUTTON'));
      btn.setAttribute('aria-pressed', 'false');
      btn.dataset.idleLabel = 'Vorschau';
      btn.dataset.playingLabel = 'Pause';
      btn.dataset.playAria = `Play ${slug}`;
      btn.dataset.pauseAria = `Pause ${slug}`;
      const lbl = btn.append(new MockElement('SPAN'));
      lbl.dataset.teaserLabel = '';
      lbl.textContent = 'Vorschau';
      return { item, card, btn, lbl };
    };
    const a = mkCard('bokkenrijders');
    const b = mkCard('nfl');
    const movie = mkCard('puma');
    delete movie.card.dataset.reelTeaser;
    movie.card.dataset.loopManual = '';
    // Die Videokarte spielt hier die Rolle von Bokkenrijders: die einzige Karte mit data-ref-autoplay.
    movie.card.dataset.refAutoplay = '';
    const video = movie.card.append(new MockElement('VIDEO'));
    video.dataset.src = '/video.mp4';
    video.plays = 0;
    video.play = async () => {video.plays++;video.paused=false;};
    video.pause = () => {video.paused=true;};
    video.removeAttribute = () => {};
    video.load = () => {};

    let playerLoads = 0;
    const fetched = [];
    const activeStops = new Map();
    const dispose = initReferenceTeasers(root, {
      hoverDelayMs: 0,
      loadPlayer: async () => {
        playerLoads++;
        return {
          loadTeaser: async (src) => { fetched.push(src); return { src }; },
          startTeaserPlayback: ({ canvas, onFirstFrame }) => {
            activeStops.set(canvas, false);
            onFirstFrame();
            return () => { activeStops.set(canvas, true); };
          },
        };
      },
    });

    const flush = () => new Promise((r) => setTimeout(r, 0));

    // 1. Null Netzwerk und null Autoplay direkt nach Initialisierung
    await flush();
    assert.equal(playerLoads, 0);
    assert.deepEqual(fetched, []);

    // 2. Touch-pointerenter startet nichts automatisch
    const touchEnter = new Event('pointerenter');
    touchEnter.pointerType = 'touch';
    a.item.dispatchEvent(touchEnter);
    await flush();
    assert.equal(fetched.length, 0);

    // 3. Maus-Hover auf Karte A startet genau A
    const mouseEnter = () => Object.assign(new Event('pointerenter'), { pointerType: 'mouse' });
    const mouseLeave = () => Object.assign(new Event('pointerleave'), { pointerType: 'mouse' });
    a.item.dispatchEvent(mouseEnter());
    await flush();
    assert.deepEqual(fetched, ['/media/projekte/bokkenrijders/showfolge/teaser.fsb']);
    assert.equal(a.card.classList.contains('is-teaser-playing'), true);
    assert.equal(a.btn.getAttribute('aria-pressed'), 'true');
    assert.equal(a.lbl.textContent, 'Pause');

    // 4. Hover auf Karte B stoppt Karte A sofort (immer nur eine Animation gleichzeitig)
    b.item.dispatchEvent(mouseEnter());
    await flush();
    assert.equal(a.card.classList.contains('is-teaser-playing'), false);
    assert.equal(a.btn.getAttribute('aria-pressed'), 'false');
    assert.equal(b.card.classList.contains('is-teaser-playing'), true);
    assert.equal(b.btn.getAttribute('aria-pressed'), 'true');

    // 5. Maus verlässt B -> stoppt B
    b.item.dispatchEvent(mouseLeave());
    assert.equal(b.card.classList.contains('is-teaser-playing'), false);

    // 6. Tastaturfokus (:focus-visible) startet A; Fokuswechsel innerhalb .ref-item behält A; Escape stoppt
    a.card.focusVisible = true;
    const focusIn = new Event('focusin');
    Object.defineProperty(focusIn, 'target', { value: a.card });
    a.item.dispatchEvent(focusIn);
    await flush();
    assert.equal(a.card.classList.contains('is-teaser-playing'), true);

    const focusOutInside = new Event('focusout');
    focusOutInside.relatedTarget = a.btn;
    a.item.dispatchEvent(focusOutInside);
    assert.equal(a.card.classList.contains('is-teaser-playing'), true);

    const esc = new Event('keydown');
    esc.key = 'Escape';
    doc.dispatchEvent(esc);
    assert.equal(a.card.classList.contains('is-teaser-playing'), false);

    // 7. prefers-reduced-motion blockiert Hover/Fokus, erlaubt aber den ausdrücklichen Vorschau-Knopf
    mqReduced.matches = true;
    mqReduced.dispatchEvent(new Event('change'));
    a.item.dispatchEvent(mouseEnter());
    await flush();
    assert.equal(a.card.classList.contains('is-teaser-playing'), false);

    a.btn.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(a.card.classList.contains('is-teaser-playing'), true);

    // 8. Globale Pause (html.motion-paused) stoppt auch manuelle Wiedergabe und blockiert Neustart
    doc.documentElement.classList.add('motion-paused');
    doc.dispatchEvent(new Event('flyingstars:motion-change'));
    assert.equal(a.card.classList.contains('is-teaser-playing'), false);
    b.btn.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(b.card.classList.contains('is-teaser-playing'), false);

    // Pause aufheben, manuell starten, dann durch fremdes Medium (Video-Karte) oder Filter stoppen
    doc.documentElement.classList.remove('motion-paused');
    doc.dispatchEvent(new Event('flyingstars:motion-change'));
    b.btn.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(b.card.classList.contains('is-teaser-playing'), true);

    doc.dispatchEvent(new CustomEvent(REF_MEDIA_EVENT, { detail: { owner: new MockElement('A') } }));
    assert.equal(b.card.classList.contains('is-teaser-playing'), false);

    b.btn.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(b.card.classList.contains('is-teaser-playing'), true);
    b.item.hidden = true;
    doc.dispatchEvent(new Event('flyingstars:refs-filtered'));
    assert.equal(b.card.classList.contains('is-teaser-playing'), false);

    // Nur die markierte Karte (Bokkenrijders) startet von selbst, auf Touch wie auf Desktop.
    b.item.hidden = false;
    mqReduced.matches = false;
    mqReduced.dispatchEvent(new Event('change'));
    const scroll = async () => {
      window.dispatchEvent(new Event('scroll'));
      await flush();
      await flush();
    };
    const position = (entry, top) => {
      entry.card.getBoundingClientRect = () => ({ top, bottom: top+200, height:200, left:0, right:300, width:300 });
    };
    touch.matches = true;
    position(movie,300);
    position(a,330);
    position(b,100);
    ioCallbacks[0]([movie,a,b].map(({card}) => ({target:card,isIntersecting:true})));
    await scroll();
    assert.equal(video.plays,1,'Bokkenrijders startet von selbst');
    assert.ok(movie.card.classList.contains('playing'));
    assert.equal(movie.btn.getAttribute('aria-pressed'),'true');
    assert.ok(!a.card.classList.contains('is-teaser-playing'),'andere Karten starten auf Touch nicht beim Scrollen');
    assert.ok(!b.card.classList.contains('is-teaser-playing'));

    // Touch: alle drei sind voll sichtbar, die Bühnenmitte am nächsten zur Viewportmitte (Bokkenrijders) gewinnt
    // Touch: der Knopf startet eine andere Karte, Scrollen übergeht die Absicht nicht
    a.btn.dispatchEvent(new Event('click'));
    await scroll();
    assert.ok(a.card.classList.contains('is-teaser-playing'));
    assert.ok(video.paused,'immer nur eine Animation');
    assert.equal(video.plays,1);
    // Touch: eine Pause per Knopf hält alles an, bis spürbar weitergescrollt wird (Marc 15.12.2026)
    a.btn.dispatchEvent(new Event('click'));
    await scroll();
    assert.ok(!a.card.classList.contains('is-teaser-playing'));
    assert.equal(video.plays,1,'nach der Pause startet nichts von selbst');
    window.scrollY = 150;
    await scroll();
    assert.equal(video.plays,1,'kurzes Scrollen hebt die Pause nicht auf');
    window.scrollY = 400;
    await scroll();
    assert.equal(video.plays,2,'nach einer halben Viewporthöhe greift Autoplay wieder');
    assert.ok(!a.card.classList.contains('is-teaser-playing'),'die angehaltene Karte bleibt aus, solange sie voll sichtbar ist');

    // Desktop: Hover auf eine andere Karte übernimmt, Verlassen gibt zurück
    touch.matches = false;
    b.item.dispatchEvent(mouseEnter());
    await flush();
    assert.ok(b.card.classList.contains('is-teaser-playing'));
    assert.ok(video.paused);
    b.item.dispatchEvent(mouseLeave());
    await scroll();
    assert.equal(video.plays,3,'Autoplay auch auf Desktop');
    assert.ok(movie.card.classList.contains('playing'));

    // Außerhalb des Bildes angehalten, erst ab halber Sichtbarkeit wieder gestartet
    ioCallbacks[0]([{target:movie.card,isIntersecting:false}]);
    assert.ok(video.paused);
    ioCallbacks[0]([{target:movie.card,isIntersecting:true}]);
    position(movie,720);
    await scroll();
    assert.equal(video.plays,3,'unter der Hälfte sichtbar startet nicht');
    position(movie,300);
    await scroll();
    assert.equal(video.plays,4);

    // Save-Data, reduzierte Bewegung und verborgener Tab halten an und verhindern den Start
    conn.saveData = true;
    conn.dispatchEvent(new Event('change'));
    await scroll();
    assert.ok(video.paused);
    assert.equal(video.plays,4,'kein Autoplay bei Save-Data');
    conn.saveData = false;
    conn.dispatchEvent(new Event('change'));
    await scroll();
    assert.equal(video.plays,5);
    mqReduced.matches = true;
    mqReduced.dispatchEvent(new Event('change'));
    await scroll();
    assert.ok(video.paused);
    assert.equal(video.plays,5,'kein Autoplay bei reduzierter Bewegung');
    mqReduced.matches = false;
    mqReduced.dispatchEvent(new Event('change'));
    await scroll();
    assert.equal(video.plays,6);
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    assert.ok(video.paused);
    assert.equal(movie.btn.getAttribute('aria-pressed'),'false');
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    await scroll();
    assert.equal(video.plays,7);

    // Ausdrückliche Pause bleibt, auch nach Verlassen und Wiederkehr ins Bild; nur der Knopf startet neu
    movie.btn.dispatchEvent(new Event('click'));
    assert.equal(movie.btn.getAttribute('aria-pressed'),'false');
    ioCallbacks[0]([{target:movie.card,isIntersecting:false}]);
    ioCallbacks[0]([{target:movie.card,isIntersecting:true}]);
    await scroll();
    assert.equal(video.plays,7,'ausdrückliche Pause bleibt');
    movie.item.dispatchEvent(mouseEnter());
    movie.item.dispatchEvent(mouseLeave());
    await scroll();
    assert.equal(video.plays,7,'Hover hebt die Pause nicht auf');
    movie.btn.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(video.plays,8);
    movie.item.hidden = true;
    doc.dispatchEvent(new Event('flyingstars:refs-filtered'));
    assert.ok(video.paused);

    // Touch (Marc 15.12.2026): die Karte mit der größten sichtbaren Fläche spielt, beim Weiterscrollen wechselt sie
    movie.item.hidden = false;
    touch.matches = true;
    touch.dispatchEvent(new Event('change'));
    // a wurde oben per Knopf/Escape angehalten; auf Touch gilt das nur bis zum Verlassen des Viewports
    ioCallbacks[0]([movie,a,b].map(({card}) => ({target:card,isIntersecting:false})));
    ioCallbacks[0]([movie,a,b].map(({card}) => ({target:card,isIntersecting:true})));
    position(movie,300); position(a,720); position(b,100);
    await scroll();
    assert.equal(video.plays,9,'voll sichtbare Karte nahe der Mitte startet von selbst');
    const playing = () => [movie,a,b].filter(({card}) => card.classList.contains('is-teaser-playing') || card.classList.contains('playing'));
    assert.equal(playing().length,1);
    // a ist erst zu 0,4 sichtbar: startet nicht, obwohl es eine Vorschau hat
    position(movie,-120); position(a,720); position(b,-400);
    ioCallbacks[0]([{target:b.card,isIntersecting:false}]);
    await scroll();
    assert.ok(!a.card.classList.contains('is-teaser-playing'),'unter 0,9 Sichtanteil startet keine neue Karte');
    assert.ok(!video.paused,'die laufende bleibt, solange sie über 0,25 sichtbar ist');
    // Marcs Fall: Bokkenrijders noch zu 0,6 sichtbar, a gerade zu 0,95 -> a übernimmt sofort
    window.scrollY = 600;
    position(movie,-80); position(a,610);
    await scroll();
    assert.ok(a.card.classList.contains('is-teaser-playing'),'neue Karte übernimmt, sobald sie fast ganz sichtbar ist');
    assert.ok(video.paused,'alte Karte stoppt');
    assert.equal(playing().length,1);
    position(movie,-150); position(a,300);
    window.scrollY = 900;
    await scroll();
    assert.ok(a.card.classList.contains('is-teaser-playing'));
    // Kein Zurückspringen, solange a über der Schwelle bleibt, auch wenn Bokkenrijders wieder voll sichtbar wird
    position(movie,300); position(a,605);
    await scroll();
    assert.ok(a.card.classList.contains('is-teaser-playing'),'kein Zurückspringen beim Runterscrollen');
    assert.ok(video.paused);
    // Laufende verlässt den Viewport, keine andere ausreichend sichtbar -> Stopp
    position(movie,-180);
    ioCallbacks[0]([{target:a.card,isIntersecting:false}]);
    await scroll();
    assert.equal(playing().length,0,'nichts spielt ohne ausreichend sichtbare Karte');
    // Manuell angehalten: kein automatischer Neustart, bis die Karte den Viewport verlassen hat
    position(movie,300);
    await scroll();
    assert.equal(video.plays,10);
    movie.btn.dispatchEvent(new Event('click'));
    await scroll();
    assert.ok(video.paused);
    assert.equal(video.plays,10,'manuelle Pause gilt auf Touch bis zum Verlassen');
    ioCallbacks[0]([{target:movie.card,isIntersecting:false}]);
    ioCallbacks[0]([{target:movie.card,isIntersecting:true}]);
    await scroll();
    assert.equal(video.plays,11,'nach Verlassen und Wiederkehr startet sie wieder');
    // Reduzierte Bewegung: kein Touch-Autoplay
    mqReduced.matches = true;
    mqReduced.dispatchEvent(new Event('change'));
    await scroll();
    assert.ok(video.paused);
    assert.equal(playing().length,0);
    mqReduced.matches = false;
    dispose();
  } finally {
    for (const [k, d] of Object.entries(saved)) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[k];
    }
  }
});

test('chooseAutoplay Touch: neu fast ganz sichtbare Karte übernimmt, Scrollrichtung entscheidet, kein Zurückspringen', async () => {
  const { chooseAutoplay, TOUCH_START_RATIO: start, TOUCH_RELEASE_RATIO: release, AUTOPLAY_KEEP_RATIO: keep } = await import('./reference-teaser.ts');
  const c = (key, ratio, top) => ({ key, ratio, area: ratio * 100, centerDistance: 0, top });
  const down = (wasReady = []) => ({ start, keep, release, direction: 1, wasReady: new Set(wasReady) });
  const up = (wasReady = []) => ({ ...down(wasReady), direction: -1 });
  // Marc 15.12.2026: alte noch zu 60 % sichtbar, neue gerade zu 95 % sichtbar -> neue spielt
  assert.equal(chooseAutoplay([c('alt', .6, -80), c('neu', .95, 610)], 'alt', down(['alt'])), 'neu');
  assert.equal(chooseAutoplay([c('alt', 1, 0), c('neu', .92, 450)], 'alt', down(['alt'])), 'neu', 'auch wenn von der alten mehr zu sehen ist');
  assert.equal(chooseAutoplay([c('alt', .6, -80), c('neu', .85, 640)], 'alt', down()), 'alt', 'unter 0,9 übernimmt keine');
  assert.equal(chooseAutoplay([c('a', 1, 0), c('b', 1, 250), c('c', .95, 500)], null, down()), 'c', 'runter: die untere gewinnt');
  assert.equal(chooseAutoplay([c('a', .95, 0), c('b', 1, 250), c('c', 1, 500)], null, up()), 'a', 'hoch: die obere gewinnt');
  assert.equal(chooseAutoplay([c('alt', 1, 0), c('neu', 1, 300)], 'neu', down(['neu'])), 'neu', 'alte wieder voll sichtbar, aber nicht neu: kein Zurückspringen');
  assert.equal(chooseAutoplay([c('alt', .95, 0), c('neu', .95, 300)], 'neu', down(['neu'])), 'neu', 'hinter der Scrollrichtung: kein Zurückspringen');
  assert.equal(chooseAutoplay([c('alt', .95, 0), c('neu', .95, 300)], 'neu', up(['neu'])), 'alt', 'hochgescrollt: die obere kommt zurück');
  assert.equal(chooseAutoplay([c('alt', 1, 0), c('neu', .7, 500)], 'neu', up(['alt', 'neu'])), 'alt', 'laufende unter 0,8: voll sichtbare übernimmt');
  assert.equal(chooseAutoplay([c('alt', 1, 0), c('neu', .85, 500)], 'neu', up(['alt'])), 'neu', 'Hysterese zwischen 0,8 und 0,9');
  assert.equal(chooseAutoplay([c('alt', .2, -160), c('neu', .5, 500)], 'alt', down()), null, 'laufende unter 0,25 stoppt');
  assert.equal(chooseAutoplay([c('alt', .3, -140), c('neu', 1, 300)], 'alt', { ...down(), sticky: true }), 'alt', 'Knopf-Start bleibt');
});

test('chooseAutoplay Desktop: größte sichtbare Fläche gewinnt, Puffer gegen Flattern, Knopf-Start bleibt', async () => {
  const { chooseAutoplay, TOUCH_START_RATIO: start, AUTOPLAY_KEEP_RATIO: keep } = await import('./reference-teaser.ts');
  const c = (key, ratio, area, centerDistance = 0) => ({ key, ratio, area, centerDistance });
  const opts = { start, keep, margin: .03 };
  assert.equal(chooseAutoplay([c('a', .85, 85), c('b', .5, 50)], null, opts), null, 'keine Karte zu 0,9 sichtbar');
  assert.equal(chooseAutoplay([c('a', 1, 100, 80), c('b', 1, 100, 10)], null, opts), 'b', 'Gleichstand: näher an der Mitte');
  assert.equal(chooseAutoplay([c('a', .6, 60), c('b', 1, 100)], 'a', opts), 'b', 'mehr Fläche löst ab');
  assert.equal(chooseAutoplay([c('a', .98, 98), c('b', 1, 100)], 'a', opts), 'a', 'knapp mehr reicht nicht');
  assert.equal(chooseAutoplay([c('a', 1, 100), c('b', 1, 100)], 'a', opts), 'a', 'gleiche Fläche: kein Wechsel');
  assert.equal(chooseAutoplay([c('a', .2, 20), c('b', .8, 80)], 'a', opts), null, 'laufende unter 0,25, keine neue bereit');
  assert.equal(chooseAutoplay([c('a', .3, 30), c('b', 1, 100)], 'a', { ...opts, sticky: true }), 'a', 'Knopf-Start bleibt');
  assert.equal(chooseAutoplay([c('a', .2, 20), c('b', 1, 100)], 'a', { ...opts, sticky: true }), 'b');
  assert.equal(chooseAutoplay([c('b', 1, 100)], 'gone', opts), 'b', 'laufende nicht mehr Kandidatin');
});

test('Referenzen-Markup: gemeinsamer Player, Vorschau-Schalter als Geschwister außerhalb von <a>', () => {
  const refs = readFileSync(new URL('src/components/sections/References.astro', ROOT), 'utf8');
  const card = readFileSync(new URL('src/components/projects/ProjectCard.astro', ROOT), 'utf8');
  assert.doesNotMatch(refs, /autoplay=\{/, 'Referenzen-Seite darf kein Autoplay übergeben');
  const media = readFileSync(new URL('src/components/projects/refs.ts', ROOT), 'utf8');
  assert.match(media, /cardTeaser = .*hasVideo\(p\) \? null : referenceTeaserOf/);
  assert.match(card, /rf-poster/);
  assert.match(refs, /teaserControl\(p,/); // Knopf-Entscheidung gemeinsam in refs.ts (auch Startseite, LandingRefs)
  assert.match(media, /teaserControl[\s\S]*cardTeaser\(p\)/);
  const toggle = readFileSync(new URL('src/components/projects/TeaserToggle.astro', ROOT), 'utf8');
  assert.match(card, /reelTeaser \? cardTeaser\(project\)/);
  assert.match(card, /clip && hasVideo\(project\) \? videoPath/);
  assert.match(toggle, /data-teaser-toggle/);
  assert.match(refs, /<TeaserToggle /);
  assert.match(refs, /<noscript>.*\[data-teaser-toggle\]/);
  assert.doesNotMatch(refs, /<!--/);
  assert.doesNotMatch(card, /<!--/);
  assert.match(card, /data-reel-teaser=\{teaser\?\.src\}/);
  assert.match(card, /data-loop-manual=\{reelTeaser && loop \? '' : undefined\}/);
});

test('Referenzkarten: nur Bokkenrijders startet von selbst, keine Segmentbalken, ein Standbild je Referenz', () => {
  const card = readFileSync(new URL('src/components/projects/ProjectCard.astro', ROOT), 'utf8');
  const refs = readFileSync(new URL('src/components/projects/refs.ts', ROOT), 'utf8');
  const player = readFileSync(new URL('src/scripts/reference-teaser.ts', ROOT), 'utf8');
  const route = readFileSync(new URL('src/pages/media/referenzen/[slug].svg.ts', ROOT), 'utf8');
  // Autoplay: genau eine Regel, an das Bokkenrijders-Video gebunden, nur auf der Referenzen-Seite (reelTeaser)
  assert.match(refs, /autoplaysOnReferences = .*heroVideo === videos\.bokkenrijders/);
  assert.match(card, /data-ref-autoplay=\{reelTeaser && autoplaysOnReferences\(project\)/);
  assert.match(player, /dataset\.refAutoplay !== undefined/);
  assert.match(player, /TOUCH_QUERY = '\(hover: none\), \(pointer: coarse\)'/, 'Touch: größte sichtbare Karte spielt (Marc 15.12.2026)');
  // Segmentierte Fortschrittsbalken sind aus allen Formations-Vorschauen entfernt (Artikel-Player bleibt)
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(new URL(d.name + '/', dir)) : [new URL(d.name, dir)]);
  for (const file of walk(new URL('src/', ROOT))) {
    if (!/\.(astro|css|ts|js|mjs)$/.test(file.pathname) || /\.test\.mjs$/.test(file.pathname)) continue;
    assert.doesNotMatch(readFileSync(file, 'utf8'), /rf-teaser-bar|rf-teaser-seg|data-teaser-seg/, file.pathname);
  }
  // Ein Standbild je Referenz für alle Seiten: kein Galeriebild-Sonderweg nur für /referenzen/
  assert.doesNotMatch(refs, /galleryShot|referencePhoto/);
  assert.match(card, /const still = cardStill\(project, teaser, homeStill\)/);
  assert.doesNotMatch(card, /reelTeaser \? .*cover/);
  assert.match(refs, /POSTER_STILLS = new Set\(\['boellerciao'\]\)/);
  assert.ok(TEASER_SLUGS.includes('boellerciao'));
  assert.match(route, /posterStillOf\(p\)/, 'Lichtbilder für Standbild-Ausnahmen werden auch ohne Vorschau gebaut');
});

test('Standbilder sind eigenständige, kompakte Lichtbilder aus den Showdaten', async () => {
  for (const slug of TEASER_SLUGS) {
    const svg = await referencePoster(slug);
    assert.doesNotMatch(svg, /NaN|Infinity|<image|<script/);
    assert.ok(svg.length < 12500,slug);
    assert.ok((svg.match(/h0/g) ?? []).length > 70,slug);
  }
});

test('Frühlingsfest: im FS-Schriftzug bleibt auf dem Handy Platz zwischen den Lichtern', () => {
  const show = decodeTeaserFsb(readFileSync(new URL('fruehlingsfest-essen/showfolge/teaser.fsb',PROJEKTE)));
  const logo = show.shots.at(-1);
  for (const dpr of [1,1.5,2]) for (const width of [300,350,390]) {
    const spacing = logo.spacing * width * 9/16 * dpr;
    for (const card of [false,true]) {
      const {dot,halo} = lightSize(width*dpr,dpr,spacing,card);
      assert.ok(dot/dpr < 1.6 && halo/dpr < 5.6);
      assert.ok(dot/dpr >= .7 && halo > dot);
    }
  }
  assert.equal(lightSize(720,1,16,true).dot,16*.18);
});
