import { attachLogoFile, clearLogoInquiry, getLogoInquiry, logoInquiryReady } from './logo-inquiry.mjs';
import {inquiryHref} from '../content/inquiry.mjs';
import {startingPrice} from '../lib/price.mjs';
import { localeFromPath } from '../i18n/routing.mjs';
import { stageMakesWay } from './configurator-keyboard.mjs';
const locale = localeFromPath(location.pathname);
const { OCCASIONS } = getConfiguratorContent(locale);
import { t as message } from '../i18n/ui.mjs';
// Show configurator. Anlass picks a sequence of motifs that plays like a little show; Paket and Drohnenzahl set the
// price (zwölfte Fassung, Marc 30.10.2026: the drone count is the third axis, every package has its own range, crossing
// a range boundary switches the package visibly). Switching the package turns the motif on stage into its version for
// that package and plays on from there. The player bar below the stage runs on the virtual show clock of
// show-field.js: pause freezes the exact frame, 0,5× / 1× / 2× set the tempo, the track jumps between pictures.
// Dreizehnte Fassung (Marc, 30.10.2026): the drone ranges are seamless (no more flipping between packages), and complex
// motifs need a minimum drone count. Pushing the slider over such a threshold shows a small toast on the stage and flies
// the stage through the living cloud straight to the motif that was just unlocked.
// Vierzehnte Fassung, Teil A (Marc, 30.10.2026 abends; docs/show-konfigurator.md):
// - a click anywhere on the stage pauses and resumes (a real button under the controls, Space/Enter work)
// - the track tells on hover and focus from how many drones a sequence is possible
// - the unlock note also counts motifs unlocked by a package switch („3 neue Motive: …“) and flies to the first one
// - changing the occasion and the loop back to the first picture always go through the living cloud
// - the visitor's text runs once through Schreibschrift → Druckschrift → Initialen, the chosen style follows the stage
// - an uploaded logo becomes a picture of its own: it opens the round, stands 5 s and comes back regularly. The file
//   stays in the browser: it is read into a blob URL (or as SVG text) and rastered by formation() in a worker, nothing
//   is sent, stored or logged
// - no more explanatory microcopy under the slider and the package (Marc: visible at slider and picker anyway)
// Fünfzehnte Fassung (Marc, 30.10.2026, 22 Uhr; docs/show-konfigurator.md):
// - the drop zone invites once, the first time the mouse moves over the stage; afterwards only while a file is dragged
//   or the pointer is on „Logo“
// - the unlock note speaks the language of the page: the motif's name in the FlyingStars gradient, a light point draws a
//   fine gradient edge underneath (markup built in showToast, styles in components/configurator/ShowConfigurator.astro)
// Sechzehnte Fassung (Marc, 31.10.2026; docs/show-konfigurator.md):
// - Freischalt-Leiter in jedem Paket (content/show-configurator.js, LADDER); wo der Regler Motive freischaltet und welche neu
//   sind, zeigen Leiter und Minis (show-unlocks.js, 23.12.2026)
// - der Konfigurator ist eine Komponente (components/configurator/ShowConfigurator.astro) im Seitenfluss der Preisseite;
//   die Preisleiste auf dem Handy erscheint nur, solange er im Bild ist
// Runde 11 (Marc, 1.11.2026; docs/show-konfigurator.md):
// - der Anlass ist ein natives <select>, in der Ordnung der Startseiten-Karten; Saison-Anlässe (Silvester im November
//   und Dezember) rücken beim Laden nach vorn (bySeason), vorausgewählt ist der erste, ?anlass=… gewinnt
// - der gleitende Rahmen an den Paketknöpfen ist reines CSS (ShowConfigurator.astro): er folgt dem Radio, also auch dem
//   Regler, der unten in update() das Paket umstellt
import { getConfiguratorContent, unlockAt, unlockedFrom, bySeason, artForMotif, occasionOfMotif } from "../content/show-configurator.js";
import { SHOW_PACKAGES, DRONE_RANGES, ART_TIER, packageForDrones, artOfPackage } from "../content/show-packages";
import { DRONES_MIN, DRONES_STEP, dronesForPackage, fromPrice } from "../content/price-model.mjs";
import { DRONES_MAX, clampDrones, dronesToSlider, sliderToDrones } from "../content/preview-slider.mjs";
import { formatNumber, localeFormat, localizedHref } from "../i18n/routing.mjs";
import { logoFrame } from "./logo-stage.mjs";
import { counter } from "./count-to.js";
// Preismodell 2027 (12.12.2026, docs/show-konfigurator.md): einstellbar sind nur Anlass und Drohnenzahl. Art der Show,
// Paketnamen, Paket-Startpunkte und Upgrades sind raus. Die Fassung der Motive (SPARK/HORIZON/ODYSSEY, intern) folgt allein
// der Drohnenzahl (packageForDrones, Bereiche aus preview-policy.json); der Preis ist der Ab-Preis des Preismodells
// (fromPrice, src/content/price-model.mjs). Die Drohnenzahl zählt weich zum neuen Wert (count-to.js).
import { createField } from "./show-field.js";
import { buildSequence, preloadScenes } from "./show-scenes.js";
import { createLadder, createMinis } from "./show-unlocks.js";
import { composeShow, canPlay, possibleFrom, minDronesOf, freshMotifs, freshFirst, unlockNote, TOUR_SEGMENT, TOUR_STYLES, TEMPO } from "./show-tempo.js";
import { chars } from "./text-formation.js";
import { loadShowState, updateShowState } from "./show-state.mjs";

