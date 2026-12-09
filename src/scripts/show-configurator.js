import { attachLogoFile, clearLogoInquiry, getLogoInquiry, logoInquiryReady } from './logo-inquiry.mjs';
import {inquiryHref} from '../content/inquiry.mjs';
import {startingPrice} from '../lib/price.mjs';
import {durationValues} from '../content/show-duration.mjs';
import { localeFromPath } from '../i18n/routing.mjs';
const locale = localeFromPath(location.pathname);
const { OCCASIONS, STEPS } = getConfiguratorContent(locale);
import { t as message } from '../i18n/ui.mjs';
// Jede Auswahl verweist auf einen vollständigen Übersetzungsschlüssel.
/** @type {Record<import('../content/show-packages').ShowArt, string>} */
const ART_NAME_KEYS = { '2d': 'preise.artName.2d', '3d': 'preise.artName.3d', story: 'preise.artName.story' };
/** @type {Record<import('../content/show-packages').ShowArt, string>} */
const YOUR_SHOW_KEYS = { '2d': 'preise.yourShow.2d', '3d': 'preise.yourShow.3d', story: 'preise.yourShow.story' };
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
// - Freischalt-Leiter in jedem Paket (content/show-configurator.js, LADDER): gesperrte Motive stehen rechts neben der Spur
//   als ungeleuchtete Lichtpunkte; Hinweis „Antrag · ab 450 Drohnen“, ein Klick stellt diese Drohnenzahl ein
// - der Konfigurator ist eine Komponente (components/configurator/ShowConfigurator.astro) im Seitenfluss der Preisseite;
//   die Preisleiste auf dem Handy erscheint nur, solange er im Bild ist
// Runde 11 (Marc, 1.11.2026; docs/show-konfigurator.md):
// - der Anlass ist ein natives <select>, in der Ordnung der Startseiten-Karten; Saison-Anlässe (Silvester im November
//   und Dezember) rücken beim Laden nach vorn (bySeason), vorausgewählt ist der erste, ?anlass=… gewinnt
// - der gleitende Rahmen an den Paketknöpfen ist reines CSS (ShowConfigurator.astro): er folgt dem Radio, also auch dem
//   Regler, der unten in update() das Paket umstellt
import { getConfiguratorContent, unlockAt, bySeason, artForMotif, occasionOfMotif } from "../content/show-configurator.js";
import { SHOW_PACKAGES, DRONES_MIN, DRONES_MAX, DRONE_STEP, PACKAGE_NAMES, SHOW_ARTS, ART_TIER, artMin, artOfPackage, showArtPrice, showBudget, filmIncluded, snapDrones, TWO_D_LIMIT, artForDrones, droneStops, stopAtLeast, stopNearest, stopStep } from "../content/show-packages";
import { logoFrame } from "./logo-stage.mjs";
import { money } from "../lib/price.mjs";
// Preisseite nach Moritz (17.11.2026): keine Paketwahl mehr. Zwei Zustände:
// - preset (SPARK/HORIZON/ODYSSEY): Startpunkt aus einer Paketkarte („SPARK anpassen“, ?paket=SPARK). Feste Drohnenzahl des
//   Pakets, Name und Festpreis, Show in der Paketfarbe.
// - null: „Eure Show“ (Runde 9, vorher „Individuelles Paket“; je Art „Eure 2D-Show“, „Eure 3D-Show · ab 200 Drohnen“, …).
//   Der Preis rechnet frei (showArtPrice), die Show leuchtet warmweiß, die Pakete tauchen
//   nirgends auf. Jede Änderung an Drohnenzahl, Upgrades oder Logo verlässt den Startpunkt; Anlass, eigener Text (solange
//   er keine Drohnen nachfordert) und die Wiedergabe ändern nichts am Paket.
// Runde 5 (Marc, 18.11.2026): die Fassung der Motive folgt der Art der Show (2D · 3D · 3D mit Storytelling, ART_TIER), nicht
// mehr der Drohnenzahl. Jede Art hat eine Mindestzahl (2D 100, 3D 200, Storytelling 300); darunter bleibt der Regler stehen,
// und ein kurzer Hinweis unter dem Regler sagt warum. Preis: showArtPrice (content/show-packages.ts).
import { createField } from "./show-field.js";
import { buildSequence, preloadScenes } from "./show-scenes.js";
import { composeShow, canPlay, possibleFrom, minDronesOf, freshMotifs, unlockNote, TOUR_SEGMENT, TOUR_STYLES, TEMPO } from "./show-tempo.js";
import { chars } from "./text-formation.js";

