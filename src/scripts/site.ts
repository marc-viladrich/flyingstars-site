// @ts-nocheck
import { REVEAL_MARGIN } from './reveal-point.js';
import { clampScrollY, navScrollStep } from './nav-scroll';
import { onPageScroll } from './scroll-frame';
import { whenNear } from './when-near.mjs';
import { ORB_SHAPES, orbView, ORB_STILL_T } from './orb-shapes.js';
import { INQUIRY_ID, inquiryTarget, interceptInquiryLinks } from './inquiry-anchor';
import { cardLinks } from './card-link';
import { focusIntoView } from './focus-into-view';
import { focusModality } from './focus-modality';
// Shared FlyingStars presentation; source: customer Vercel prototype.
(() => {
  "use strict";
  cardLinks(); // ganze Karte klickbar (card-link.ts, global.css → Clickable-Parent)
  focusModality(); // Fokusrahmen nur bei Tastaturbedienung (focus-modality.ts, global.css)
  focusIntoView(); // Tab-Ziel in waagerechten Scroll-Spuren sichtbar halten (WebKit scrollt dort nicht selbst)
  interceptInquiryLinks(); // #anfrage auf derselben Seite: gestapelt zum Formular (inquiry-anchor.ts; contact.ts lädt erst nahe am Formular)
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A pause chosen on one page stays in effect while the visitor moves through the site.
  const stored = (() => { try { return sessionStorage.getItem('flyingstars:motion'); } catch { return null; } })();
  let paused = stored ? stored === 'paused' : reduce;
  const motionButtons = document.querySelectorAll('[data-motion-toggle]'); // Header und Mobile-Menü
  function setMotion() {
    document.documentElement.classList.toggle('motion-paused', paused);
    document.dispatchEvent(new Event('flyingstars:motion-change'));
    motionButtons.forEach((button) => {
      const label = paused ? button.dataset.motionResume : button.dataset.motionPause;
      button.setAttribute('aria-label', label); button.title = label;
      button.setAttribute('aria-pressed', String(paused));
    });
  }
  motionButtons.forEach((button) => button.addEventListener('click', () => {
    paused = !paused;
    try { sessionStorage.setItem('flyingstars:motion', paused ? 'paused' : 'running'); } catch {}
    // Pause: alles, was noch auf seinen Auftritt wartet, sofort zeigen
    if (paused) document.documentElement.classList.remove('reveal');
    setMotion();
  }));
  setMotion();
  const nav = document.querySelector("header.nav");
  const sentinel = document.querySelector(".nav-sentinel");
  if (nav && sentinel) new IntersectionObserver(([entry]) => nav.classList.toggle("scrolled", !entry.isIntersecting)).observe(sentinel);
  // Runde 25 (Marc, 07.11.2026: am Handy „vertically ein bisschen zu eng … Header mit headroom on scroll down raus“): Die
  // Kopfzeile weicht beim Runterscrollen nach oben aus und kommt beim Hochscrollen zurück. Seit Runde 15 (Marc, 22.11.2026)
  // auf allen Seiten und bei jeder Fenstergröße, nicht mehr nur schmal. Sie bleibt stehen, solange jemand mit ihr arbeitet:
  // Zeiger über der Kopfzeile, Fokus darin (Tastatur holt sie zurück), offenes Untermenü oder offene Sprachliste.
  // Die Klasse liegt am <html>, damit klebende Elemente (Konfigurator-Bühne, Blog-Szene) den frei werdenden Platz nutzen.
  const busy = () => !!nav && (nav.matches(":hover") || nav.contains(document.activeElement) || !!nav.querySelector(".nav-drop.is-open"));
  // Runde 13 (Marc, 21.11.2026: „funktioniert sehr unregelmäßig“; Codex-Analyse): Es zählt nur Scrollen aus eigener Eingabe
  // (Wischen, Mausrad, Scrolltasten), Sprünge zu Ankern und weiches Scrollen per Skript lassen die Kopfzeile stehen. Früher
  // galt dafür ein festes 900-ms-Fenster ab der letzten Eingabe und eine Obergrenze von 0,8 Bildschirmhöhen je Schritt.
  // Auf dem iPhone fiel damit die Trägheit nach dem Loslassen heraus (sie läuft oft 1–2 s weiter) und große Schritte wurden
  // verworfen. Jetzt hält jede Scroll-Bewegung eine begonnene Geste am Leben, bis 250 ms lang nichts mehr scrollt; ein Tipp
  // (click) beendet sie sofort, damit ein Ankersprung danach nicht als Wischen zählt. Die Position wird auf den echten
  // Scrollbereich begrenzt, sonst meldet das Rückfedern am Seitenende eine Aufwärtsbewegung und holte die Kopfzeile zurück.
  const root = document.documentElement;
  const SCROLL_KEYS = new Set([" ", "ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"]);
  let lastY: number | undefined, gestureUntil = -Infinity;
  const arm = () => { gestureUntil = performance.now() + 250; };
  addEventListener("touchmove", arm, { passive: true });
  addEventListener("wheel", (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) arm(); }, { passive: true });
  addEventListener("keydown", (e) => { const t = e.target as HTMLElement | null; if (SCROLL_KEYS.has(e.key) && !t?.closest("input, textarea, select, [contenteditable]")) arm(); }, { passive: true });
  addEventListener("click", () => { gestureUntil = -Infinity; }, { capture: true, passive: true });
  onPageScroll(({ y, maxY, scrolled }) => {
    const position = clampScrollY(y, maxY);
    if (!scrolled) {
      lastY ??= position;
      return;
    }
    const previous = clampScrollY(lastY ?? position, maxY);
    const next = navScrollStep(previous, position, performance.now() < gestureUntil, position >= 80 && (Boolean(document.querySelector("dialog[open]")) || busy()));
    lastY = next.lastY;
    if (next.extendGesture) arm();
    if (next.away !== undefined && next.away !== root.classList.contains("nav-away")) {
      return () => root.classList.toggle("nav-away", next.away);
    }
  });
  // Tastatur: wer per Tab in die Kopfzeile springt, holt sie zurück
  nav?.addEventListener("focusin", () => root.classList.remove("nav-away"));
  const menu = document.getElementById("mobile-menu");
  const opener = document.querySelector("[data-menu-open]");
  if (menu && opener) {
    opener.addEventListener("click", () => {
      if (nav) menu.style.setProperty("--menu-top", getComputedStyle(nav).paddingTop); // Kopfzeile des Menüs = aktuelle Kopfzeile der Seite
      menu.showModal(); menu.focus(); /* der Dialog selbst, nicht das Logo (Runde 8) */ opener.setAttribute("aria-expanded", "true"); document.body.style.overflow = "hidden"; });
    menu.querySelector("[data-menu-close]").addEventListener("click", () => menu.close());
    menu.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => menu.close()));
    menu.addEventListener("close", () => { document.body.style.overflow = ""; opener.setAttribute("aria-expanded", "false"); menu.querySelectorAll("details[open]").forEach((d) => { d.open = false; }); opener.focus(); });
  }
  // Untermenüs der Kopfzeile (Anlässe, Über uns): Übersichtslink + Schalter (Disclosure). Die Maus öffnet beim Zeigen
  // (global.css), Tipp und Tastatur über den Schalter. aria-expanded und inert folgen dem sichtbaren Zustand; Esc schließt
  // und gibt den Fokus an den Schalter zurück, ein Tipp daneben oder Fokus außerhalb schließt. .is-dismissed hält eine per
  // Zeigen offene Liste zu, bis die Maus sie verlässt (auf Touch bleibt :hover nach dem Tipp kleben).
  const drops = [...document.querySelectorAll<HTMLElement>(".nav .nav-drop")].map((drop) => ({
    drop, toggle: drop.querySelector<HTMLButtonElement>(".nav-drop-toggle"), list: drop.querySelector<HTMLElement>(":scope > ul"), hover: false,
  })).filter((d) => d.toggle && d.list);
  if (drops.length) {
    const visible = (d) => d.drop.classList.contains("is-open") || (d.hover && !d.drop.classList.contains("is-dismissed"));
    const sync = (d) => { const open = visible(d); d.toggle.setAttribute("aria-expanded", String(open)); d.list.inert = !open; };
    const close = (d, dismiss = false) => { d.drop.classList.remove("is-open"); d.drop.classList.toggle("is-dismissed", dismiss); sync(d); };
    drops.forEach((d) => {
      d.drop.classList.add("is-ready"); sync(d);
      d.toggle.addEventListener("click", () => {
        if (visible(d)) { close(d, true); return; }
        drops.forEach((other) => other !== d && close(other));
        d.drop.classList.remove("is-dismissed"); d.drop.classList.add("is-open"); sync(d);
      });
      d.drop.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { d.hover = true; sync(d); } });
      d.drop.addEventListener("pointerleave", (e) => { if (e.pointerType !== "mouse") return; d.hover = false; d.drop.classList.remove("is-dismissed"); sync(d); });
      d.drop.addEventListener("focusout", (e) => { if (e.relatedTarget && !d.drop.contains(e.relatedTarget)) close(d); });
    });
    document.addEventListener("pointerdown", (e) => drops.forEach((d) => { if (!d.drop.contains(e.target)) close(d); }));
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      drops.forEach((d) => {
        if (!visible(d)) return;
        const inside = d.drop.contains(document.activeElement);
        close(d, true);
        if (inside) d.toggle.focus();
      });
    });
    // Zurück aus dem Verlauf (bfcache): kein offen gebliebenes Untermenü
    addEventListener("pageshow", () => drops.forEach((d) => { d.hover = false; close(d); }));
  }
  // Team auf dem Handy als wischbare Reihe (global.css, --compact): dann per Tastatur erreichbar, sonst kein leerer Tab-Halt
  const crewRow = matchMedia("(max-width: 40em)");
  const syncCrew = () => document.querySelectorAll("[data-crew]").forEach((row) => crewRow.matches ? row.setAttribute("tabindex", "0") : row.removeAttribute("tabindex"));
  syncCrew(); crewRow.addEventListener("change", syncCrew);
  // Enhancement and font loading can change the height above an incoming hash link.
  // Align it after layout settles so calculator inquiries stay below the fixed nav.
  if (location.hash) window.addEventListener('load', () => {
    document.fonts.ready.then(() => requestAnimationFrame(() => {
      // Runde 7: #anfrage landet gestapelt (mobil) am Formular statt an der Überschrift (inquiry-anchor.ts)
      const id = decodeURIComponent(location.hash.slice(1));
      (id === INQUIRY_ID ? inquiryTarget() : document.getElementById(id))?.scrollIntoView({block:'start',behavior:'instant'});
    }));
  }, {once:true});
  // Startseiten-Hero, Runde 7 (Marc, 13.12.2026): das Wort der dritten Zeile wechselt mit ruhiger Überblendung (neu →
  // einzigartig → anders → spektakulär). Alle Wörter liegen übereinander in derselben Zelle (global.css .word), darum bleiben
  // Breite und Höhe beim Wechsel gleich. Reduzierte Bewegung: das erste Wort steht, es kommen keine weiteren dazu.
  const word = document.querySelector("[data-rotate]");
  if (word && !reduce) {
    const words = word.dataset.rotate.split("|");
    const first = word.querySelector(".w");
    const spans = words.map((text, k) => {
      if (k === 0 && first) return first;
      const span = document.createElement("span");
      span.className = "w"; span.textContent = text; span.setAttribute("aria-hidden", "true");
      word.append(span);
      return span;
    });
    let i = 0;
    setInterval(() => {
      if (paused || document.hidden) return;
      spans[i].classList.remove("on");
      i = (i + 1) % spans.length;
      spans[i].classList.add("on");
    }, 4000); // 0,9 s aus + 0,9 s ein, gut 2 s steht das Wort
  }

  // Laufband: die zweite Spur rendert LogoBar.astro (aria-hidden), Pause über .motion-paused in global.css

  // dot figures (brand signature): ring / sphere / torus with n points, shared with the inquiry sky (orb-shapes.js)
  const orbs = [...document.querySelectorAll("canvas[data-orb]")].map((c) => ({
    c, x: c.getContext("2d"), kind: c.dataset.orb, pts: ORB_SHAPES[c.dataset.orb](+c.dataset.n), col: c.dataset.color.split(",").map(Number), vis: false, width: 0, height: 0,
  }));
  if (orbs.length) {
    // Die Schleife läuft nur, solange eine Kugel im Bild ist (vorher 60 Aufrufe pro Sekunde auf der ganzen Seite)
    let running = false;
    const loop = (now) => {
      if (reduce || paused || document.hidden || !orbs.some((o) => o.vis)) { running = false; return; }
      orbs.forEach((o) => { if (o.vis) draw(o, now / 1000); });
      requestAnimationFrame(loop);
    };
    const start = () => {
      if (running || reduce || paused || document.hidden || !orbs.some((o) => o.vis)) return;
      running = true;
      requestAnimationFrame(loop);
    };
    const byCanvas = new Map(orbs.map((o) => [o.c, o]));
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { byCanvas.get(e.target).vis = e.isIntersecting; });
      start();
    });
    const resize = new ResizeObserver((entries) => {
      for (const { target, contentRect } of entries) {
        const o = byCanvas.get(target);
        o.width = contentRect.width;
        o.height = contentRect.height;
        if (reduce) draw(o, ORB_STILL_T);
      }
    });
    orbs.forEach((o) => { io.observe(o.c); resize.observe(o.c); });
    document.addEventListener('flyingstars:motion-change', start);
    document.addEventListener('visibilitychange', start);
    const draw = (o, t) => {
      const d = Math.min(2, devicePixelRatio || 1), w = Math.round(o.width * d), h = Math.round(o.height * d);
      if (!w || !h) return;
      if (o.c.width !== w || o.c.height !== h) { o.c.width = w; o.c.height = h; }
      const x = o.x; x.clearRect(0, 0, w, h);
      const s = Math.min(w, h) * 0.42, ox = w / 2, oy = h / 2;
      const { yaw: ay, tilt: tl } = orbView(o.kind, t);
      const ca = Math.cos(ay), sa = Math.sin(ay), ct = Math.cos(tl), st = Math.sin(tl);
      const proj = o.pts.map(([px, py, pz]) => { let X = px * ca + pz * sa, Z = -px * sa + pz * ca; const Y = py * ct - Z * st; Z = py * st + Z * ct; return [X, Y, Z]; }).sort((u, v) => u[2] - v[2]);
      for (const [X, Y, Z] of proj) {
        const dep = (Z + 1) / 2, pr = 3.2 / (3.2 - Z);
        x.fillStyle = `rgba(${o.col[0]},${o.col[1]},${o.col[2]},${(0.2 + 0.72 * dep).toFixed(3)})`;
        x.beginPath(); x.arc(ox + X * s * pr, oy - Y * s * pr, (0.55 + 1.1 * dep) * d, 0, 7); x.fill();
      }
    };
  }

  // Reveal beim Scrollen: den Startzustand setzt das Inline-Skript im <head> (html.reveal), vor dem ersten Bild.
  // Hier wird nur noch freigegeben. Kein Layout lesen beim Start, sonst blenden die CSS-Reveals sichtbar aus.
  if (document.documentElement.classList.contains("reveal") && "IntersectionObserver" in window) {
    const show = (el) => {
      el.classList.add("is-in"); el.classList.remove("pre");
      if (el.classList.contains("member")) setTimeout(() => el.classList.add("shown"), 1400); // spätere Hover ohne Auftrittsverzögerung
    };
    const rio = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      rio.unobserve(e.target);
      const own = e.target.__reveal || [e.target];
      own.forEach(show);
    }), { threshold: 0, rootMargin: REVEAL_MARGIN });
    document.querySelectorAll("[data-reveal-group], .member").forEach((el) => rio.observe(el));
    // Vorhänge: beobachtet wird der Rahmen darüber, ein per clip-path verdeckter Rahmen meldet sonst keine Sichtbarkeit
    document.querySelectorAll("[data-curtain]").forEach((el) => {
      const host = el.closest(".member") ? null : el.parentElement;
      if (!host) return; // Porträts im Team öffnen mit ihrer Karte
      (host.__reveal ||= []).push(el); rio.observe(host);
    });
  }

  // Lichtpunkte auf Bildern mit Interaktion: mit Maus beim Hovern, auf Touch-Geräten als Reveal beim Scrollen (statt Vorhang)
  const dotImgs = document.querySelectorAll("[data-dot-img]");
  dotImgs.forEach((el) => whenNear(el, () => import("./effects/dotimage.js").then(({ dotImage }) => dotImage(el, { step: +(el.dataset.step || 8) }))));

})();
