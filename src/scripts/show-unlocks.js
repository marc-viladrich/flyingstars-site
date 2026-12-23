// Was mehr Drohnen freischalten, ohne Erklärtext (Marc, 23.12.2026: „Kombi aus Leiter und Minis“, „die Message mit X Motive
// freigeschaltet beibehalten“, „über die Minis noch ‚neu‘ dranschreiben“):
// - Leiter: auf der Spur des Drohnenreglers sitzt ein Lichtpunkt je Schwelle, größer bei mehr Motiven. Beim Überfahren geht
//   er an. Er ersetzt die Punkte gesperrter Motive in der Steuerleiste.
// - Minis: die neuen, noch nicht gespielten Motive als Warteschlange kleiner Formationen, vorn das laufende. Ein gespieltes
//   rückt heraus, ein Klick springt hin; sind alle gespielt, ist der Platz wieder leer. Sie stehen am linken Bühnenrand, auch
//   auf dem Handy (Marc, 23.12.2026: „innerhalb des Canvas auf der linken Seite, nicht außerhalb“), dort kleiner und eins weniger.
import { RUNGS } from "../content/show-configurator.js";
import { dronesToSlider } from "../content/preview-slider.mjs";
import { packageForDrones } from "../content/show-packages";
import { freshMotifs } from "./show-tempo.js";

const SHOWN = 5, SHOWN_SMALL = 4; // so viele Minis stehen da (auf dem Handy eins weniger), die übrigen zählt „+6“
const PX = 112, REST = 2.5; // Kantenlänge des Minis in Gerätepixeln; Zeitpunkt im letzten Bild des Motivs, den es zeigt

/** Lichtpunkte auf der Spur des Reglers. draw(occasion, drones) nach jeder Änderung. */
export function createLadder(slider) {
  const ladder = document.createElement("div");
  ladder.className = "cfg-ladder"; ladder.setAttribute("aria-hidden", "true");
  slider.before(ladder);
  let drawn = null;
  const at = (n) => ({ pkg: packageForDrones(n), drones: n });
  function build(occasion) {
    drawn = occasion;
    ladder.replaceChildren(...RUNGS.slice(1).flatMap((n, i) => {
      const count = freshMotifs(occasion.motifs, at(RUNGS[i]), at(n)).length;
      if (!count) return [];
      const rung = document.createElement("span"), p = dronesToSlider(n);
      rung.className = "cfg-rung"; rung.dataset.at = String(n);
      rung.style.setProperty("--p", p.toFixed(4)); rung.style.setProperty("--n", String(Math.min(6, count)));
      return [rung];
    }));
  }
  return {
    draw(occasion, drones) {
      if (drawn !== occasion) build(occasion);
      for (const rung of ladder.children) {
        const n = Number(rung.dataset.at);
        rung.classList.toggle("is-lit", n <= drones);
        rung.classList.toggle("is-under", Math.abs(dronesToSlider(n) - dronesToSlider(drones)) < 0.035);
      }
    },
  };
}

/** Leuchtende Drohnen eines Bildes nach REST Sekunden: [x, y, Farbe]. */
function litOf(beat) {
  const o = [0, 0, 0, 1, NaN, 0, 0], lit = [];
  beat.pts.forEach((p, j) => {
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2] || 0; o[3] = 1; o[4] = NaN;
    beat.live?.(p, j, REST, o);
    if (o[3] > 0.25) lit.push([o[0], o[1], Number.isNaN(o[4]) ? p.slice(3, 6) : o.slice(4, 7)]);
  });
  return lit;
}

/** Ein Motiv (seine Bilder der Reihe nach) als kleine Formation. Eine Geschichte zeigt ihr Ergebnis, also das
 * letzte Bild, außer die Szene nennt ein anderes (emblem). */
function drawMini(canvas, beats) {
  const lit = litOf(beats.find((b) => b.emblem) ?? beats.at(-1));
  const g = canvas.getContext("2d");
  canvas.width = canvas.height = PX;
  if (!lit.length) return;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of lit) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const k = (PX - 12) / Math.max(x1 - x0, y1 - y0, 1e-6), r = Math.max(0.9, Math.min(2.4, 26 / Math.sqrt(lit.length)));
  g.globalCompositeOperation = "lighter";
  for (const [x, y, c] of lit) {
    g.fillStyle = `rgb(${c.map((v) => v | 0).join(" ")} / 0.85)`;
    g.beginPath(); g.arc(PX / 2 + (x - (x0 + x1) / 2) * k, PX / 2 - (y - (y0 + y1) / 2) * k, r, 0, 7); g.fill();
  }
}

/** Warteschlange der neuen Motive am linken Rand der Bühne. label: „Neu“; goto(segment) springt zum Motiv.
 * draw(occasion, queue, made, playing): queue = noch nicht gespielte neue Segmente in Spielreihenfolge, made = davon schon
 * gebaute (Segment → Bilder), playing = laufendes Segment. Während die Runde noch baut, kommen die Minis einzeln dazu; ein
 * Mini bleibt beim Weiterziehen des Reglers stehen und wird neu gezeichnet, sobald seine neue Fassung fertig ist. */
export function createMinis(stage, { label, goto }) {
  const box = document.createElement("div"), head = document.createElement("b"), list = document.createElement("div"), more = document.createElement("span");
  box.className = "cfg-minis"; box.setAttribute("role", "group"); box.setAttribute("aria-label", label);
  head.textContent = label; head.setAttribute("aria-hidden", "true");
  list.className = "cfg-minis-list"; more.className = "cfg-minis-more"; more.setAttribute("aria-hidden", "true");
  list.append(more); box.append(head, list); stage.append(box);
  const small = matchMedia("(max-width: 40em), (max-height: 32em)");
  let of = null, items = new Map(); // Segment → { b, beats }
  function item(seg, beats) {
    const known = items.get(seg);
    if (known && (!beats || known.beats === beats)) return known.b;
    const b = known?.b ?? document.createElement("button");
    if (!known) { b.type = "button"; b.append(document.createElement("canvas")); b.addEventListener("click", () => goto(seg)); }
    b.setAttribute("aria-label", beats[0].motif ?? "");
    drawMini(b.firstChild, beats);
    items.set(seg, { b, beats });
    return b;
  }
  function leave(seg, b) {
    items.delete(seg);
    b.classList.remove("is-playing"); b.classList.add("is-gone"); b.inert = true;
    setTimeout(() => b.remove(), 700);
  }
  return {
    draw(occasion, queue, made, playing) {
      if (of !== occasion) { of = occasion; items = new Map(); list.replaceChildren(more); }
      box.classList.toggle("is-on", queue.length > 0);
      if (!queue.length) return; // die letzten Minis blenden mit der Spalte aus
      const shown = queue.filter((seg) => made.has(seg) || items.has(seg)).slice(0, small.matches ? SHOWN_SMALL : SHOWN);
      for (const [seg, { b }] of [...items]) if (!shown.includes(seg)) leave(seg, b);
      const buttons = shown.map((seg) => item(seg, made.get(seg))), now = [...list.children].filter((b) => b !== more && !b.inert);
      if (buttons.some((b, i) => b !== now[i])) more.before(...buttons);
      shown.forEach((seg, i) => buttons[i].classList.toggle("is-playing", seg === playing));
      const left = queue.length > shown.length ? `+${queue.length - shown.length}` : "";
      if (more.textContent !== left) more.textContent = left;
    },
  };
}