const form = document.querySelector("#cfg");
if (form) {
  const $ = (s) => document.querySelector(s);
  let current = null, first = true, segment = 0;
  // Marc 02.12.2026: neu freigeschaltete Motive leuchten in der Spur bunt auf und bleiben so, bis sie einmal gespielt
  // wurden (Index des Motivs im Anlass = segment); die Namen werden bewusst nicht eingeblendet
  const unseen = new Set();
  const track = $("#cfg-track"), marks = $("#cfg-marks"), play = $("#cfg-play"), stage = $(".cfg-stage"), tip = $("#cfg-tip"), player = $("#cfg-player"), locks = $("#cfg-locks");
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
    onBeat: (k, beat) => {
      $("#cfg-scene").textContent = beat.caption;
      if (beat.showcase) drawShowcaseNow(k, beat.showcase);
      const was = segment;
      segment = beat.segment ?? 0;
      if (was !== segment && unseen.delete(was)) drawTrack(field.timeline());
      if (tour && current && k >= current.loopTo) tour = false; // the text ran through once; the round goes on without it
      showStyle(beat.textStyle ?? style);
      // ein gezeigter Hinweis zu einem gesperrten Motiv (is-locked) bleibt stehen, bis der Zeiger bzw. Fokus geht
      if (document.activeElement === track) showTip(k); else if (tipAt === null && !tip.classList.contains("is-locked")) showTip(k, { quiet: true });
    },
    onTick: (tl) => { const t = performance.now(); if (scrubbing || (t - lastTick < 90 && tl && !tl.paused)) return; lastTick = t; drawTrack(tl); },
  });
  if ("ResizeObserver" in window) new ResizeObserver(() => field.relayout()).observe(player);

  // ---------- Vorführ-Steuerung ----------
  const count = () => current?.beats.length ?? 1;
  /** One step through the pictures, round the loop; the figure interludes of SPARK are skipped (one click, one picture). */
  const stepTo = (dir) => { let k = field.beat(); do k = (k + dir + count()) % count(); while (current?.beats[k]?.interlude && k !== field.beat()); field.goto(k); };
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
    const range = artMin(art);
    if (b.logo) return [message('showConfigurator.yourLogo'), DRONES_MIN];
    const seg = b.segment ?? 0;
    const m = seg < occasion.motifs.length && seg >= 0 ? occasion.motifs[seg] : textMotif(style);
    const from = possibleFrom(m.tiers[pkgName()], range); // als Preisstufe der Art (Punkt 8)
    return [seg >= 0 && seg < occasion.motifs.length ? m.label : message('showconfigurator.yourText'), Number.isFinite(from) ? stopAtLeast(art, from) : from];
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
    tip.classList.remove("is-locked"); tip.classList.add("is-on"); tipAt = k;
  }
  const esc = (t) => t.replace(/[<&]/g, (c) => (c === "<" ? "&lt;" : "&amp;"));
  const setTip = (label, from) => { const html = message('showConfigurator.bValueBFromValueDrones', { v0: esc(label), v1: from }); if (tip.innerHTML !== html) tip.innerHTML = html; };
  /** The hint stands over a point of the player bar (x in client pixels), kept inside the bar. */
  const placeTip = (x) => {
    const pr = player.getBoundingClientRect(), half = tip.offsetWidth / 2;
    tip.style.setProperty("--x", `${Math.max(half + 4, Math.min(pr.width - half - 4, x - pr.left))}px`);
  };
  const hideTip = () => { tip.classList.remove("is-on", "is-locked"); tipAt = null; };

  // Gesperrte Motive (sechzehnte Fassung): ungeleuchtete Lichtpunkte rechts neben der Spur, nach Schwelle geordnet.
  // Zeigen oder Fokus nennt Motiv und Schwelle, ein Klick stellt die Schwelle ein (die Meldung erscheint, die Bühne fliegt
  // durch die Wolke dorthin). Runde 24: ein Punkt je Schwelle, nicht je Motiv. Mit den Katalogmotiven schalten sich bei
  // 120, 150 und 160 Drohnen mehrere Motive zugleich frei; je Motiv ein Punkt drückte auf dem Handy die Tempo-Knöpfe aus
  // dem Bild.
  function drawLocks() {
    // Runde 9 (Punkt 8): die Schwelle als Preisstufe der Art (3D+ ab 450 → 500, so weit springt auch der Regler)
    const list = occasion.motifs.map((m) => [m, unlockAt(m, drones, pkgName())]).filter(([, at]) => at !== null).map(([m, at]) => [m, stopAtLeast(art, at)]).sort((a, b) => a[1] - b[1]);
    const key = `${occasion.id}:${art}:` + list.map(([m, at]) => `${m.id}@${at}`).join(",");
    if (locks.dataset.key === key) return;
    locks.dataset.key = key;
    locks.hidden = !list.length;
    const groups = [];
    for (const [m, at] of list) { const g = groups.at(-1); if (g && g.at === at) g.motifs.push(m); else groups.push({ at, motifs: [m] }); }
    locks.replaceChildren(...groups.map(({ at, motifs }) => {
      const names = motifs.map((m) => m.label), short = names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(", ");
      const b = document.createElement("button");
      b.type = "button"; b.className = "cfg-lock"; b.dataset.motif = motifs.map((m) => m.id).join(" "); b.dataset.at = String(at);
      b.setAttribute("aria-label", message('showConfigurator.valueFromValueDronesSetDroneCountToValue', { v0: names.join(", "), v1: at, v2: at }));
      b.innerHTML = '<i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i>';
      const show = () => { setTip(short, at); const r = b.getBoundingClientRect(); placeTip((r.left + r.right) / 2); tip.classList.add("is-on", "is-locked"); tipAt = null; };
      b.addEventListener("pointerenter", show); b.addEventListener("focus", show);
      b.addEventListener("pointerleave", () => { if (document.activeElement !== b) hideTip(); }); b.addEventListener("blur", hideTip);
      b.addEventListener("click", () => { hideTip(); first = false; setDrones(at, { up: true }); });
      return b;
    }));
  }

  const trackX = (e) => { const r = track.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
  track.addEventListener("pointerdown", (e) => { scrubbing = true; track.setPointerCapture(e.pointerId); drawTrack(field.timeline(), trackX(e)); showTip(beatAt(trackX(e))); });
  track.addEventListener("pointermove", (e) => {
    if (scrubbing) drawTrack(field.timeline(), trackX(e));
    if (scrubbing || e.pointerType !== "touch") { const k = beatAt(trackX(e)); if (k !== tipAt) showTip(k); }
  });
  track.addEventListener("pointerleave", () => { if (!scrubbing && document.activeElement !== track) hideTip(); });
  const release = (e) => {
    if (!scrubbing) return; scrubbing = false; const k = beatAt(trackX(e)); field.goto(k); drawTrack(field.timeline());
    if (e.pointerType === "touch") setTimeout(() => { if (!scrubbing && document.activeElement !== track) hideTip(); }, 1200);
  };
  track.addEventListener("pointerup", release);
  track.addEventListener("pointercancel", () => { scrubbing = false; drawTrack(field.timeline()); hideTip(); });
  track.addEventListener("focus", () => showTip(field.beat()));
  track.addEventListener("blur", hideTip);
  track.addEventListener("keydown", (e) => {
    const keys = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
    if (e.key in keys) stepTo(keys[e.key]);
    else if (e.key === "Home") field.goto(0);
    else if (e.key === "End") { let k = count() - 1; while (k > 0 && current?.beats[k - 1]?.segment === current?.beats[k]?.segment) k--; field.goto(k); }
    else return;
    e.preventDefault();
  });
  $("#cfg-prev").addEventListener("click", () => stepTo(-1));
  $("#cfg-next").addEventListener("click", () => stepTo(1));

  // Pause: Knopf in der Leiste und die ganze Bühne (vierzehnte Fassung), beide zeigen denselben Zustand
  const hit = $("#cfg-hit"), flash = $("#cfg-flash");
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
    togglePause();
    // a short sign in the middle of the stage, what the click did (like YouTube)
    flash.dataset.state = field.paused() ? "pause" : "play";
    flash.classList.remove("is-on"); void flash.offsetWidth; flash.classList.add("is-on");
  });
  // Runde 25b (Marc, 08.11.2026, zum Testen): der schnelle Knopf wird mit jedem weiteren Klick schneller, 2× → 4× → 6× →
  // 8× → 10× und wieder 2×. Die Show-Uhr deckelt nur die echte Zeit je Bild (0,1 s), das Tempo selbst nicht.
  const FAST = [2, 4, 6, 8, 10];
  form.closest(".cfg").querySelectorAll("[data-rate]").forEach((b) => b.addEventListener("click", () => {
    let r = Number(b.dataset.rate);
    if (r >= 2) {
      const was = b.getAttribute("aria-pressed") === "true" ? Number(b.dataset.current || 2) : 0;
      r = was ? FAST[(FAST.indexOf(was) + 1) % FAST.length] : 2;
      b.dataset.current = String(r); b.textContent = `${r}×`;
    }
    field.setRate(r);
    b.parentElement.querySelectorAll("[data-rate]").forEach((o) => {
      o.setAttribute("aria-pressed", String(o === b));
      if (o !== b && Number(o.dataset.rate) >= 2) { o.dataset.current = "2"; o.textContent = "2×"; } // zurück auf 2×, sobald ein anderes Tempo gewählt ist
    });
  }));

  // ---------- Auswahl: Anlass, Paket, Drohnenzahl, Text, Logo ----------
  const eur = (v) => startingPrice(v,locale);
  // Anlass-Pills (Radio-Gruppe, Runde 22): mit dem Monat des Besuchs ordnen (der Build kennt nur seinen eigenen) und den
  // ersten wählen. Runde 23: Dieses Modul lädt erst nach (whenNear). Was jemand vorher schon angeklickt hat (Anlass, Paket,
  // Regler), weicht vom Ausgangswert des HTML ab (checked ≠ defaultChecked) und hat Vorrang vor dem Startzustand.
  const occGroup = $("#cfg-occasion"), ordered = bySeason(OCCASIONS);
  occGroup.replaceChildren(...ordered.map((o) => occGroup.querySelector(`label[data-occasion="${o.id}"]`)).filter(Boolean), occGroup.querySelector('label[data-occasion="logo"]'));
  const occRadio = (id) => occGroup.querySelector(`input[value="${id}"]`);
  const occValue = () => occGroup.querySelector("input:checked")?.value;
  const chosenEarly = (inputs) => [...inputs].find((i) => i.checked && !i.defaultChecked);
  const earlyOccasion = OCCASIONS.find((o) => o.id === chosenEarly(occGroup.querySelectorAll("input"))?.value);
  const earlyLogo = chosenEarly(occGroup.querySelectorAll("input"))?.value === "logo"; // „Logo“ angeklickt, bevor das Skript lud
  occRadio((earlyOccasion ?? ordered[0]).id).checked = true;
  let occasion = earlyOccasion ?? ordered[0], job = 0, text = "", style = "script", tour = false;
  // 08.12.2026: Anlass „Logo“ = Logo-Schaufenster (logo-showcase.mjs, erst bei Bedarf geladen). Ein eigenes Logo wird nicht
  // mehr umgerechnet; es hängt als Datei an der Anfrage (logo-inquiry.mjs) und ist im Schaufenster wie im Feld „Euer Logo“
  // dasselbe. sc: das Modul; scFilter: gewählter Filter; scList: die Logos des Filters in der Reihenfolge des Himmels
  let logoMode = false, sc = null, scFilter = "all", scList = [];
  const showcaseModule = () => (sc ??= import("./logo-showcase.mjs").catch((error) => { sc = null; throw error; }));
  const hasAttachment = () => Boolean(getLogoInquiry()?.original);
  const slider = $("#cfg-drones");
  let drones = Number(slider.value);
  /** @type {null | "SPARK" | "HORIZON" | "ODYSSEY"} */
  let preset = null;
  const section = form.closest(".cfg");
  const upGroup = $("#cfg-upgrades"), upBoxes = [...upGroup.querySelectorAll("input[name=upgrade]")];
  const gridBox = (id) => document.querySelector(`[data-extras] .xc-box[value="${id}"]`);
  const chosenUpgrades = () => upBoxes.filter((b) => b.checked).map((b) => b.value);
  /** Erste Änderung nach einem Paket-Startpunkt: ab jetzt „Eure Show“, die Adresse verliert ?paket=. */
  function leavePreset() {
    if (!preset) return false;
    preset = null;
    const url = new URL(location.href); url.searchParams.delete("paket"); history.replaceState(history.state, "", url);
    return true;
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

  const pricedDrones = () => drones;
  const pricedArt = () => art;
  const artGroup = $("#cfg-arts"), artRadios = [...artGroup.querySelectorAll("input[name=art]")];
  let art = artRadios.find((r) => r.checked && !r.defaultChecked)?.value ?? artRadios.find((r) => r.checked)?.value ?? "3d";
  const pkgName = () => ART_TIER[art];
  /** Preisstufen des Reglers (Punkt 8): die der Art. */
  const stopArt = () => art;
  const step = () => STEPS.find((s) => s.pkg === pkgName());
  // same spacing between drones: the picture's area grows with the drone count up to ODYSSEY's 300, above that the
  // picture keeps the stage's size and gets denser
  const size = () => logoMode ? 1 : Math.min(1, Math.sqrt(drones / SHOW_PACKAGES.ODYSSEY.base));
  const cache = new Map();
  const memo = (key, make) => {
    if (cache.size > 60) cache.clear();
    if (!cache.has(key)) cache.set(key, make().catch((error) => { cache.delete(key); throw error; }));
    return cache.get(key);
  };
  /** Ein Logo des Schaufensters als Bild der Show: Lichtlauf wie früher bei Logos, eigene Drohnenzahl (Lichtgröße), dunkle
   * Reserve bis zur größten Zahl der Runde, damit beim Wechsel keine Drohnen ins Bild fliegen oder es verlassen. Platzierung
   * wie im Logo-Modus bisher: ganz in der freien Bühne, mittig (logo-stage.mjs). Kein Weg durch die Wolke: das nächste Logo
   * formt sich direkt aus dem vorigen. */
  const SHOWCASE_HOLD = 2;
  function showcaseBeat(logo, k, total) {
    const lit = sc_decode(logo), r = stage.getBoundingClientRect();
    const reserve = Array.from({ length: Math.max(0, total - lit.length) }, (_, i) => { const q = lit[(i * 7) % lit.length]; return [q[0], q[1], -0.45 - 0.04 * (i % 3), 0, 0, 0]; });
    const n = lit.length;
    return {
      pts: [...lit, ...reserve], caption: message('logoShowcase.caption', { name: logo.label, n: logo.n }), motif: logo.id, hold: SHOWCASE_HOLD,
      segment: k, logo: true, showcase: logo, run: true, runLight: TEMPO.logoRun, drones: Math.max(n, 100),
      live: (_, j, __, o) => { if (j >= n) o[3] = 0; },
      ...logoFrame(lit, { W: r.width, H: r.height }),
    };
  }
  const draftParam = (new URLSearchParams(location.search).get("entwurf") ?? "").trim().toLowerCase();
  let sc_decode = null;
  let draftPendingJump = draftParam && draftParam !== "alle" && draftParam !== "all" && draftParam !== "1" ? draftParam : "";
  /** Logo-Modus: die Logos des gewählten Filters als eine Runde, die sich wiederholt. */
  async function showcaseShow() {
    const mod = await showcaseModule(), all = await mod.loadShowcase(undefined, draftParam);
    sc_decode = mod.decodeLogo;
    scList = mod.filterShowcase(all, scFilter);
    drawShowcaseChips(scList, mod);
    if (!scList.length) return null;
    const total = Math.max(...scList.map((l) => l.n));
    return { beats: scList.map((l, k) => showcaseBeat(l, k, total)), loopTo: 0 };
  }
  const sequence = async () => {
    const showDrones = drones, showOccasion = occasion, textStyle = text ? style : null;
    if (logoMode) { const shown = await memo(`showcase|${scFilter}`, () => showcaseShow()); if (shown) return shown; }
    // Paket-Startpunkt: die Show in seiner Farbe; individuell warmweiß ohne Farbton (keine versteckten Paketwechsel)
    const tint = preset ? SHOW_PACKAGES[preset].color : null;
    const p = pkgName(), base = `${occasion.id}|${p}|${showDrones}|${preset ?? "frei"}`, withTour = tour && text;
    const main = memo(`main|${base}|${text}|${style}`, () => buildSequence(motifs(), p, showDrones, tint, occasion.id));
    const tourSeq = withTour ? memo(`tour|${base}|${text}`, () => buildSequence(TOUR_STYLES.map(textMotif), p, showDrones, tint, occasion.id)) : null;
    return memo(`show|${base}|${text}|${style}|${withTour}`, async () => {
      return composeShow({
        main: await main, tour: await tourSeq, textStyle, textSegment: showOccasion.motifs.length,
        tourCaption: (caption, s) => message('configurator.captionStyle', { caption, style: STYLE_LABEL[s] }),
      });
    });
  };

  /** keep: stay on the motif on stage (package or drone switch); otherwise start the occasion's show from its first
   * picture (the logo, if there is one). to: a segment to land on. cloud: reach it through the living cloud. */
  async function render(keep, to, { cloud = false } = {}) {
    if (unlockTo !== null) { to = unlockTo; cloud = true; unlockTo = null; fresh = []; } // a motif unlocked while the slider still moved
    const id = ++job, at = to ?? (keep ? segment : null);
    $("#cfg-new").textContent = preset ?? ""; $("#cfg-new").hidden = !preset;
    try {
      const built = await sequence();
      if (id !== job) return;
      $("#cfg-error").hidden = true;
      current = built;
      // the picture to land on: that segment; a motif this package does not have → the next one it has (round the
      // loop); a text picture of the run-through that is gone → the text finale; otherwise the start of the round
      const land = (test) => built.beats.findIndex((b) => test(b.segment ?? 0) && !b.interlude);
      let k = at === null ? -1 : land((s) => s === at);
      if (k < 0 && at !== null && at >= TOUR_SEGMENT) k = land((s) => s === occasion.motifs.length);
      if (k < 0 && at !== null && at >= 0 && at < TOUR_SEGMENT) k = land((s) => s > at && s < TOUR_SEGMENT);
      if (k < 0) k = built.loopTo;
      // the first picture of the page stands already, like a show that is already in the sky
      // Runde 10 (Marc 20.11.2026: „doch keine gute Idee, am Anfang die lebendige Wolke zu zeigen … direkt mit dem ersten
      // Motiv reinstarten“): der Einstieg über die Wolke aus Runde 9 ist wieder raus, das erste Motiv steht sofort
      field.show(built, logoMode ? Math.max(...built.beats.map((b) => b.drones ?? 0), drones) : drones, size(), { instant: first, reveal: first, at: k, cloud });
      first = false;
      drawTrack(field.timeline());
      if (document.activeElement === track) showTip(field.beat());
    } catch {
      if (id === job) $("#cfg-error").hidden = false;
    }
  }

  let building = 0;
  /** Preis des aktuellen Zustands: Festpreis des Pakets oder frei gerechnet. Foto & Video kommt dazu, Indoor hebt auf den
   * Indoor-Einstieg (Moritz: „ab 15.000 Euro“); die übrigen Upgrades kosten „nach Aufwand“ und stehen nur in der Anfrage. */
  function currentPrice() {
    if (preset) return SHOW_PACKAGES[preset].price;
    return showBudget(pricedArt(), pricedDrones(), chosenUpgrades());
  }
  function drawPrice() {
    // Runde 10 (Marc 20.11.2026: „ab 300 Drohnen rausnehmen“, „keinen Bindestrich zwischen Typ und Show“): „Eure 2D Show“,
    // „Eure 3D Show“, „Eure 3D+ Show“, in der Preisbox und in der Leiste am Handy gleich; die Mindestzahl steht am Regler
    const s = step(), price = currentPrice(), name = preset ?? message(YOUR_SHOW_KEYS[pricedArt()]), boxName = name;
    section.classList.toggle("is-individual", !preset);
    $("#cfg-new").textContent = preset ?? ""; $("#cfg-new").hidden = !preset;
    if (preset) document.documentElement.style.setProperty("--pkg", `rgb(${SHOW_PACKAGES[preset].color.join(",")})`);
    const displayedDrones = drones;
    if (Number(slider.value) !== displayedDrones) slider.value = String(displayedDrones);
    const pct = (n) => `${(((n - DRONES_MIN) / (DRONES_MAX - DRONES_MIN)) * 100).toFixed(2)}%`;
    slider.style.setProperty("--fill", pct(displayedDrones));
    slider.style.setProperty("--floor", pct(artMin(art)));
    drawArt();
    slider.setAttribute("aria-valuetext", message('showConfigurator.valueDronesValue', { v0: displayedDrones, v1: name }));
    // Festpreis ohne „ab“, frei gerechnet mit „ab“ (Anfahrt und Aufpreise nach Aufwand kommen dazu)
    const amount = preset ? money(price, locale) : eur(price);
    for (const [sel, txt] of [["#cfg-pkg", boxName], ["#cfg-bar-pkg", name], ["#cfg-price", amount], ["#cfg-bar-price", amount], ["#cfg-dronecount", String(displayedDrones)]]) $(sel).textContent = txt;
    { const label = $("#cfg-pkg-label"); label.hidden = !preset; label.textContent = preset ? message("preise.fixedPrice") : ""; }
    $("#cfg-meta").textContent = message('showConfigurator.valueExcludingVatAndTravel', { v0: message('packageDetails.showtimeLine',durationValues()) }); // Drohnenzahl und Art stehen an ihren Reglern (Runde 9, Runde 6)
    const up = chosenUpgrades();
    const summary = [
      message('showConfigurator.occasionValue', { v0: occasion.label }),
      message('preise.summaryArt', { art: message(ART_NAME_KEYS[pricedArt()]) }),
      message('configurator.motifs', { list: occasion.motifs.filter((m) => canPlay(m, s.pkg, drones)).map((m) => m.label).join(', ') }),
      ...(text ? [message('showConfigurator.customTextValueValue', { v0: text, v1: STYLE_LABEL[style] })] : []),
      ...(hasAttachment() ? [message('logoShowcase.summaryLogo')] : []),
      preset ? message('preise.summaryPackage', { name: preset, drones: pricedDrones(), price: amount }) : message('preise.summaryIndividual', { drones: pricedDrones(), price: amount }),
      ...(up.length ? [message('preise.summaryUpgrades', { list: upBoxes.filter(box => box.checked).map(box => box.dataset.label).join(', ') })] : []),
    ].join("\n");
    // 02.12. (Marc): das Formular fragt nach Art der Show, Drohnenzahl und Budget statt nach dem Paket; alle drei vorbelegt
    const inquiry = inquiryHref({paket:preset ?? undefined,art:pricedArt(),drohnen:pricedDrones(),budget:price,anlass:up.includes("indoor") ? "indoor" : occasion.anlass,extras:up,show:summary},locale,'/drohnenshow-preise/#anfrage'); // das Formular steht seit Moritz' Preistext auf der Preisseite
    $("#cfg-cta").href = inquiry; $("#cfg-bar-cta").href = inquiry;
    // Logo-Schaufenster: „Show mit Logo anfragen“ fragt eine Firmenshow an, mit der eingestellten Art, Zahl und dem Logo
    const logoSummary = [
      ...(hasAttachment() ? [message('logoShowcase.summaryLogo')] : []),
      message('preise.summaryArt', { art: message(ART_NAME_KEYS[pricedArt()]) }),
      preset ? message('preise.summaryPackage', { name: preset, drones: pricedDrones(), price: amount }) : message('preise.summaryIndividual', { drones: pricedDrones(), price: amount }),
    ].join("\n");
    $("#cfg-sc-cta").href = inquiryHref({paket:preset ?? undefined,art:pricedArt(),drohnen:pricedDrones(),budget:price,anlass:"unternehmen",extras:up,show:logoSummary},locale,'/drohnenshow-preise/#anfrage');
    drawLocks();
    drawBudget();
    drawUpCount();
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
  let unlockTo = null; // the stage goes there with the next picture build, even if the slider moves on meanwhile
  let fresh = []; // motifs unlocked since the stage last went to one, in the occasion's order

  /** A new drone count (slider, package button, link). Crossing a package's range switches the package. Motifs that
   * play now and did not before (a threshold crossed, or a package that has more of them; only when the count grows)
   * are announced together, and the stage flies through the cloud to the first of them; otherwise it stays on its
   * motif, or goes back to the logo if there is one (Marc: „Bei neuer Drohnenzahl zurück zum Logo“). */
  // Sechzehnte Fassung: Mit der Freischalt-Leiter schaltet jeder Klick von SPARK 100 auf HORIZON ein Motiv frei. Ein
  // Paketknopf (fly: false) meldet es, bleibt aber beim Motiv auf der Bühne (der Vergleich „dasselbe Motiv, größeres
  // Paket“); Regler und gesperrte Lichtpunkte fliegen wie bisher zum neuen Motiv.
  function setDrones(n, { delay = 0, fly = true, up = false } = {}) {
    const before = { pkg: pkgName(), drones }, need = textNeed(text);
    // Runde 5: nie unter die Mindestzahl der Show-Art (3D ab 200, Storytelling ab 300); der Hinweis ersetzt kurz die Skala
    // (eine nur automatisch auf 3D gestellte 2D-Show geht wieder bis zur 2D-Mindestzahl hinunter)
    if (!logoMode && n < artMin(auto3d ? "2d" : art)) { n = artMin(auto3d ? "2d" : art); floorNote(); }
    // Runde 9 (Punkt 8): nur Preisstufen. Ziehen nimmt die nächste Stufe, eine Mindestzahl (Motivschwelle) die nächsthöhere
    const stopsOf = auto3d && n < TWO_D_LIMIT ? "2d" : stopArt();
    n = up ? stopAtLeast(stopsOf, n) : stopNearest(stopsOf, n);
    // mit eigenem Text nie unter seinen Bedarf (Regler, Paketknopf, Link); der Hinweis am Text sagt, warum
    if (need && n < need) { textNote = "holds"; n = stopAtLeast(stopsOf, need); } else if (snapDrones(n) !== drones) textNote = ""; // dieselbe Zahl (change nach input) behält den Hinweis
    if (snapDrones(n) !== drones) leavePreset(); // eine andere Drohnenzahl ist eine Änderung am Paket
    drones = snapDrones(n);
    // Runde 7: ab 400 Drohnen ist 2D automatisch 3D (Anzeige, Preis und Motivfassung folgen der Art); wer wieder unter 400
    // geht, ist wieder bei 2D, solange die Art nicht selbst gewählt wurde
    if (!logoMode && artForDrones(art, drones) !== art) { art = artForDrones(art, drones); auto3d = true; drawArt(); floorNote('preise.art2dMax', TWO_D_LIMIT); }
    else if (!logoMode && auto3d && drones < TWO_D_LIMIT) { art = "2d"; auto3d = false; drawArt(); }
    // only more drones unlock: going down to a smaller package can bring back its simpler versions, that is no news
    const after = { pkg: pkgName(), drones }, now = after.drones > before.drones ? freshMotifs(occasion.motifs, before, after) : [];
    fresh = occasion.motifs.filter((m) => (fresh.includes(m) || now.includes(m)) && canPlay(m, after.pkg, after.drones));
    announceUnlocks(now, fresh);
    if (!fly) fresh = [];
    unlockTo = fresh.length ? occasion.motifs.indexOf(fresh[0]) : null;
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

  // ---------- Runde 5/6: Art der Show, Hinweis an der Mindestzahl, Upgrades eingeklappt ----------
  const floorEl = $("#cfg-floor-note"), upToggle = $("#cfg-up-toggle"), upInner = $(".cfg-up-inner"), upCount = $("#cfg-up-count");
  /** Die gewählte Art zeigen (auch nach einem Paket-Startpunkt oder Direktlink); die Häkchen folgen per CSS dem Radio. */
  function drawArt() {
    for (const r of artRadios) if (r.checked !== (r.value === art)) r.checked = r.value === art;
  }
  let floorTimer = 0, auto3d = false; // auto3d: 3D kam von selbst (2D ab TWO_D_LIMIT), nicht aus der Auswahl
  /** Kurzer Hinweis, warum der Regler nicht tiefer geht (z. B. „3D-Show ab 200 Drohnen“) oder die Art wechselte. */
  function floorNote(key = 'preise.artFloor', n = artMin(art), extra = {}) {
    floorEl.textContent = message(key, { art: message(ART_NAME_KEYS[art]), n, ...extra });
    floorEl.parentElement.classList.add("is-note");
    clearTimeout(floorTimer);
    floorTimer = setTimeout(() => floorEl.parentElement.classList.remove("is-note"), 2600);
  }
  function drawUpCount() {
    // Foto & Video ist bei 3D+ im Paket (filmIncluded, Formular Runde 7): „inklusive“ statt „+900 €“, die Preisbox rechnet nichts dazu
    for (const small of upGroup.querySelectorAll("small[data-included]")) small.textContent = filmIncluded(pricedArt()) ? small.dataset.included : small.dataset.price;
    const n = chosenUpgrades().length;
    upCount.textContent = n ? message('preise.upCount', { n }) : message('showconfigurator.optional');
    upCount.classList.toggle("is-set", n > 0);
  }
  upToggle.addEventListener("click", () => {
    const open = upToggle.getAttribute("aria-expanded") !== "true";
    upToggle.setAttribute("aria-expanded", String(open));
    upInner.inert = !open;
  });
  /** Neue Show-Art: die Motive auf der Bühne wechseln in ihre Fassung dieser Art (durch die lebendige Wolke), unter der
   * Mindestzahl steigt die Drohnenzahl mit. Eine Änderung am Paket wie jede andere: aus SPARK wird „Eure 2D-Show“. */
  artGroup.addEventListener("change", (e) => {
    const next = e.target?.value;
    if (!SHOW_ARTS.includes(next) || next === art) return;
    const before = { pkg: pkgName(), drones }, down = SHOW_ARTS.indexOf(next) < SHOW_ARTS.indexOf(art);
    leavePreset();
    art = next; auto3d = false;
    if (drones < artMin(art)) { drones = artMin(art); floorNote(); }
    // Runde 9 (Punkt 5, Marc: „wenn ich auf 2D gehe, die Drohnenanzahl auf 100 reduzieren. In die eine Richtung machen wir
    // das ja schon“): eine kleinere Art schlägt ihre Einstiegszahl vor (2D 100, 3D 200), wie die größere ihre Mindestzahl;
    // nie unter den Bedarf des eigenen Texts oder des übernommenen Logos
    else if (down && drones > artMin(art)) { drones = stopAtLeast(art, Math.max(artMin(art), textNeed(text))); floorNote(); }
    // 2D reicht bis unter TWO_D_LIMIT (Runde 7): braucht das Logo mehr, bleibt es bei der größten 2D-Stufe davor
    if (art === "2d" && drones >= TWO_D_LIMIT) { drones = droneStops("2d").filter((n) => n < TWO_D_LIMIT).at(-1); floorNote('preise.art2dMax', TWO_D_LIMIT); }
    drones = stopAtLeast(art, drones); // 3D+ hat 100er-Stufen (Punkt 8)
    const up = SHOW_ARTS.indexOf(art) > SHOW_ARTS.indexOf(artOfPackage(before.pkg)); // nur aufwärts ist es Neues
    const now = up ? freshMotifs(occasion.motifs, before, { pkg: pkgName(), drones }) : [];
    announceUnlocks(now);
    fresh = []; unlockTo = null;
    // von vorn: ab 3D laufen die räumlichen und erzählten Motive zuerst (buildSequence), so zeigt der Wechsel sofort,
    // was die Art ausmacht; auf dem laufenden Motiv zu bleiben zeigte oft eine flache Katalogformation
    update(false, undefined, { cloud: true });
  });

  // only the untouched first view of the page appears already formed; a choice made before it loaded plays normally
  for (const type of ["input", "click"]) form.addEventListener(type, () => { first = false; }, { capture: true });
  form.addEventListener("submit", (e) => e.preventDefault());
  // Upgrades: dieselben Extras wie im Raster „Upgrades“ weiter unten (Extras.astro). Eine Auswahl gilt in beiden; das Raster
  // bekommt ein change-Ereignis, damit seine Leiste mitzieht. Jede Auswahl ist eine Änderung am Paket.
  const syncGrid = (id, on) => { const box = gridBox(id); if (box && box.checked !== on) { box.checked = on; box.dispatchEvent(new Event("change", { bubbles: true })); } };
  // Verlässt die Auswahl einen Paket-Startpunkt, baut die Bühne neu (warmweiß statt Paketfarbe), sonst nur der Preis
  const afterUpgrade = (left) => (left ? update(true) : drawPrice());
  upBoxes.forEach((b) => b.addEventListener("change", () => { const left = leavePreset(); syncGrid(b.value, b.checked); afterUpgrade(left); }));
  document.querySelectorAll("[data-extras] .xc-box").forEach((box) => box.addEventListener("change", () => {
    const mine = upBoxes.find((b) => b.value === box.value);
    if (!mine || mine.checked === box.checked) return;
    mine.checked = box.checked; afterUpgrade(leavePreset());
  }));
  // vor dem Laden im Raster Gewähltes übernehmen
  upBoxes.forEach((b) => { if (gridBox(b.value)?.checked) b.checked = true; });
  slider.addEventListener("input", () => setDrones(Number(slider.value), { delay: 180 }));
  // Runde 9 (Punkt 8): Pfeil- und Bild-Tasten gehen genau eine (bzw. drei) Preisstufen weiter; der native Schritt (10) würde
  // oberhalb von 200 auf die alte Stufe zurückfallen
  const STEP_KEYS = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 3, PageDown: -3 };
  slider.addEventListener("keydown", (e) => {
    const k = STEP_KEYS[e.key]; if (!k) return;
    e.preventDefault(); first = false;
    const at = drones;
    // an der Mindestzahl der Art sagt der Hinweis wie bisher, warum es nicht tiefer geht
    if (k < 0 && at <= artMin(auto3d ? "2d" : art)) { floorNote(); return; }
    setDrones(stopStep(auto3d ? "2d" : stopArt(), at, Math.sign(k), Math.abs(k)));
  });
  slider.addEventListener("change", () => setDrones(Number(slider.value)));
  // a new occasion is reached through the living cloud (Marc: „beim Wechsel des Anlasses immer“)
  occGroup.addEventListener("change", () => {
    // Runde 27: „Euer Logo“ ist der Logo-Modus; der Anlass davor bleibt für Zusammenfassung und Rückweg
    if (occValue() === "logo") { enterLogoMode(); return; }
    const next = OCCASIONS.find((o) => o.id === occValue()), was = logoMode;
    logoMode = false; drawLogoMode();
    if (was) { field.setPaused(false); setPlay(false); } // zurück zur Show: sie läuft, auch wenn das Schaufenster angehalten war
    if (!next || (next === occasion && !was)) return;
    occasion = next; tour = false; fresh = []; unlockTo = null; unseen.clear();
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
  warm(artGroup, (next) => {
    if (next === art || logoMode || !SHOW_ARTS.includes(next)) return;
    const down = SHOW_ARTS.indexOf(next) < SHOW_ARTS.indexOf(art);
    let count = down ? Math.max(artMin(next), textNeed(text)) : Math.max(artMin(next), drones);
    if (next === "2d" && count >= TWO_D_LIMIT) count = droneStops("2d").filter((n) => n < TWO_D_LIMIT).at(-1);
    return preloadScenes(occasion.motifs, ART_TIER[next], stopAtLeast(next, count));
  });
  // Ein erneut gewähltes Radio löst kein change aus. Nach einem Ladefehler darf es noch einmal versuchen.
  for (const group of [occGroup, artGroup]) group.addEventListener("click", (event) => {
    if ($("#cfg-error").hidden || !event.target.matches("input:checked")) return;
    const selected = group === artGroup ? art : logoMode ? "logo" : occasion.id;
    if (event.target.value === selected) update(false, undefined, { cloud: true });
  });
  // deep links (?anlass=hochzeit&paket=ODYSSEY&drohnen=400&motiv=lotus): open the configurator on a motif, e.g. to send it on
  // Runde 9 (c): ein Motiv-Link ohne ?anlass öffnet den Anlass, der das Motiv führt
  const params = new URLSearchParams(location.search), linked = OCCASIONS.find((o) => o.id === params.get("anlass")) ?? (params.get("motiv") && !occasion.motifs.some((m) => m.id === params.get("motiv")) ? occasionOfMotif(OCCASIONS, params.get("motiv")) : null);
  if (linked) { occasion = linked; occRadio(linked.id).checked = true; }
  // ?paket=SPARK (Paketkarte „SPARK anpassen“, ältere Links): Startpunkt mit den festen Werten des Pakets. Nennt der Link
  // zusätzlich eine andere Drohnenzahl (z. B. der Teaser der Startseite), ist das schon eine Änderung: individuell.
  const linkedPkg = PACKAGE_NAMES.find((x) => x === params.get("paket")?.toUpperCase());
  if (linkedPkg) { preset = linkedPkg; drones = SHOW_PACKAGES[linkedPkg].base; art = artOfPackage(linkedPkg); }
  // ?art=2d|3d|story (Runde 5); eine andere Art als die des Pakets ist schon eine Änderung
  const linkedArt = SHOW_ARTS.find((a) => a === params.get("art"));
  if (linkedArt && linkedArt !== art) { leavePreset(); art = linkedArt; }
  if (params.get("drohnen")) { const n = snapDrones(Number(params.get("drohnen")) || drones); if (n !== drones) leavePreset(); drones = n; }
  // Art und Drohnenzahl erst nach allen Link-Werten abgleichen: nennt der Link die Art, gilt ihre Mindestzahl; sonst
  // passt sich die Art der verlinkten Drohnenzahl an (z. B. ?drohnen=190 ohne Art → 2D statt 3D unter 200 Drohnen)
  if (drones < artMin(art)) {
    if (preset) leavePreset();
    if (linkedArt) drones = artMin(art);
    else art = [...SHOW_ARTS].reverse().find((a) => artMin(a) <= drones) ?? SHOW_ARTS[0];
  }
  if (artForDrones(art, drones) !== art) { if (preset) leavePreset(); art = artForDrones(art, drones); auto3d = !linkedArt; }
  let linkedMotif = occasion.motifs.findIndex((m) => m.id === params.get("motiv"));
  // Runde 9 (c): spielt das verlinkte Motiv in der Art nicht, gilt die nächste Art, in der es spielt (?art=3d&motiv=fussball
  // → 3D+, dort zuerst die einzelne Szene), mit ihrer Mindestzahl und dem kurzen Hinweis unter dem Regler
  let motifNote = null;
  if (linkedMotif >= 0) {
    const m = occasion.motifs[linkedMotif], to = artForMotif(m, art);
    if (to && to !== art) {
      // größere Art: ihre Mindestzahl; kleinere Art ohne ?drohnen: ihre Einstiegszahl (wie beim Wechsel von Hand, Punkt 5)
      const down = SHOW_ARTS.indexOf(to) < SHOW_ARTS.indexOf(art);
      leavePreset(); art = to; auto3d = false;
      drones = down ? stopAtLeast(art, Math.max(artMin(art), params.get("drohnen") ? snapDrones(Number(params.get("drohnen")) || 0) : 0)) : Math.max(drones, artMin(art));
      const own = occasion.motifs.findIndex((x) => x.of === m.id && x.tiers[ART_TIER[art]]);
      if (own >= 0) linkedMotif = own;
      motifNote = m.label;
    }
  }
  if (linkedMotif >= 0) first = false; // a linked motif plays from its first act
  // a link to a motif that needs more drones opens it with enough drones (dreizehnte Fassung)
  const need = linkedMotif >= 0 ? minDronesOf(occasion.motifs[linkedMotif].tiers[pkgName()]) : 0;
  if (need && drones < need) { leavePreset(); drones = stopAtLeast(art, need); }
  // Runde 9 (Punkt 8): eine Zahl aus dem Link landet auf ihrer Preisstufe (aufgerundet, derselbe Preis)
  if (stopAtLeast(art, drones) !== drones) { leavePreset(); drones = stopAtLeast(art, drones); }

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
    if (need > drones) { leavePreset(); drones = stopAtLeast(art, need); fresh = []; unlockTo = null; }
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

  // ---------- Hinweis zum Logo als Tooltip (Runde 9: „ein bisschen zu viel Text“) ----------
  // Klick schaltet um, Fokus und Zeigen öffnen, Esc oder Verlassen schließt (ein per Klick geöffneter Hinweis bleibt, bis
  // man woanders hinklickt oder Esc drückt)
  const info = $("#cfg-info"), legal = $("#cfg-legal");
  let pinned = false;
  // Lage: direkt unter dem Info-Zeichen, links so weit wie möglich am Zeichen, aber nie über den Rand des Blocks
  // (Bezug: .cfg-own-wrap, position: relative)
  const placeLegal = () => {
    const box = legal.offsetParent?.getBoundingClientRect(), r = info.getBoundingClientRect();
    if (!box) return;
    const x = r.left + r.width / 2 - box.left, w = legal.offsetWidth;
    const left = Math.max(0, Math.min(x - 20, box.width - w));
    legal.style.setProperty("--tip-left", `${left}px`);
    legal.style.setProperty("--tip-arrow", `${x - left}px`);
    legal.style.setProperty("--tip-top", `${r.bottom - box.top + 10}px`);
  };
  const openTip = (on) => { if (on) placeLegal(); legal.classList.toggle("is-open", on); info.setAttribute("aria-expanded", String(on)); if (!on) pinned = false; };
  info.addEventListener("click", () => { pinned = !pinned || !legal.classList.contains("is-open"); openTip(pinned); });
  info.addEventListener("focus", () => openTip(true));
  info.addEventListener("blur", () => { if (!pinned) openTip(false); });
  info.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") openTip(true); });
  info.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !pinned && document.activeElement !== info) openTip(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && legal.classList.contains("is-open")) { openTip(false); } });
  document.addEventListener("pointerdown", (e) => { if (pinned && !info.contains(e.target) && !legal.contains(e.target)) openTip(false); });

  // ---------- Eigenes Logo: als Datei an die Anfrage (08.12.2026, Logo-Schaufenster) ----------
  // Kein Umrechnen mehr im Browser: Feld „Euer Logo“, die Karte im Schaufenster und die Ablagefläche auf der Bühne hängen
  // die Datei an die Anfrage (logo-inquiry.mjs, sessionStorage dieses Tabs, 30 Minuten). Das Design-Team bereitet die
  // Drohnen-Vorschau fürs Erstgespräch vor. Alle drei zeigen denselben Anhang (Ereignis flyingstars:logo-inquiry).
  const file = $("#cfg-file"), upload = $("#cfg-upload"), off = $("#cfg-logo-off");
  const scFile = $("#cfg-sc-file"), scDrop = $("#cfg-sc-drop"), scAttached = $("#cfg-sc-attached"), scStatus = $("#cfg-sc-status");
  const uploadLabel = upload.querySelector("span"), uploadText = uploadLabel.textContent;
  let thumbURL = null, attaching = null;
  /** Den Anhang überall zeigen: Feld „Euer Logo“ (Dateiname, ×), Karte im Schaufenster (Vorschau, Name, ×). */
  function drawAttachment() {
    const chosen = getLogoInquiry()?.original ?? null;
    off.hidden = !chosen; upload.classList.toggle("has-logo", Boolean(chosen));
    uploadLabel.textContent = chosen ? chosen.name : uploadText;
    scAttached.hidden = !chosen; scDrop.hidden = Boolean(chosen);
    if (thumbURL) URL.revokeObjectURL(thumbURL);
    thumbURL = chosen ? URL.createObjectURL(chosen) : null;
    if (chosen) { $("#cfg-sc-thumb").src = thumbURL; $("#cfg-sc-filename").textContent = chosen.name; }
    drawPrice();
  }
  const showStatus = (text) => { $("#cfg-logo-status").textContent = text; scStatus.textContent = text; };
  /** Prüft und hängt die Datei an. Nichts wird umgerechnet oder hochgeladen, bevor die Anfrage abgeschickt ist. */
  function takeFile(f) {
    if (!f) return null;
    if (!/^image\/(svg\+xml|png|jpeg|webp)$/.test(f.type)) { showStatus(message('showConfigurator.pleaseChooseAnSvgPngOrJpg')); return null; }
    showStatus("");
    attaching = attachLogoFile(f, drones, art).catch(() => showStatus(message("logoInquiry.invalid"))).finally(() => { attaching = null; });
    first = false;
    if (!logoMode) showToast(message('logoShowcase.attached'));
    return attaching;
  }
  function dropLogo() { clearLogoInquiry(); showStatus(""); file.value = ""; scFile.value = ""; }
  window.addEventListener("flyingstars:logo-inquiry", drawAttachment);
  void logoInquiryReady.then(drawAttachment);
  off.addEventListener("click", () => { dropLogo(); upload.querySelector("input").focus(); });
  $("#cfg-sc-remove").addEventListener("click", () => { dropLogo(); scFile.focus(); });
  scFile.addEventListener("change", () => { takeFile(scFile.files?.[0]); scFile.value = ""; });
  // „Show mit Logo anfragen“: ein Anhang, der gerade noch kodiert wird, geht mit; steht das Formular auf dieser Seite, nur
  // dorthin scrollen (der Anhang erscheint dort über das Ereignis), sonst zur Anfrage wechseln
  $("#cfg-sc-cta").addEventListener("click", async (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (!attaching) return;
    e.preventDefault();
    const href = e.currentTarget.href;
    await attaching;
    location.assign(href);
  });
  // Fünfzehnte Fassung (Marc, Kompromiss): Beim ersten Mal, wenn die Maus über die Bühne fährt, zeigt sich die Dropzone
  // einmal als Einladung (abgedunkelt, „Euer Logo hier reinziehen“). Sie geht, wenn die Maus die Bühne verlässt, bei einem
  // Klick (der hält die Show an) oder nach 3,5 s; danach erscheint sie nur noch beim Ziehen einer Datei oder beim Zeigen auf
  // „Logo“. Einmal je Seitenaufruf, ohne Speicher (keine Spur im Browser).
  let invited = false, inviteTimer = 0;
  const endInvite = () => { clearTimeout(inviteTimer); stage.classList.remove("is-invite"); };
  stage.addEventListener("pointerenter", (e) => {
    if (invited || e.pointerType !== "mouse" || logoMode || hasAttachment()) return;
    invited = true; stage.classList.add("is-invite");
    inviteTimer = setTimeout(endInvite, 3500);
  });
  stage.addEventListener("pointerdown", endInvite);
  // nach dem Ablegen oder Auswählen verschwindet die Dropzone sofort, bis die Maus die Bühne (bzw. den Knopf) verlassen hat
  const done = () => { endInvite(); stage.classList.add("is-done"); };
  stage.addEventListener("pointerleave", () => { endInvite(); stage.classList.remove("is-done"); });
  file.addEventListener("change", () => { done(); takeFile(file.files?.[0]); file.value = ""; });
  // pointing at „Logo“ shows where a file can also be dropped: the stage steps back
  // Runde 25 (Marc: am Handy bleibt das Overlay manchmal stehen): nur mit der Maus. Ein Tippen löst auf Touch-Geräten
  // pointerenter aus, das passende pointerleave kommt nach dem Dateidialog (oder dessen Abbruch) oft nie an.
  upload.addEventListener("pointerenter", (e) => { if (e.pointerType !== "mouse") return; invited = true; stage.classList.add("is-target"); }); // the invitation is no longer needed
  upload.addEventListener("pointerleave", () => { stage.classList.remove("is-target", "is-done"); });
  // wer den Dateidialog öffnet (Tippen, Tastatur), sieht die Bühne danach ohne Overlay, auch nach Abbruch
  file.addEventListener("click", () => { stage.classList.remove("is-target", "is-invite"); });
  file.addEventListener("cancel", () => { stage.classList.remove("is-target", "is-done"); });
  window.addEventListener("focus", () => { if (!stage.matches(":hover")) stage.classList.remove("is-target"); });
  // Dateien ziehen: Bühne, Knopf „Euer Logo“ und die Karte im Schaufenster nehmen sie an; überall sonst wird nichts geöffnet
  const hasFiles = (e) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
  const onTarget = (e) => stage.contains(e.target) || upload.contains(e.target) || scDrop.contains(e.target) || scAttached.contains(e.target);
  let dragDepth = 0;
  const endDrag = () => { dragDepth = 0; stage.classList.remove("is-page-drag", "is-drag"); scDrop.classList.remove("is-drag"); };
  document.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; dragDepth++; stage.classList.add("is-page-drag"); stage.classList.toggle("is-drag", stage.contains(e.target)); });
  document.addEventListener("dragleave", (e) => { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) endDrag(); });
  document.addEventListener("dragover", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); // otherwise the browser would open the file instead of the page
    const ok = onTarget(e); e.dataTransfer.dropEffect = ok ? "copy" : "none";
    stage.classList.toggle("is-drag", stage.contains(e.target)); scDrop.classList.toggle("is-drag", scDrop.contains(e.target));
  });
  document.addEventListener("drop", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); endDrag();
    if (onTarget(e)) { done(); takeFile(e.dataTransfer.files?.[0]); }
  });

  // ---------- Logo-Schaufenster (08.12.2026) ----------
  // Der Himmel zeigt die Logos des Filters der Reihe nach (ein Bild je Logo, rund 4 s, show-field.js wechselt selbst). Ein
  // Klick auf einen Namen springt dorthin und hält an; Abspielen läuft von dort weiter. Reduzierte Bewegung oder die globale
  // Pause der Seite halten den Durchlauf an (show-field.js), Vor/Zurück und Namen funktionieren weiter.
  const back = $("#cfg-back"), showcase = $("#cfg-showcase"), scChips = $("#cfg-sc-chips"), scPlay = $("#cfg-sc-play");
  let chipsFor = null, scShown = null, countFrom = 0, countRaf = 0;
  const BADGE = (kind) => (kind === "city" ? message('logoShowcase.badge.city') : kind === "brand" ? message('logoShowcase.badge.brand') : kind === "catalog" ? message('logoShowcase.badge.catalog') : message('logoShowcase.badge.real'));
  /** Namen zum Anspringen in der aktuellen Filterreihenfolge; in „Alle“ gliedern feine Überschriften echte Shows und Beispiele. */
  function drawShowcaseChips(list, mod) {
    const key = `${scFilter}:${list.map((l) => l.id).join(",")}`;
    if (chipsFor !== key) {
      chipsFor = key;
      const makeDivider = (text, first = false) => {
        const sep = document.createElement("div");
        sep.className = first ? "cfg-sc-divider cfg-sc-divider--top" : "cfg-sc-divider";
        sep.setAttribute("role", "separator");
        const label = document.createElement("span");
        label.textContent = text;
        sep.append(label);
        return sep;
      };
      const nodes = [];
      let divided = false;
      if (scFilter === "all" && list.some((l) => l.category === "real")) {
        nodes.push(makeDivider(message('logoShowcase.divider.real'), true));
      }
      for (const l of list) {
        if (scFilter === "all" && !divided && l.category !== "real") {
          divided = true;
          nodes.push(makeDivider(message('logoShowcase.divider.examples')));
        }
        const b = document.createElement("button");
        b.type = "button"; b.className = "cfg-sc-chip"; b.dataset.logo = l.id; b.textContent = l.label;
        b.setAttribute("aria-pressed", String(l.id === scShown));
        nodes.push(b);
      }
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
  const stillMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** Die große Zahl zählt weich zur Drohnenzahl des neuen Logos (bei reduzierter Bewegung springt sie). */
  function countTo(n) {
    const el = $("#cfg-sc-n"); cancelAnimationFrame(countRaf);
    if (stillMotion() || !Number.isFinite(countFrom) || !countFrom) { countFrom = n; el.textContent = String(n); return; }
    const from = countFrom, t0 = performance.now(), dur = 450;
    const stepCount = (now) => { const u = Math.min(1, (now - t0) / dur), e = 1 - (1 - u) ** 3; countFrom = Math.round(from + (n - from) * e); el.textContent = String(countFrom); if (u < 1) countRaf = requestAnimationFrame(stepCount); };
    countRaf = requestAnimationFrame(stepCount);
  }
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
    leavePreset(); logoMode = true; occRadio("logo").checked = true;
    fresh = []; unlockTo = null; field.setPaused(false); setPlay(false);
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
  form.addEventListener("focusin", (e) => {
    if (innerWidth > 1000) return;
    // after the browser's own focus scroll (WebKit scrolls a little later than the focus event)
    setTimeout(() => {
      // quer stehen Bühne und Bedienung nebeneinander: dann begrenzt nur die Kopfzeile nach oben (scroll-margin-top im CSS)
      const r = e.target.getBoundingClientRect(), s = stage.getBoundingClientRect(), above = s.left < r.right && s.right > r.left;
      const top = above ? s.bottom + 12 : parseFloat(getComputedStyle(e.target).scrollMarginTop) || 0, bottom = (bar?.getBoundingClientRect().top ?? innerHeight) - 12;
      if (r.bottom > bottom) scrollBy({ top: r.bottom - bottom }); else if (r.top < top) scrollBy({ top: r.top - top });
    }, 120);
  });

  // eingebettet (Preisseite): die Preisleiste auf dem Handy erscheint nur, solange der Konfigurator im Bild ist
  new IntersectionObserver(([entry]) => section.classList.toggle("is-near", entry.isIntersecting), { rootMargin: "0px 0px -20% 0px" }).observe(section);

  // „SPARK anpassen“ auf derselben Seite: Startpunkt setzen, ohne neu zu laden (vor dem Laden dieses Moduls führt der Link
  // ganz normal zu ?paket=SPARK#konfigurator und landet über die Deep-Link-Logik oben im selben Zustand)
  document.addEventListener("click", (e) => {
    const link = e.target instanceof Element ? e.target.closest("a[data-cfg-preset]") : null;
    const name = PACKAGE_NAMES.find((x) => x === link?.dataset.cfgPreset);
    if (!name || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (logoMode) back.click();
    preset = name; drones = SHOW_PACKAGES[name].base; art = artOfPackage(name); textNote = "";
    upBoxes.forEach((b) => { if (b.checked) { b.checked = false; syncGrid(b.value, false); } });
    if (textNeed(text) > drones) { leavePreset(); drones = stopAtLeast(art, textNeed(text)); }
    const url = new URL(location.href); if (preset) url.searchParams.set("paket", name); url.hash = section.id; history.replaceState(history.state, "", url);
    first = false; fresh = []; unlockTo = null;
    update(true, undefined, { cloud: true });
    section.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  });

  setPlay(false);
  if (motifNote) floorNote("preise.artForMotif", artMin(art), { motif: motifNote });
  // Direktlink ins Logo-Schaufenster: /drohnenshow-preise/?anlass=logo#konfigurator (auch ?mode=logo, ?entwurf=<id|alle> oder #logo-showcase)
  const wantsLogo = earlyLogo || !!draftParam || params.get("anlass") === "logo" || params.get("mode") === "logo" || location.hash === "#logo-showcase";
  if (wantsLogo) {
    logoMode = true; occRadio("logo").checked = true;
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
  if (location.hash === "#logo-showcase") section.scrollIntoView({ block: "start" });
}