const form = document.querySelector("#cfg");
if (form) {
  const $ = (s) => document.querySelector(s);
  let current = null, first = true, segment = 0;
  // Das gewählte Motiv steht zuerst allein auf der Bühne (partial), die übrige Runde folgt. Vor/Zurück und die Spur warten so
  // lange (queued) und gelten dann für die ganze Runde. onStage und whole: Auswahl auf der Bühne und letzte vollständige.
  let partial = false, queued = null, onStage = null, whole = null;
  // Marc 02.12.2026: neu freigeschaltete Motive leuchten in der Spur bunt auf und bleiben so, bis sie einmal gespielt
  // wurden (Index des Motivs im Anlass = segment); die Namen werden bewusst nicht eingeblendet
  const unseen = new Set();
  let swapping = false; // eine neue Auswahl tauscht gerade die Runde: das unterbrochene Motiv gilt nicht als gespielt
  const track = $("#cfg-track"), marks = $("#cfg-marks"), play = $("#cfg-play"), stage = $(".cfg-stage"), tip = $("#cfg-tip"), player = $("#cfg-player");
  const keyboardFocus = (el) => document.documentElement.dataset.input !== 'pointer' && document.activeElement === el;
  const ladder = createLadder($("#cfg-drones")), minis = createMinis(stage, { label: message("configurator.new"), goto: (seg) => afterRound(() => { const k = current?.beats.findIndex((b) => b.segment === seg && !b.interlude) ?? -1; if (k >= 0) field.goto(k); }) });
  let drawn = null, scrubbing = false, lastTick = 0, tipAt = null;
  // Runde 10 (Marc: Motive „zu weit nach unten“, am Handy „zu klein“): die Bühne zählt nur bis zur Steuerleiste, die Motive
  // stehen in der Mitte dieses freien Teils und werden so eingepasst, wie sie gezeichnet werden (show-field.js, view und
  // fitProjected). Verschwindet die Leiste (Logo-Anlass) oder ändert sie die Höhe, rechnet die Bühne neu.
  const VIEW_GAP = 8;
  const field = createField($("#cfg-field"), {
    view: () => {
      const s = stage.getBoundingClientRect(), p = player.getBoundingClientRect();
      return { top: VIEW_GAP, bottom: p.height ? Math.max(0, s.bottom - p.top) + VIEW_GAP : 0 };
    },
    fitProjected: true,
    fitWhenUsed: true,
    playFromStart: true,
    onBeat: (k, beat) => {
      $("#cfg-scene").textContent = beat.caption;
      setRealLogo(beat.realLogo ?? null, beat.logoRef ?? null);
      if (beat.showcase) drawShowcaseNow(k, beat.showcase);
      const was = segment;
      segment = beat.segment ?? 0;
      if (was !== segment && !swapping && unseen.delete(was)) drawTrack(field.timeline());
      drawMinis();
      if (tour && current && k >= current.loopTo) tour = false; // the text ran through once; the round goes on without it
      showStyle(beat.textStyle ?? style);
      if (keyboardFocus(track)) showTip(k); else if (tipAt === null) showTip(k, { quiet: true });
    },
    onTick: (tl) => { const t = performance.now(); if (scrubbing || (t - lastTick < 90 && tl && !tl.paused)) return; lastTick = t; drawTrack(tl); },
  });
  if ("ResizeObserver" in window) new ResizeObserver(() => field.relayout()).observe(player);
  /** 15.12.2026 (Fable-Entwurf): Lichtstimmung und Hinweis für ein echtes Show-Logo (scenes/show-logos.js); name = null nimmt
   * beides weg. Hängt am Bild (onBeat), folgt also Tempo, Pause und Springen ohne eigenen Ablauf-Timer. */
  let realTimer = 0;
  const realHref = (ref) => (ref ? localizedHref(`/referenzen/${ref}/`, localeFromPath(location.pathname)) : null);
  function setRealLogo(name, ref = null) {
    const note = $("#cfg-real-note"), link = note?.firstElementChild, b = link?.firstElementChild;
    if (!note) return;
    clearTimeout(realTimer);
    if (!name) { delete stage.dataset.realLogo; note.classList.remove("is-on"); link.tabIndex = -1; return; }
    // der Hinweis steht knapp über der Steuerleiste
    const s = stage.getBoundingClientRect(), p = player.getBoundingClientRect();
    if (p.height) stage.style.setProperty("--cfg-note-bottom", `${Math.max(0, s.bottom - p.top) + 4}px`);
    const fill = () => {
      b.textContent = name;
      const href = realHref(ref);
      if (href) { link.href = href; link.setAttribute("aria-label", link.dataset.label.replace("{name}", name)); link.removeAttribute("tabindex"); }
      else { link.removeAttribute("href"); link.removeAttribute("aria-label"); link.tabIndex = -1; }
      note.classList.add("is-on");
    };
    const was = stage.dataset.realLogo;
    stage.dataset.realLogo = name; // zwischen zwei Logos bleibt die Vignette stehen
    if (was && was !== name && note.classList.contains("is-on")) { note.classList.remove("is-on"); realTimer = setTimeout(fill, 300); }
    else fill();
  }

  // ---------- Vorführ-Steuerung ----------
  const count = () => current?.beats.length ?? 1;
  /** One step through the pictures, round the loop; the figure interludes of SPARK are skipped (one click, one picture). */
  const stepTo = (dir) => {
    let k = field.beat() + dir;
    if (partial && (k < 0 || k >= count())) { afterRound(() => stepTo(dir)); return; }
    for (k = (k + count()) % count(); current?.beats[k]?.interlude && k !== field.beat();) k = (k + dir + count()) % count();
    field.goto(k);
  };
  /** Führt einen Sprung aus, sobald die ganze Runde steht (sonst sofort). Der letzte Wunsch zählt. */
  const afterRound = (jump) => {
    if (!partial) { jump(); return; }
    queued = jump; player.setAttribute("aria-busy", "true");
  };
  const roundReady = () => {
    partial = false; player.removeAttribute("aria-busy");
    const jump = queued; queued = null; return jump;
  };
  /** The picture under a point of the track (0..1); interludes snap to the motif they lead into. */
  const beatAt = (x) => {
    const tl = field.timeline(); if (!tl) return 0;
    const total = tl.est.reduce((a, b) => a + b, 0); let acc = 0, k = 0;
    for (; k < tl.est.length - 1; k++) { if (acc + tl.est[k] > x * total) break; acc += tl.est[k]; }
    while (tl.beats[k]?.interlude && k < tl.beats.length - 1) k++;
    return k;
  };
  function drawTrack(tl, preview) {
    if (!tl) return;
    // bis die Runde vollständig ist, behält die Spur ihre Marken und nennt nur das Bild auf der Bühne
    if (partial) { track.setAttribute("aria-valuetext", tl.beats[tl.beat].caption); return; }
    if (drawn !== tl.beats) {
      // one mark per picture, its width the picture's estimated time; a new motif starts with a wider gap
      drawn = tl.beats;
      marks.replaceChildren(...tl.beats.map((b, k) => { const s = document.createElement("span"); s.style.flexGrow = String(tl.est[k]); if (k && b.segment !== tl.beats[k - 1].segment) s.className = "is-motif"; return s; }));
      track.setAttribute("aria-valuemax", String(tl.beats.length));
      if (tl.beats.length > 40) marks.dataset.dense = "2"; else if (tl.beats.length > 16) marks.dataset.dense = "1"; else delete marks.dataset.dense;
    }
    [...marks.children].forEach((m, k) => m.classList.toggle("is-new", unseen.has(tl.beats[k]?.segment ?? -1)));
    const total = tl.est.reduce((a, b) => a + b, 0), before = tl.est.slice(0, tl.beat).reduce((a, b) => a + b, 0);
    const at = (preview ?? (before + tl.frac * tl.est[tl.beat]) / total) * total;
    // each mark fills with the package colour as far as the show has come (the gaps between marks stay empty)
    let acc = 0;
    [...marks.children].forEach((m, k) => { const f = Math.min(1, Math.max(0, (at - acc) / tl.est[k])); acc += tl.est[k]; m.style.setProperty("--f", `${(f * 100).toFixed(1)}%`); });
    track.setAttribute("aria-valuenow", String(tl.beat + 1));
    track.setAttribute("aria-valuetext", message('showConfigurator.sceneValueOfValueValue', { v0: tl.beat + 1, v1: tl.beats.length, v2: tl.beats[tl.beat].caption }));
  }

  // Hinweis an der Spur (vierzehnte Fassung): Name der Sequenz und ab wie vielen Drohnen sie möglich ist
  /** What the sequence of beat b is and from how many drones it can be flown (its minimum, at least the package's range). */
  function tipText(b) {
    if (b.showcase) return [b.showcase.label, b.showcase.n];
    const range = DRONE_RANGES[pkgName()].min;
    if (b.logo) return [message('showConfigurator.yourLogo'), DRONES_MIN];
    const seg = b.segment ?? 0;
    const m = seg < occasion.motifs.length && seg >= 0 ? occasion.motifs[seg] : textMotif(style);
    const from = possibleFrom(m.tiers[pkgName()], range); // als Preisstufe der Art (Punkt 8)
    return [seg >= 0 && seg < occasion.motifs.length ? m.label : message('showconfigurator.yourText'), Number.isFinite(from) ? atLeast(from) : from];
  }
  function showTip(k, { quiet = false } = {}) {
    const tl = field.timeline(); if (!tl || !tl.beats[k]) return hideTip();
    while (tl.beats[k]?.interlude && k < tl.beats.length - 1) k++;
    const b = tl.beats[k];
    let a = k, e = k;
    const same = (q) => tl.beats[q] && (tl.beats[q].segment ?? 0) === (b.segment ?? 0) && Boolean(tl.beats[q].logo) === Boolean(b.logo);
    while (a > 0 && (same(a - 1) || (tl.beats[a - 1].interlude && (tl.beats[a - 1].segment ?? 0) === (b.segment ?? 0)))) a--;
    while (same(e + 1)) e++;
    const [label, from] = tipText(b);
    setTip(label, from);
    const kids = marks.children; if (!kids[a] || !kids[e] || kids.length !== tl.beats.length) return;
    const r0 = kids[a].getBoundingClientRect(), r1 = kids[e].getBoundingClientRect();
    placeTip((r0.left + r1.right) / 2);
    if (quiet) return; // only the text: the description of the track stays right for the picture on stage
    tip.classList.add("is-on"); tipAt = k;
  }
  const esc = (t) => t.replace(/[<&]/g, (c) => (c === "<" ? "&lt;" : "&amp;"));
  const setTip = (label, from) => { const html = message('showConfigurator.bValueBFromValueDrones', { v0: esc(label), v1: Number.isFinite(from) ? num(from) : from }); if (tip.innerHTML !== html) tip.innerHTML = html; };
  /** The hint stands over a point of the player bar (x in client pixels), kept inside the bar. */
  const placeTip = (x) => {
    const pr = player.getBoundingClientRect(), half = tip.offsetWidth / 2;
    tip.style.setProperty("--x", `${Math.max(half + 4, Math.min(pr.width - half - 4, x - pr.left))}px`);
  };
  const hideTip = () => { tip.classList.remove("is-on"); tipAt = null; };

  const trackX = (e) => { const r = track.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
  track.addEventListener("pointerdown", (e) => { scrubbing = true; track.setPointerCapture(e.pointerId); drawTrack(field.timeline(), trackX(e)); showTip(beatAt(trackX(e))); });
  track.addEventListener("pointermove", (e) => {
    if (scrubbing) drawTrack(field.timeline(), trackX(e));
    if (scrubbing || e.pointerType === "mouse") { const k = beatAt(trackX(e)); if (k !== tipAt) showTip(k); }
  });
  track.addEventListener("pointerleave", () => { if (!scrubbing && !keyboardFocus(track)) hideTip(); });
  const release = (e) => {
    if (!scrubbing) return; scrubbing = false; const x = trackX(e); afterRound(() => { field.goto(beatAt(x)); drawTrack(field.timeline()); });
    if (e.pointerType !== "mouse") hideTip();
  };
  track.addEventListener("pointerup", release);
  track.addEventListener("pointercancel", () => { scrubbing = false; drawTrack(field.timeline()); hideTip(); });
  track.addEventListener("focus", () => { if (keyboardFocus(track)) showTip(field.beat()); });
  track.addEventListener("blur", hideTip);
  track.addEventListener("keydown", (e) => {
    const keys = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
    if (e.key in keys) stepTo(keys[e.key]);
    else if (e.key === "Home") afterRound(() => field.goto(0));
    else if (e.key === "End") afterRound(() => { let k = count() - 1; while (k > 0 && current?.beats[k - 1]?.segment === current?.beats[k]?.segment) k--; field.goto(k); });
    else return;
    e.preventDefault();
  });
  $("#cfg-prev").addEventListener("click", () => stepTo(-1));
  $("#cfg-next").addEventListener("click", () => stepTo(1));

  // Pause: Knopf in der Leiste und die ganze Bühne (vierzehnte Fassung), beide zeigen denselben Zustand
  const hit = $("#cfg-hit"), flash = $("#cfg-flash");
  let suppressHitUntil = 0;
  const setPlay = (paused) => {
    play.setAttribute("aria-label", paused ? message('showConfigurator.playThePreview') : message('showconfigurator.pauseThePreview2')); play.dataset.paused = String(paused);
    hit.setAttribute("aria-pressed", String(paused));
    // Logo-Schaufenster: derselbe Zustand am Knopf links (Pause / Abspielen)
    const sp = $("#cfg-sc-play");
    if (sp) { sp.dataset.paused = String(paused); sp.setAttribute("aria-label", paused ? sp.dataset.labelPlay : sp.dataset.labelPause); }
  };
  const togglePause = () => { field.setPaused(!field.paused()); setPlay(field.paused()); };
  play.addEventListener("click", togglePause);
  hit.addEventListener("click", () => {
    if (performance.now() < suppressHitUntil) return;
    togglePause();
    // a short sign in the middle of the stage, what the click did (like YouTube)
    flash.dataset.state = field.paused() ? "pause" : "play";
    flash.classList.remove("is-on"); void flash.offsetWidth; flash.classList.add("is-on");
  });

  // 13.12.2026 (Marc): Pfeiltasten (Desktop) & Wischen auf der Bühne (Mobil) schalten Motive bzw. Logos vor/zurück
  const stepNav = (dir) => {
    first = false;
    if (logoMode) {
      if (scList.length) field.goto((scIndex() + dir + scList.length) % scList.length);
    } else {
      stepTo(dir);
    }
  };
  const isNavKeyIgnored = (el) => {
    if (!(el instanceof Element)) return false;
    if (el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="slider"]')) return true;
    return false;
  };
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (isNavKeyIgnored(e.target) || isNavKeyIgnored(document.activeElement)) return;
    const rect = stage.getBoundingClientRect();
    if (rect.height <= 0 || rect.bottom <= 0 || rect.top >= innerHeight) return;
    e.preventDefault();
    stepNav(e.key === "ArrowRight" ? 1 : -1);
  });
  let swipe = null;
  stage.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1 || player.contains(e.target)) { swipe = null; return; }
    const t = e.touches[0];
    swipe = { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, at: performance.now(), lock: null };
  }, { passive: true });
  stage.addEventListener("touchmove", (e) => {
    if (!swipe || e.touches.length !== 1) { swipe = null; return; }
    const t = e.touches[0];
    swipe.x = t.clientX; swipe.y = t.clientY;
    const dx = swipe.x - swipe.x0, dy = swipe.y - swipe.y0;
    if (!swipe.lock && Math.hypot(dx, dy) > 12) {
      swipe.lock = Math.abs(dx) > Math.abs(dy) * 1.35 ? "h" : "v";
    }
    if (swipe.lock === "h") e.preventDefault();
  }, { passive: false });
  stage.addEventListener("touchend", () => {
    if (!swipe) return;
    const { x0, y0, x, y, at, lock } = swipe;
    swipe = null;
    const dx = x - x0, dy = y - y0;
    if (lock !== "v" && Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.35 && performance.now() - at < 900) {
      suppressHitUntil = performance.now() + 450;
      stepNav(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
  stage.addEventListener("touchcancel", () => { swipe = null; }, { passive: true });
  // 12.12.2026 (Marc): Das bisherige 2× ist das neue Standard-Tempo (1×); 0,5× entspricht altem 1×, 2× → 4× → 6× → 8× → 10×
  // bleiben als Multiples darüber erhalten (for those who know). Gilt für Shows und Logo-Schaufenster gleichermaßen.
  const BASE_RATE = 2;
  const FAST = [2, 4, 6, 8, 10];
  field.setRate(BASE_RATE);
  form.closest(".cfg").querySelectorAll("[data-rate]").forEach((b) => b.addEventListener("click", () => {
    let r = Number(b.dataset.rate);
    if (r >= 2) {
      const was = b.getAttribute("aria-pressed") === "true" ? Number(b.dataset.current || 2) : 0;
      r = was ? FAST[(FAST.indexOf(was) + 1) % FAST.length] : 2;
      b.dataset.current = String(r); b.textContent = `${r}×`;
    }
    field.setRate(r * BASE_RATE);
    b.parentElement.querySelectorAll("[data-rate]").forEach((o) => {
      o.setAttribute("aria-pressed", String(o === b));
      if (o !== b && Number(o.dataset.rate) >= 2) { o.dataset.current = "2"; o.textContent = "2×"; } // zurück auf 2×, sobald ein anderes Tempo gewählt ist
    });
  }));

  // ---------- Auswahl: Anlass, Paket, Drohnenzahl, Text, Logo ----------
  const eur = (v) => startingPrice(v,locale);
  const num = (v) => formatNumber(v, localeFormat(locale));
  /** Kleinste wählbare Zahl ab n (Bedarf von Text oder Motiv): auf den Reglerschritt aufgerundet, im Bereich. */
  const atLeast = (n) => clampDrones(Math.ceil(n / DRONES_STEP) * DRONES_STEP);
  // Anlass-Pills (Radio-Gruppe, Runde 22): mit dem Monat des Besuchs ordnen (der Build kennt nur seinen eigenen) und den
  // ersten wählen. Runde 23: Dieses Modul lädt erst nach (whenNear). Was jemand vorher schon angeklickt hat (Anlass, Paket,
  // Regler), weicht vom Ausgangswert des HTML ab (checked ≠ defaultChecked) und hat Vorrang vor dem Startzustand.
  const occGroup = $("#cfg-occasion"), ordered = bySeason(OCCASIONS);
  occGroup.replaceChildren(...ordered.map((o) => occGroup.querySelector(`label[data-occasion="${o.id}"]`)).filter(Boolean));
  const occRadio = (id) => occGroup.querySelector(`input[value="${id}"]`);
  const occValue = () => occGroup.querySelector("input:checked")?.value;
  const chosenEarly = (inputs) => [...inputs].find((i) => i.checked && !i.defaultChecked);
  const earlyOccasion = OCCASIONS.find((o) => o.id === chosenEarly(occGroup.querySelectorAll("input"))?.value);
  const earlyLogo = chosenEarly(occGroup.querySelectorAll("input"))?.value === "logo"; // „Logo“ angeklickt, bevor das Skript lud
  occRadio((earlyOccasion ?? ordered[0]).id).checked = true;
  let occasion = earlyOccasion ?? ordered[0], job = 0, text = "", style = "print", tour = false;
  // 08.12.2026: Anlass „Logo“ = Logo-Schaufenster (logo-showcase.mjs, erst bei Bedarf geladen). Ein eigenes Logo wird nicht
  // mehr umgerechnet; es hängt als Datei an der Anfrage (logo-inquiry.mjs) und ist im Schaufenster wie im Feld „Euer Logo“
  // dasselbe. sc: das Modul; scFilter: gewählter Filter; scList: die Logos des Filters in der Reihenfolge des Himmels
  let logoMode = false, sc = null, scFilter = "all", scList = [];
  const showcaseModule = () => (sc ??= import("./logo-showcase.mjs").catch((error) => { sc = null; throw error; }));
  // Regler mit Knick: der Wert ist die Position 0..SLIDER_STEPS auf der Spur, die Drohnenzahl rechnet preview-slider.mjs
  const slider = $("#cfg-drones"), SLIDER_STEPS = Number(slider.max) || 1000;
  const sliderDrones = () => sliderToDrones(Number(slider.value) / SLIDER_STEPS);
  // vor dem Laden schon gezogen: diese Zahl gilt; sonst die Startzahl aus dem HTML
  let drones = slider.value !== slider.defaultValue ? sliderDrones() : Number(slider.getAttribute("aria-valuenow")) || sliderDrones();
  const section = form.closest(".cfg");
  /** Ältere Links mit ?paket=…: die Adresse verliert den Paketnamen, sobald die Drohnenzahl gesetzt ist. */
  function dropPackageParam() {
    const url = new URL(location.href); if (!url.searchParams.has("paket")) return;
    url.searchParams.delete("paket"); history.replaceState(history.state, "", url);
  }
  // the visitor's own text joins the show as its finale (round 11); one version per package like every motif
  const CAPTIONS = { SPARK: message('showConfigurator.yourTextInTheSky'), HORIZON: message('showConfigurator.lightWritesYourText'), ODYSSEY: message('showconfigurator.yourText') };
  const textMotif = (s) => ({ id: `text-${s}`, label: message('showconfigurator.yourText'), tiers: Object.fromEntries(Object.entries(CAPTIONS).map(([k, caption]) => [k, { build: `text${k}`, caption, value: text, style: s, occasion: occasion.id }])) });
  const motifs = () => (text ? [...occasion.motifs, textMotif(style)] : occasion.motifs);
  const STYLE_LABEL = { script: message('showconfigurator.handwriting'), print: message('showconfigurator.printLettering'), initials: message('showconfigurator.initials') };
  const isText = (seg) => seg === occasion.motifs.length || seg >= TOUR_SEGMENT;
  // ---------- Runde 24: Drohnenbedarf des eigenen Textes (wie im FlyingStars-Katalog) ----------
  // Zehn Drohnen je Zeichen, Leerzeichen zählen nicht (chars() in text-formation.js), auf Zehner gerundet, mindestens der
  // Einstieg des Reglers. Das ist die Vorab-Regel des Katalogs, keine Lesbarkeitsgarantie: Die Schrift selbst plant mit
  // genau den gewählten Drohnen und wechselt ab 30 je Zeichen zum Umriss. Obergrenze: das Feld nimmt 24 Zeichen, das
  // sind höchstens 240 Drohnen und damit immer im Regler (bis 600); ein unbegrenzter Regler entsteht so nie.
  const PER_CHAR = 10, textInput = $("#cfg-text"), budget = $("#cfg-text-budget");
  const textNeed = (value) => (value ? Math.max(DRONES_MIN, Math.ceil((chars(value) * PER_CHAR) / 10) * 10) : 0);
  let textNote = ""; // "raised": die Zahl wurde für den Text angehoben; "holds": ein Absenken unter den Bedarf wurde gehalten
  function drawBudget() {
    if (!budget) return;
    const used = chars(text), max = Math.min(Number(textInput.maxLength) || 24, Math.floor(drones / PER_CHAR));
    budget.hidden = !text;
    if (!text) { budget.textContent = ""; return; }
    const line = message('showConfigurator.textBudget', { used, max, drones });
    const note = textNote === "raised" ? message('showConfigurator.textRaised', { used, need: textNeed(text) }) : textNote === "holds" ? message('showConfigurator.textHolds', { need: textNeed(text) }) : "";
    budget.textContent = note ? `${line} · ${note}` : line;
  }
  /** The text style the stage shows is marked in the picker (Text-Durchlauf), without changing the chosen one. */
  const showStyle = (s) => { const r = form.querySelector(`[name=textstyle][value="${s}"]`); if (r && !r.checked) r.checked = true; };

  const pkgName = () => packageForDrones(drones);
  // same spacing between drones: the picture's area grows with the drone count up to ODYSSEY's 300, above that the
  // picture keeps the stage's size and gets denser
  const size = () => logoMode ? 1 : Math.min(1, Math.sqrt(drones / SHOW_PACKAGES.ODYSSEY.base));
  const cache = new Map();
  // Eine Runde hält je nach Drohnenzahl 10 bis 40 MB; die letzten drei reichen fürs Zurückschalten.
  const CACHE_MAX = 3;
  const memo = (key, make) => {
    let entry = cache.get(key);
    if (entry) cache.delete(key); // zuletzt benutzt = zuletzt verdrängt
    else {
      entry = make();
      entry.catch(() => { if (cache.get(key) === entry) cache.delete(key); });
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
    }
    cache.set(key, entry);
    return entry;
  };
  // Fertige Motive derselben Drohnenzahl: ein neuer Text baut nur den Text, nicht den Anlass neu.
  let built = { base: "", segments: null, made: null }; // made: Bilder der neuen Motive für die Minis (Segment → Bilder)
  const segmentsOf = (base) => {
    if (built.base !== base) built = { base, segments: new Map(), made: new Map() };
    for (const key of built.segments.keys()) if (key.includes("|text-") && !key.includes(`|${text}|`)) built.segments.delete(key);
    return built.segments;
  };
  // Die Runde, die gerade gebraucht wird. Ältere Aufbauten hören auf; ihr erstes Motiv (part) bleibt für dieselbe Runde.
  let wanted = { key: "", part: null, show: null };
  /** Ein Logo des Schaufensters als Bild der Show: Lichtlauf wie früher bei Logos, eigene Drohnenzahl (Lichtgröße), dunkle
   * Reserve bis zur größten Zahl der Runde, damit beim Wechsel keine Drohnen ins Bild fliegen oder es verlassen. Platzierung
   * wie im Logo-Modus bisher: ganz in der freien Bühne, mittig (logo-stage.mjs). Kein Weg durch die Wolke: das nächste Logo
   * formt sich direkt aus dem vorigen. */
  // Bei BASE_RATE = 2 entspricht hold = 6 etwa 3 s realem Stand + ~1 s Flug (~4 s je Logo bei 1×).
  const SHOWCASE_HOLD = 6;
  function showcaseBeat(logo, k, total) {
    const lit = sc_decode(logo), r = stage.getBoundingClientRect(), pr = player.getBoundingClientRect();
    const coverTop = pr.height ? Math.max(0, pr.top - r.top) : null;
    // Runde 8 (Marc, 14.12.2026): PUMA vollführt denselben geriggten Sprung wie im Teaser (puma-jump.mjs);
    // Reserve-Drohnen bleiben dunkel, alle anderen Showcase-Logos unverändert statisch.
    const motion = sc_motion ? sc_motion(logo.id, lit) : null;
    const reserve = Array.from({ length: Math.max(0, total - lit.length) }, (_, i) => { const q = lit[(i * 7) % lit.length]; return [q[0], q[1], -0.45 - 0.04 * (i % 3), 0, 0, 0]; });
    const n = lit.length;
    return {
      pts: [...lit, ...reserve], caption: message('logoShowcase.caption', { name: logo.label, n: logo.n }), motif: logo.id,
      hold: motion ? motion.hold : SHOWCASE_HOLD,
      segment: k, logo: true, showcase: logo, run: true, runLight: TEMPO.logoRun, drones: Math.max(n, 100),
      live: motion
        ? (p, j, t, o) => { if (j >= n) { o[3] = 0; return; } motion.live(p, j, t, o); }
        : (_, j, __, o) => { if (j >= n) o[3] = 0; },
      ...logoFrame(motion ? motion.fitPts : lit, { W: r.width, H: r.height, coverTop }),
    };
  }
  const draftParam = (new URLSearchParams(location.search).get("entwurf") ?? "").trim().toLowerCase();
  let sc_decode = null, sc_motion = null;
  let draftPendingJump = draftParam && draftParam !== "alle" && draftParam !== "all" && draftParam !== "1" ? draftParam : "";
  /** Logo-Modus: die Logos des gewählten Filters als eine Runde, die sich wiederholt. */
  async function showcaseShow() {
    const mod = await showcaseModule(), all = await mod.loadShowcase(undefined, draftParam);
    sc_decode = mod.decodeLogo;
    sc_motion = mod.showcaseLogoMotion;
    scList = mod.filterShowcase(all, scFilter);
    drawShowcaseChips(scList, mod);
    if (!scList.length) return null;
    const total = Math.max(...scList.map((l) => l.n));
    return { beats: scList.map((l, k) => showcaseBeat(l, k, total)), loopTo: 0 };
  }
  /** Die Auswahl, wie sie jetzt eingestellt ist; round() baut sie auch dann noch, wenn die Regler schon weiter sind.
   * at: Segment, das zuerst stehen soll; onPart bekommt es als eigene kleine Szene, bevor die ganze Runde fertig ist. */
  const selection = () => {
    const showDrones = drones, showOccasion = occasion, textStyle = text ? style : null, filter = scFilter;
    // warmweiß ohne Paketfarbe (keine Pakete mehr im Konfigurator)
    const tint = null;
    const order = lead.map((m) => occasion.motifs.indexOf(m)); // frisch freigeschaltet: eröffnet die Runde
    const p = pkgName(), base = `${occasion.id}|${p}|${showDrones}`, withTour = Boolean(tour && text), key = `${base}|${text}|${style}|${withTour}|${order}`;
    const list = motifs(), tourList = withTour ? TOUR_STYLES.map(textMotif) : null;
    const compose = (main, tourSeq) => composeShow({
      main, tour: tourSeq, textStyle, textSegment: showOccasion.motifs.length,
      tourCaption: (caption, s) => message('configurator.captionStyle', { caption, style: STYLE_LABEL[s] }),
    });
    const round = (at, onPart) => {
      if (wanted.key !== key) wanted = { key, part: null, show: null };
      wanted.show = onPart;
      if (wanted.part) onPart(wanted.part);
      const stale = () => wanted.key !== key, segments = segmentsOf(base), made = selected.made = built.made;
      const onMotif = (beats, s) => { if (!unseen.has(s) || made.has(s)) return; made.set(s, beats); if (onStage?.made === made) drawMinis(); };
      const part = (scene) => { if (stale()) return; wanted.part = scene; wanted.show?.(scene); };
      const options = { continuousPlayback: true, stale, segments, lead: order };
      // Ohne loopTo bleibt ein Teil auf seinem letzten Bild stehen, bis die Runde ihn übernimmt.
      // Der Text-Durchlauf steht vorn und kommt zuerst; sonst zuerst das Motiv, auf dem die Bühne landet.
      const inTour = withTour && at !== null && at >= TOUR_SEGMENT;
      return memo(`show|${key}`, async () => {
        const [main, tourSeq] = await Promise.all([
          buildSequence(list, p, showDrones, tint, showOccasion.id, { ...options, onMotif, first: at !== null && at >= TOUR_SEGMENT ? showOccasion.motifs.length : at, onFirst: inTour ? null : (beats) => part({ beats: compose({ beats }, null).beats }) }),
          withTour ? buildSequence(tourList, p, showDrones, tint, showOccasion.id, { ...options, lead: [], first: inTour ? at - TOUR_SEGMENT : null, onFirst: inTour ? (beats) => part({ beats: compose({ beats: [] }, { beats }).beats }) : null }) : null,
        ]);
        return compose(main, tourSeq);
      });
    };
    // queue: die Motive der Minis in Spielreihenfolge
    const rest = showOccasion.motifs.map((m, s) => s).filter((s) => !order.includes(s) && canPlay(showOccasion.motifs[s], p, showDrones));
    const selected = { drones, pkg: p, size: size(), round, occasion: showOccasion, made: new Map(), queue: () => [...order, ...rest].filter((s) => unseen.has(s)) };
    if (!logoMode) return selected;
    return Object.assign(selected, { queue: () => [], showcase: true, round: async (at, onPart) => {
      wanted = { key: "", part: null, show: null };
      return await memo(`showcase|${filter}`, () => showcaseShow()) ?? round(at, onPart);
    } });
  };

  /** Minis der noch nicht gespielten neuen Motive, passend zur Auswahl auf der Bühne (nicht zum Regler, der schon weiter sein kann). */
  const drawMinis = () => { if (onStage) minis.draw(onStage.occasion, onStage.queue(), onStage.made, segment); };

  /** Bringt eine Auswahl auf die Bühne: erst das Motiv `at`, dann die ganze Runde. failed: Rückweg nach einem Ladefehler. */
  async function perform(selected, at, { id, cloud = false, failed = false }) {
    const show = (scene) => {
      $("#cfg-error").hidden = !failed;
      current = scene; onStage = selected; landed = { pkg: selected.pkg, drones: selected.drones };
      if (!failed && at === pending) pending = null; // zieht der Regler schon weiter, bleibt sein neueres Ziel stehen
      // the picture to land on: that segment; a motif this package does not have → the next one it has (round the
      // loop); a text picture of the run-through that is gone → the text finale; otherwise the start of the round
      const land = (test) => scene.beats.findIndex((b) => test(b.segment ?? 0) && !b.interlude);
      let k = at === null ? -1 : land((s) => s === at);
      if (k < 0 && at !== null && at >= TOUR_SEGMENT) k = land((s) => s === occasion.motifs.length);
      if (k < 0 && at !== null && at >= 0 && at < TOUR_SEGMENT) k = land((s) => s > at && s < TOUR_SEGMENT);
      if (k < 0) k = partial ? 0 : scene.loopTo;
      // the first picture of the page stands already, like a show that is already in the sky
      // Runde 10 (Marc 20.11.2026: „doch keine gute Idee, am Anfang die lebendige Wolke zu zeigen … direkt mit dem ersten
      // Motiv reinstarten“): der Einstieg über die Wolke aus Runde 9 ist wieder raus, das erste Motiv steht sofort
      const n = selected.showcase ? Math.max(...scene.beats.map((b) => b.drones ?? 0), selected.drones) : selected.drones;
      swapping = true;
      try { field.show(scene, n, selected.size, { instant: first, reveal: first, at: k, cloud }); } finally { swapping = false; }
      first = false;
    };
    const round = await selected.round(at, (part) => {
      if (id !== job || (partial && current === part)) return;
      partial = true;
      show(part);
    });
    if (id !== job) return;
    const jump = roundReady(), start = current?.beats[0];
    whole = selected;
    // steht das erste Motiv dieser Runde schon, geht es ohne Sprung in ihr auf
    const offset = start && field.isShowing(wanted.part) ? round.beats.findIndex((b) => b.segment === start.segment && !b.interlude) : -1;
    if (offset >= 0) { current = round; field.adopt(round, offset); } else show(round);
    wanted.part = null;
    // eine Runde aus dem Speicher baut nichts neu: ihre Bilder liefern die Minis
    for (const s of selected.queue()) if (!selected.made.has(s)) { const own = round.beats.filter((b) => b.segment === s && !b.interlude); if (own.length) selected.made.set(s, own); }
    drawTrack(field.timeline()); drawMinis();
    if (keyboardFocus(track)) showTip(field.beat());
    jump?.();
  }

  /** keep: stay on the motif on stage (package or drone switch); otherwise start the occasion's show from its first
   * picture (the logo, if there is one). to: a segment to land on. cloud: reach it through the living cloud. */
  async function render(keep, to, { cloud = false } = {}) {
    if (pending !== null) { to = pending; cloud = true; } // neu freigeschaltet: bleibt das Ziel, bis die Bühne wirklich dort ist
    const id = ++job, at = to ?? (keep ? segment : null);
    queued = null; player.removeAttribute("aria-busy"); // ein wartender Sprung galt der vorigen Auswahl
    const selected = selection(), before = onStage, goal = pending;
    try { await perform(selected, at, { id, cloud }); } catch {
      if (id !== job) return;
      $("#cfg-error").hidden = false;
      if (!partial) return; // die Bühne zeigt noch die vorige Runde
      // Das erste Motiv stand schon, ein späteres fehlt: zurück zur vorigen Auswahl, notfalls zur letzten vollständigen.
      roundReady(); pending = goal;
      for (const old of [before, whole]) {
        if (!old) continue;
        try { await perform(old, segment, { id, failed: true }); return; } catch { if (id !== job) return; roundReady(); }
      }
    }
  }

  let building = 0;
  let countEl = null, priceEl = null;
  function drawPrice() {
    // Preismodell 2027: große Drohnenzahl (zählt weich), darunter der Ab-Preis; dieselben Werte in der Leiste am Handy
    const price = fromPrice(drones), amount = eur(price);
    const pos = Math.round(dronesToSlider(drones) * SLIDER_STEPS);
    if (Number(slider.value) !== pos) slider.value = String(pos);
    slider.style.setProperty("--fill", `${(dronesToSlider(drones) * 100).toFixed(2)}%`);
    slider.setAttribute("aria-valuenow", String(drones));
    slider.setAttribute("aria-valuetext", message('showConfigurator.valueDronesValue', { v0: num(drones), v1: amount }));
    const droneCountNode = $("#cfg-dronecount");
    if (droneCountNode) droneCountNode.dataset.n = String(drones);
    (countEl ??= counter(droneCountNode, { format: num }))(drones);
    (priceEl ??= counter($("#cfg-price"), { format: eur }))(price);
    // feste Leiste und dieselbe Leiste im Fluss an der Stelle des Knopfs (Runde 5): beide Kopien
    for (const el of section.querySelectorAll("[data-bar-pkg]")) el.textContent = `${num(drones)} ${message('configuratorteaser.drones')}`;
    for (const el of section.querySelectorAll("[data-bar-price]")) el.textContent = amount;
    // Runde 4 (Marc, 13.12.2026): das Formular übernimmt Anlass und Drohnenzahl als eigene Felder (Stufe, Extras, Datum und
    // Feedbackschleifen über den gemeinsamen Zustand, das Logo als Anhang); das Nachrichtenfeld bleibt leer für eigene
    // Worte. Früher kam hier eine Zusammenfassung (`show`) mit, die nach einer Änderung der Zahl im Formular veraltet war.
    const inquiry = inquiryHref({drohnen:drones,anlass:occasion.anlass},locale,'/drohnenshow-preise/#anfrage');
    $("#cfg-cta").href = inquiry; $("#cfg-bar-cta").href = inquiry;
    // Logo-Schaufenster: „Show mit Logo anfragen“ fragt eine Firmenshow an, mit der eingestellten Zahl und dem Logo
    $("#cfg-sc-cta").href = inquiryHref({drohnen:drones,anlass:"unternehmen"},locale,'/drohnenshow-preise/#anfrage');
    ladder.draw(occasion, drones);
    drawBudget();
  }
  function update(keep, to, { delay = 0, cloud = false } = {}) {
    drawPrice();
    // while the slider moves, the picture follows once it rests for a moment (every drone count is its own formation)
    clearTimeout(building);
    if (delay) building = setTimeout(() => render(keep, to, { cloud }), delay); else render(keep, to, { cloud });
  }

  // ---------- Freischalten (dreizehnte, erweitert in der vierzehnten Fassung) ----------
  const toast = $("#cfg-toast");
  let toastTimer = 0;
  /** A short note on the stage; it fades by itself and is read out once (role=status). Fünfzehnte Fassung: the names of
   * the motifs stand apart (in the FlyingStars gradient), the text read out stays the same sentence. Runde 10: the unlock
   * note is only the count („2 neue Motive freigeschaltet“) and stands whole in the gradient. */
  function showToast(note) {
    clearTimeout(toastTimer);
    const cut = note.indexOf(": "), lead = document.createElement("span"), names = document.createElement("b");
    lead.textContent = cut < 0 ? "" : note.slice(0, cut + 2); names.textContent = cut < 0 ? note : note.slice(cut + 2);
    toast.replaceChildren(lead, names);
    toast.classList.remove("is-on"); void toast.offsetWidth; toast.classList.add("is-on");
    toastTimer = setTimeout(() => { toast.classList.remove("is-on"); toastTimer = setTimeout(() => { toast.textContent = ""; }, 700); }, 3400);
  }
  // Freischalten: neue Motive laufen zuerst, das mit der höchsten Schwelle vorn (freshFirst), danach die übrige Show.
  let lead = []; // die zuletzt freigeschalteten Motive in Spielreihenfolge; sie eröffnen jede Runde
  let pending = null; // Segment, zu dem die Bühne noch fliegen muss; erst gelöscht, wenn sie dort ist
  let landed = null; // { pkg, drones } der Show auf der Bühne: dagegen gilt ein Motiv als neu
  let gesture = null; // während der Regler gezogen wird: Stand beim Anfassen, damit der ganze Zug als eine Erhöhung zählt
  let announced = new Set();
  const clearUnlocks = () => { lead = []; pending = null; announced = new Set(); };

  /** A new drone count (slider, package button, link). Crossing a package's range switches the package. Motifs that
   * play now and did not before (a threshold crossed, or a package that has more of them; only when the count grows)
   * are announced together, and the stage flies through the cloud to the first of them; otherwise it stays on its
   * motif, or goes back to the logo if there is one (Marc: „Bei neuer Drohnenzahl zurück zum Logo“). */
  function setDrones(n, { delay = 0, up = false, emit = true } = {}) {
    const before = { pkg: pkgName(), drones }, need = textNeed(text);
    // auf den Reglerschritt: Ziehen nimmt die nächste Zahl, eine Mindestzahl (Motivschwelle) die nächsthöhere
    n = up ? atLeast(n) : clampDrones(n);
    // mit eigenem Text nie unter seinen Bedarf (Regler, Link); der Hinweis am Text sagt, warum
    if (need && n < need) { textNote = "holds"; n = atLeast(need); } else if (n !== drones) textNote = ""; // dieselbe Zahl (change nach input) behält den Hinweis
    if (n !== drones) dropPackageParam();
    drones = n;
    if (emit && drones !== before.drones) updateShowState({ drones }, "configurator");
    // only more drones unlock: going down to a smaller version can bring back its simpler motifs, that is no news
    const after = { pkg: pkgName(), drones }, base = gesture ?? landed ?? before;
    const fresh = drones > base.drones ? freshFirst(freshMotifs(occasion.motifs, base, after), unlockedFrom) : [];
    const now = fresh.filter((m) => !announced.has(m)), was = lead[0];
    announced = new Set(fresh);
    lead = fresh.length ? fresh : (gesture?.lead ?? lead).filter((m) => canPlay(m, after.pkg, after.drones));
    if (fresh.length && (fresh[0] !== was || now.includes(fresh[0]))) pending = occasion.motifs.indexOf(fresh[0]);
    else if (pending !== null && !canPlay(occasion.motifs[pending], after.pkg, after.drones)) pending = null;
    if (drones > before.drones) announceUnlocks(now, fresh);
    update(true, undefined, { delay });
  }

  /** Neu freigeschaltete Motive: Hinweis (note: die Liste im Hinweis) und bunte Markierung in der Spur, bis sie gespielt
   * sind. Ein Weg für Regler und Art (Marc, Runde 4: beim Wechsel 3D → 3D+ stand der Hinweis, die Spur blieb grau). Im
   * Anlass „Euer Logo“ gibt es keine Motive. */
  function announceUnlocks(now, note = now) {
    if (!now.length || logoMode) return;
    showToast(unlockNote(note));
    for (const m of now) unseen.add(occasion.motifs.indexOf(m));
  }

  // only the untouched first view of the page appears already formed; a choice made before it loaded plays normally
  for (const type of ["input", "click"]) form.addEventListener(type, () => { first = false; }, { capture: true });
  form.addEventListener("submit", (e) => e.preventDefault());
  slider.addEventListener("pointerdown", () => { gesture = { ...(landed ?? { pkg: pkgName(), drones }), lead }; announced = new Set(); });
  addEventListener("pointerup", () => { gesture = null; }); addEventListener("pointercancel", () => { gesture = null; });
  slider.addEventListener("input", () => setDrones(sliderDrones(), { delay: 180 }));
  // Pfeiltasten gehen genau einen Schritt (10 Drohnen) weiter, Bild-Tasten 100, Pos1/Ende an die Ränder; die native
  // Schrittweite liefe über die Positionen der geknickten Spur und wäre ungleichmäßig
  const STEP_KEYS = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };
  slider.addEventListener("keydown", (e) => {
    const k = STEP_KEYS[e.key];
    if (!k && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault(); first = false;
    setDrones(e.key === "Home" ? DRONES_MIN : e.key === "End" ? DRONES_MAX : drones + k * DRONES_STEP);
  });
  // Loslassen (change) nach dem letzten input: dieselbe Zahl baut die Show nicht noch einmal, sonst fiele die Bühne vom
  // neuen Motiv auf das alte zurück. Die kurze Wartezeit des Ziehens läuft zu Ende.
  slider.addEventListener("change", () => { if (sliderDrones() !== drones || !$("#cfg-error").hidden) setDrones(sliderDrones()); });
  // a new occasion is reached through the living cloud (Marc: „beim Wechsel des Anlasses immer“)
  occGroup.addEventListener("change", () => {
    // Runde 27: „Euer Logo“ ist der Logo-Modus; der Anlass davor bleibt für Zusammenfassung und Rückweg
    if (occValue() === "logo") { enterLogoMode(); return; }
    const next = OCCASIONS.find((o) => o.id === occValue()), was = logoMode;
    logoMode = false; drawLogoMode();
    if (was) { field.setPaused(false); setPlay(false); } // zurück zur Show: sie läuft, auch wenn das Schaufenster angehalten war
    if (!next || (next === occasion && !was)) return;
    occasion = next; tour = false; setRealLogo(null); clearUnlocks(); unseen.clear();
    update(false, undefined, { cloud: true });
  });
  const warm = (group, load) => {
    for (const type of ["pointerover", "focusin", "touchstart"]) group.addEventListener(type, (event) => {
      const input = event.target.closest("label")?.querySelector("input");
      if (!input || (type === "pointerover" && input.closest("label").contains(event.relatedTarget))) return;
      load(input.value)?.catch(() => {});
    }, { passive: true });
  };
  warm(occGroup, (value) => {
    if (value === "logo") return logoMode ? null : showcaseModule().then((mod) => mod.loadShowcase(undefined, draftParam));
    const next = OCCASIONS.find((o) => o.id === value);
    if (next && (next !== occasion || logoMode)) return preloadScenes(next.motifs, pkgName(), drones);
  });
  // Ein erneut gewähltes Radio löst kein change aus. Nach einem Ladefehler darf es noch einmal versuchen.
  for (const group of [occGroup]) group.addEventListener("click", (event) => {
    if ($("#cfg-error").hidden || !event.target.matches("input:checked")) return;
    const selected = logoMode ? "logo" : occasion.id;
    if (event.target.value === selected) update(false, undefined, { cloud: true });
  });
  // deep links (?anlass=hochzeit&paket=ODYSSEY&drohnen=400&motiv=lotus): open the configurator on a motif, e.g. to send it on
  // Runde 9 (c): ein Motiv-Link ohne ?anlass öffnet den Anlass, der das Motiv führt
  // 15.12.2026: der Logo-Modus ist entfallen, die echten Logos spielen unter „Unternehmen“; alte Logo-Links landen dort
  const oldLogoLink = new URLSearchParams(location.search).get("anlass") === "logo" || new URLSearchParams(location.search).get("mode") === "logo" || location.hash === "#logo-showcase";
  const params = new URLSearchParams(location.search), linked = (oldLogoLink ? OCCASIONS.find((o) => o.id === "launch") : null) ?? OCCASIONS.find((o) => o.id === params.get("anlass")) ?? (params.get("motiv") && !occasion.motifs.some((m) => m.id === params.get("motiv")) ? occasionOfMotif(OCCASIONS, params.get("motiv")) : null);
  if (linked) { occasion = linked; occRadio(linked.id).checked = true; }
  // ältere Links: ?paket=SPARK|HORIZON|ODYSSEY → Drohnenzahl des Pakets (100/200/300), ?art=2d|3d|story → Einstieg der Art;
  // ?drohnen=N gewinnt. Ohne Adress-Parameter greift der gemeinsame Seiten-Zustand (show-state.mjs).
  const savedState = loadShowState();
  const linkedPkg = dronesForPackage(params.get("paket"));
  const linkedArt = { "2d": "SPARK", "3d": "HORIZON", story: "ODYSSEY" }[params.get("art") ?? ""];
  if (linkedPkg) drones = linkedPkg; else if (linkedArt) drones = dronesForPackage(linkedArt);
  else if (!params.get("drohnen") && slider.value === slider.defaultValue && savedState.drones !== null) drones = clampDrones(savedState.drones);
  if (params.get("drohnen")) drones = clampDrones(Number(params.get("drohnen")));
  if (linkedPkg) dropPackageParam();
  let linkedMotif = occasion.motifs.findIndex((m) => m.id === params.get("motiv"));
  // ein verlinktes Motiv, das in der Fassung dieser Drohnenzahl nicht spielt: die nächste Fassung, in der es spielt, mit
  // ihrer Einstiegszahl (größere Fassung) bzw. ihrer Einstiegszahl, wenn nur eine kleinere es führt
  if (linkedMotif >= 0) {
    const m = occasion.motifs[linkedMotif], art = artOfPackage(pkgName()), to = artForMotif(m, art);
    if (to && to !== art) {
      const pkg = ART_TIER[to], range = DRONE_RANGES[pkg];
      drones = drones < range.min ? range.min : Math.min(drones, range.max);
      const own = occasion.motifs.findIndex((x) => x.of === m.id && x.tiers[pkg]);
      if (own >= 0) linkedMotif = own;
    }
  }
  if (linkedMotif >= 0) first = false; // a linked motif plays from its first act
  // a link to a motif that needs more drones opens it with enough drones (dreizehnte Fassung)
  const need = linkedMotif >= 0 ? minDronesOf(occasion.motifs[linkedMotif].tiers[pkgName()]) : 0;
  if (need && drones < need) drones = atLeast(need);

  // ---------- Eigener Text: einmal durch alle drei Schriften, dann weiter mit den Motiven ----------
  let typing = 0;
  const styles = $("#cfg-styles");
  const showText = () => {
    const next = textInput.value.trim();
    if (next === text) return;
    const was = segment;
    text = next; styles.hidden = !text; tour = Boolean(text);
    // Runde 24: braucht der Text mehr Drohnen als gewählt, steigt die Drohnenzahl (und damit Paket und Preis) sichtbar mit
    const need = textNeed(text);
    textNote = need > drones ? "raised" : "";
    if (need > drones) { drones = atLeast(need); clearUnlocks(); updateShowState({ drones }, "configurator"); }
    update(true, text ? TOUR_SEGMENT : isText(was) ? 0 : was);
  };
  // Runde 10b: das X im Feld erscheint, sobald etwas drinsteht; ein Klick leert das Feld und wirkt sofort wie ein leeres Feld
  // (kein Warten auf die Tipp-Pause), der Fokus bleibt im Feld
  const clearText = $("#cfg-text-clear"), syncClear = () => { clearText.hidden = !textInput.value; };
  textInput.addEventListener("input", syncClear);
  clearText.addEventListener("click", () => { textInput.value = ""; syncClear(); clearTimeout(typing); showText(); textInput.focus(); });
  syncClear();
  textInput.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(showText, 450); });
  textInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(typing); showText(); } });
  // choosing a style ends the run-through: the stage shows the text finale in that style. click, not change: the style
  // marked because it is on stage (or the chosen one) shows the finale too (arrow keys in the group fire click as well)
  form.querySelectorAll("[name=textstyle]").forEach((r) => r.addEventListener("click", () => { style = r.value; tour = false; update(true, occasion.motifs.length); }));

  // ---------- Eigenes Logo: nur im Logo-Schaufenster als Datei an die Anfrage (12.12.2026) ----------
  // Im normalen Konfigurator gibt es kein „Euer Logo hochladen“ mehr; Logos haben ihren eigenen Bereich „Euer Logo“.
  const scFile = $("#cfg-sc-file"), scDrop = $("#cfg-sc-drop"), scAttached = $("#cfg-sc-attached"), scStatus = $("#cfg-sc-status");
  let thumbURL = null, attaching = null;
  function drawAttachment() {
    const chosen = getLogoInquiry()?.original ?? null;
    if (scAttached) scAttached.hidden = !chosen;
    if (scDrop) scDrop.hidden = Boolean(chosen);
    if (thumbURL) URL.revokeObjectURL(thumbURL);
    thumbURL = chosen ? URL.createObjectURL(chosen) : null;
    if (chosen) { const thumb = $("#cfg-sc-thumb"), fn = $("#cfg-sc-filename"); if (thumb) thumb.src = thumbURL; if (fn) fn.textContent = chosen.name; }
    drawPrice();
  }
  const showStatus = (text) => { if (scStatus) scStatus.textContent = text; };
  function takeFile(f) {
    if (!f) return null;
    if (!/^image\/(svg\+xml|png|jpeg|webp)$/.test(f.type)) { showStatus(message('showConfigurator.pleaseChooseAnSvgPngOrJpg')); return null; }
    showStatus("");
    attaching = attachLogoFile(f, drones, artOfPackage(pkgName())).catch(() => showStatus(message("logoInquiry.invalid"))).finally(() => { attaching = null; });
    first = false;
    return attaching;
  }
  function dropLogo() { clearLogoInquiry(); showStatus(""); if (scFile) scFile.value = ""; }
  window.addEventListener("flyingstars:logo-inquiry", drawAttachment);
  void logoInquiryReady.then(drawAttachment);
  $("#cfg-sc-remove")?.addEventListener("click", () => { dropLogo(); scFile?.focus(); });
  scFile?.addEventListener("change", () => { takeFile(scFile.files?.[0]); scFile.value = ""; });
  // Wer aus dem Konfigurator anfragt, bekommt im Formular keinen Hinweis auf den Konfigurator (unsure-hint.ts, UNSURE_KEY);
  // seit Runde 4 trägt die Adresse dafür keine Zusammenfassung mehr, der Klick merkt es sich für diese Sitzung
  for (const id of ["#cfg-cta", "#cfg-bar-cta", "#cfg-sc-cta"]) $(id)?.addEventListener("click", () => { try { sessionStorage.setItem("flyingstars:formular-unsicher", "skip"); } catch { /* privat */ } });
  $("#cfg-sc-cta")?.addEventListener("click", async (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (!attaching) return;
    e.preventDefault();
    const href = e.currentTarget.href;
    await attaching;
    location.assign(href);
  });
  const hasFiles = (e) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
  const onDropZone = (e) => Boolean(logoMode && ((scDrop && scDrop.contains(e.target)) || (scAttached && scAttached.contains(e.target))));
  let dragDepth = 0;
  const endDrag = () => { dragDepth = 0; scDrop?.classList.remove("is-drag"); };
  document.addEventListener("dragenter", (e) => { if (!hasFiles(e) || !logoMode) return; dragDepth++; });
  document.addEventListener("dragleave", (e) => { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) endDrag(); });
  document.addEventListener("dragover", (e) => {
    if (!hasFiles(e) || !logoMode) return;
    e.preventDefault();
    const ok = onDropZone(e); e.dataTransfer.dropEffect = ok ? "copy" : "none";
    scDrop?.classList.toggle("is-drag", Boolean(scDrop && scDrop.contains(e.target)));
  });
  document.addEventListener("drop", (e) => {
    if (!hasFiles(e) || !logoMode) return;
    e.preventDefault(); endDrag();
    if (onDropZone(e)) takeFile(e.dataTransfer.files?.[0]);
  });

  // ---------- Logo-Schaufenster (08.12.2026) ----------
  // Der Himmel zeigt die Logos des Filters der Reihe nach (ein Bild je Logo, rund 4 s, show-field.js wechselt selbst). Ein
  // Klick auf einen Namen springt dorthin und hält an; Abspielen läuft von dort weiter. Reduzierte Bewegung oder die globale
  // Pause der Seite halten den Durchlauf an (show-field.js), Vor/Zurück und Namen funktionieren weiter.
  const back = $("#cfg-back"), showcase = $("#cfg-showcase"), scChips = $("#cfg-sc-chips"), scPlay = $("#cfg-sc-play");
  let chipsFor = null, scShown = null, scCount = null;
  const BADGE = (kind) => (kind === "city" ? message('logoShowcase.badge.city') : kind === "brand" ? message('logoShowcase.badge.brand') : kind === "catalog" ? message('logoShowcase.badge.catalog') : message('logoShowcase.badge.real'));
  /** Überschrift je Herkunftsgruppe (logo-showcase.mjs: showcaseGroup); wörtliche Schlüssel für das Wörterbuch. */
  const GROUP_HEADING = (group) => (group === "real" ? message('logoShowcase.divider.real') : group === "city" ? message('logoShowcase.divider.examples') : message('logoShowcase.divider.brands'));
  /** Namen zum Anspringen in der aktuellen Filterreihenfolge, nach Herkunft getrennt, sobald mehr als eine Gruppe da ist. */
  function drawShowcaseChips(list, mod) {
    const key = `${scFilter}:${list.map((l) => l.id).join(",")}`;
    if (chipsFor !== key) {
      chipsFor = key;
      const sections = mod.showcaseSections(list), divided = sections.length > 1, nodes = [];
      sections.forEach(({ group, logos }, i) => {
        if (divided) {
          const sep = document.createElement("div");
          sep.className = i === 0 ? "cfg-sc-divider cfg-sc-divider--top" : "cfg-sc-divider";
          sep.dataset.group = group;
          sep.setAttribute("role", "separator");
          const label = document.createElement("span");
          label.textContent = GROUP_HEADING(group);
          sep.append(label);
          nodes.push(sep);
        }
        for (const l of logos) {
          const b = document.createElement("button");
          b.type = "button"; b.className = "cfg-sc-chip"; b.dataset.logo = l.id; b.dataset.group = group; b.textContent = l.label;
          b.setAttribute("aria-pressed", String(l.id === scShown));
          nodes.push(b);
        }
      });
      scChips.replaceChildren(...nodes);
    }
    sc_badge = mod.badgeKind;
  }
  let sc_badge = () => "real";
  /** Zahl, Name, Art, Position und gewählter Name für das Logo auf dem Himmel. */
  function drawShowcaseNow(k, logo) {
    if (!logoMode) return;
    scShown = logo.id; form.dataset.showcase = logo.id;
    $("#cfg-sc-label").textContent = logo.label;
    const badge = $("#cfg-sc-badge"), kind = sc_badge(logo);
    badge.hidden = false; badge.dataset.kind = kind; badge.textContent = BADGE(kind);
    const pos = $("#cfg-sc-pos");
    pos.textContent = `${k + 1} / ${scList.length}`;
    pos.setAttribute("aria-label", message('logoShowcase.position', { i: k + 1, n: scList.length }));
    for (const b of scChips.querySelectorAll("[data-logo]")) {
      const on = b.dataset.logo === logo.id;
      if ((b.getAttribute("aria-pressed") === "true") !== on) b.setAttribute("aria-pressed", String(on));
    }
    countTo(logo.n);
  }
  /** Die große Zahl zählt weich zur Drohnenzahl des neuen Logos (bei reduzierter Bewegung springt sie, count-to.js). */
  function countTo(n) { (scCount ??= counter($("#cfg-sc-n")))(n); }
  const scIndex = () => Math.max(0, scList.findIndex((l) => l.id === scShown));
  scChips.addEventListener("click", (e) => {
    const id = e.target.closest?.("[data-logo]")?.dataset.logo; if (!id) return;
    const k = scList.findIndex((l) => l.id === id); if (k < 0) return;
    field.setPaused(true); setPlay(true); field.goto(k);
  });
  $("#cfg-sc-prev").addEventListener("click", () => { if (scList.length) field.goto((scIndex() - 1 + scList.length) % scList.length); });
  $("#cfg-sc-next").addEventListener("click", () => { if (scList.length) field.goto((scIndex() + 1) % scList.length); });
  scPlay.addEventListener("click", togglePause);
  $("#cfg-sc-filters").addEventListener("change", (e) => {
    const next = e.target?.value; if (!next || next === scFilter) return;
    scFilter = next;
    // das Logo auf dem Himmel bleibt, wenn es zum Filter gehört; sonst beginnt der Filter mit seinem ersten Logo
    void showcaseModule().then(async (mod) => {
      const all = await mod.loadShowcase(undefined, draftParam), list = mod.filterShowcase(all, scFilter), k = list.findIndex((l) => l.id === scShown);
      // die Runde eines Filters kann aus dem Zwischenspeicher kommen; Liste und Namen gelten deshalb schon hier
      scList = list; drawShowcaseChips(scList, mod);
      update(false, k >= 0 ? k : 0);
    });
  });
  /** Anlass „Logo“: Schaufenster an, die Show-Bedienung tritt zurück; der Durchlauf beginnt beim ersten Logo des Filters. */
  function enterLogoMode() {
    logoMode = true; if (occRadio("logo")) occRadio("logo").checked = true;
    clearUnlocks(); field.setPaused(false); setPlay(false);
    drawLogoMode();
    update(false, 0, { cloud: true });
  }
  function drawLogoMode() {
    field.setMotionIndependent(false);
    section.classList.toggle("is-logomode", logoMode);
    back.hidden = !logoMode; showcase.hidden = !logoMode;
    if (!logoMode) { delete form.dataset.showcase; scShown = null; }
  }
  back.addEventListener("click", () => { occRadio(occasion.id).checked = true; occGroup.dispatchEvent(new Event("change", { bubbles: true })); occRadio(occasion.id).focus(); });

  // on phones the stage sticks on top and the price bar at the bottom: a focused field is scrolled between them
  // (scroll-margin in the CSS does it in Chromium; WebKit ignores it when focusing)
  const bar = $(".cfg-bar");
  // Runde 4b: bei offener Tastatur weicht die Bühne nach oben aus (configurator-keyboard.mjs); vor dem Nachscrollen unten
  // registriert, damit es schon weiß, dass die Bühne nicht mehr über dem Feld steht
  stageMakesWay(section, stage, form);
  form.addEventListener("focusin", (e) => {
    if (innerWidth > 1000) return;
    // after the browser's own focus scroll (WebKit scrolls a little later than the focus event)
    setTimeout(() => {
      // quer stehen Bühne und Bedienung nebeneinander: dann begrenzt nur die Kopfzeile nach oben (scroll-margin-top im CSS)
      const r = e.target.getBoundingClientRect(), s = stage.getBoundingClientRect(), above = !section.classList.contains("stage-away") && s.left < r.right && s.right > r.left;
      const top = above ? s.bottom + 12 : parseFloat(getComputedStyle(e.target).scrollMarginTop) || 0, bottom = (bar?.getBoundingClientRect().top ?? innerHeight) - 12;
      if (r.bottom > bottom) scrollBy({ top: r.bottom - bottom }); else if (r.top < top) scrollBy({ top: r.top - top });
    }, 120);
  });

  // Preisleiste am Handy (Runde 5, Marc 15.12.2026: „erst sticky, wenn der Haupt-Button aus dem Blick ist“): Sie steht im
  // Fluss an der Stelle des Knopfs (.cfg-sum-row). Ist diese Zeile ganz unter der klebenden Bühne bzw. über dem oberen Rand
  // verschwunden, kommt die feste Leiste unten herein (is-past); sobald die Zeile wieder auftaucht oder der Konfigurator
  // ganz aus dem Bild ist (is-near, wie bisher), geht sie. Die Zeile behält ihren Platz, es springt nichts. Am Desktop ist
  // die Zeile display: contents (keine Box): dann nie.
  const row = $(".cfg-sum-row"), nav = document.querySelector("header.nav");
  let near = false, frame = 0;
  const passed = () => {
    const r = row?.getBoundingClientRect();
    if (!r || !r.height) return false;
    const s = stage.getBoundingClientRect(), stacked = !section.classList.contains("stage-away") && s.left < r.right && s.right > r.left;
    const line = Math.max(0, nav?.getBoundingClientRect().bottom ?? 0, stacked ? s.bottom : 0);
    return r.bottom <= line;
  };
  const syncBar = () => { frame = 0; section.classList.toggle("is-past", near && passed()); };
  const queueBar = () => { if (!frame) frame = requestAnimationFrame(syncBar); };
  new IntersectionObserver(([entry]) => { near = entry.isIntersecting; section.classList.toggle("is-near", near); queueBar(); }).observe(section);
  addEventListener("scroll", () => { if (near) queueBar(); }, { passive: true });
  addEventListener("resize", queueBar);

  // Gemeinsamer Seiten-Zustand (show-state.mjs): Änderungen aus Paketwahl oder Kontaktformular übernehmen, ohne
  // größere Anfragen zurück auf das Regler-Maximum zu kappen.
  window.addEventListener("flyingstars:state-change", (e) => {
    if (e.detail?.source === "configurator") return;
    const n = Number(e.detail?.state?.drones);
    if (!Number.isFinite(n) || n < DRONES_MIN) return;
    const clamped = clampDrones(n);
    if (clamped === drones) return;
    first = false;
    setDrones(clamped, { up: false, emit: false, delay: e.detail?.source === "form" ? 120 : 0 });
  });

  // Links auf derselben Seite mit fester Drohnenzahl (data-cfg-drones, z. B. die Beispielzeilen der Preisseite): Zahl setzen,
  // ohne neu zu laden; vor dem Laden dieses Moduls führt der Link ganz normal zu ?drohnen=N#konfigurator
  document.addEventListener("click", (e) => {
    const link = e.target instanceof Element ? e.target.closest("a[data-cfg-drones]") : null;
    const n = Number(link?.dataset.cfgDrones);
    if (!link || !n || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (logoMode) back.click();
    const url = new URL(location.href); url.searchParams.delete("paket"); url.searchParams.set("drohnen", String(n)); url.hash = section.id; history.replaceState(history.state, "", url);
    first = false;
    setDrones(n, { up: true, emit: n <= DRONES_MAX });
    section.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  });

  setPlay(false);
  // Direktlink ins Logo-Schaufenster: /drohnenshow-preise/?anlass=logo#konfigurator (auch ?mode=logo, ?entwurf=<id|alle> oder #logo-showcase)
  // 15.12.2026: nur noch intern für Logo-Entwürfe (?entwurf=<id|alle>); der Anlass „Logo“ ist aus der Auswahl entfernt
  const wantsLogo = !!draftParam;
  if (wantsLogo) {
    logoMode = true; if (occRadio("logo")) occRadio("logo").checked = true;
    if (draftParam === "alle" || draftParam === "all" || draftParam === "1") {
      scFilter = "city";
      const cityRadio = form.querySelector('#cfg-sc-filters input[value="city"]');
      if (cityRadio) cityRadio.checked = true;
    }
    drawLogoMode();
  }
  if (draftPendingJump) {
    const targetId = draftPendingJump; draftPendingJump = "";
    void showcaseModule().then(async (mod) => {
      const all = await mod.loadShowcase(undefined, draftParam);
      scList = mod.filterShowcase(all, scFilter);
      const idx = scList.findIndex((l) => l.id === targetId);
      update(false, idx >= 0 ? idx : 0);
      if (idx >= 0) { field.setPaused(true); setPlay(true); }
    });
  } else {
    update(false, wantsLogo ? 0 : linkedMotif >= 0 ? linkedMotif : undefined);
  }
  if (oldLogoLink) section.scrollIntoView({ block: "start" });
}
