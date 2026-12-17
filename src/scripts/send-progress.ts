// Sende-Ablauf des Anfrageformulars (Marc, 17.12.2026): Prüfung → Versand → Bestätigung als ein sichtbarer Vorgang am
// Senden-Knopf. Dieses Modul setzt nur Zustände (form[data-send], Beschriftung, Ansage); wie sie aussehen, steht je
// Variante in InquiryFormStyles.astro. Varianten und Entscheidungen: docs/sende-ablauf.md.
import { getMotionPolicy } from './motion-policy';

export type SendPhase = 'check' | 'wait' | 'send' | 'done';

const SVG = 'http://www.w3.org/2000/svg';
/** So lange steht der fertige Zustand (Verlauf geschlossen, „Gesendet“), bevor die Bestätigung ihn ablöst. */
export const DONE_HOLD = 420;

/** Beschriftung des Senden-Knopfs setzen, ohne das Label-Element mit seinen Breitenhaltern zu ersetzen. */
export function setSendLabel(button: HTMLButtonElement, text: string) {
  const label = button.querySelector<HTMLElement>('.send-label');
  if (label) label.textContent = text; else button.textContent = text;
}

/** Variante b: Kontur als SVG, damit Licht und Verlauf mit gleichmäßigem Tempo um den Knopf laufen. */
function ring(button: HTMLButtonElement) {
  let svg = button.querySelector<SVGSVGElement>('.send-ring');
  if (!svg) {
    svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'send-ring'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    const id = 'send-ring-grad';
    const grad = document.createElementNS(SVG, 'linearGradient');
    grad.id = id; grad.setAttribute('gradientUnits', 'userSpaceOnUse');
    for (const [offset, color] of [['0', 'var(--logo-amber)'], ['0.5', 'var(--logo-orchid)'], ['1', 'var(--cyan)']]) {
      const stop = document.createElementNS(SVG, 'stop'); stop.setAttribute('offset', offset); stop.style.stopColor = color; grad.append(stop);
    }
    const defs = document.createElementNS(SVG, 'defs'); defs.append(grad); svg.append(defs);
    for (const name of ['track', 'bar', 'spark']) {
      const rect = document.createElementNS(SVG, 'rect'); rect.setAttribute('class', `send-ring-${name}`);
      if (name === 'bar') rect.setAttribute('stroke', `url(#${id})`);
      svg.append(rect);
    }
    button.append(svg);
  }
  // Maße in Pixeln: die Kontur liegt mittig auf dem 1-px-Rand des Knopfs, ihr Umfang ist die Länge des Fortschritts
  const { width, height } = button.getBoundingClientRect();
  const radius = Math.max(0, parseFloat(getComputedStyle(button).borderTopLeftRadius) || 0);
  const w = Math.max(0, width - 1), h = Math.max(0, height - 1), r = Math.min(radius, w / 2, h / 2);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.querySelector('linearGradient')!.setAttribute('x2', String(width));
  for (const rect of svg.querySelectorAll('rect')) {
    rect.setAttribute('x', '0.5'); rect.setAttribute('y', '0.5'); rect.setAttribute('width', String(w)); rect.setAttribute('height', String(h)); rect.setAttribute('rx', String(r));
  }
  svg.style.setProperty('--len', `${(2 * (w + h) - 8 * r + 2 * Math.PI * r).toFixed(1)}px`);
}

export function sendProgress(form: HTMLElement, button: HTMLButtonElement) {
  const label = button.querySelector<HTMLElement>('.send-label');
  const live = form.querySelector<HTMLElement>('[data-send-live]');
  return {
    get active() { return form.dataset.send !== undefined; },
    /** Phase zeigen. `wait` = Cloudflare verlangt eine sichtbare Bestätigung; der Fortschritt bleibt stehen. */
    phase(next: SendPhase) {
      if (form.dataset.send === next) return;
      if (form.dataset.send === undefined) {
        // Breite des Knopfs festhalten, auch gegen das Dehnen in der Knopfzeile am Handy: „Anfrage mit Logo senden“ ist
        // länger als jede Phasenbeschriftung, und WebKit verteilte die Zeile nach dem Textwechsel kurz neu (7 px Sprung)
        button.style.boxSizing = 'border-box'; button.style.width = `${button.getBoundingClientRect().width}px`; button.style.flex = '0 0 auto';
        if (form.dataset.sendVariant === 'b') ring(button);
        void button.offsetWidth; // Ausgangszustand zeichnen, damit der erste Übergang bei 0 beginnt
      }
      form.dataset.send = next;
      const text = label?.dataset[next === 'wait' ? 'check' : next];
      if (label && text) label.textContent = text;
      if (live) live.textContent = live.dataset[next] ?? '';
    },
    /** Erfolg: den Vorgang sichtbar abschließen, dann übernimmt die Bestätigung. Ohne Bewegung ohne Wartezeit. */
    async done() {
      this.phase('done');
      const policy = getMotionPolicy();
      if (policy.reduced || policy.globalPaused) return;
      await new Promise((resolve) => setTimeout(resolve, DONE_HOLD));
    },
    /** Zurück in den Ruhezustand (Fehler, Abbruch); die Beschriftung setzt der Aufrufer (Logo oder nicht). */
    reset() {
      delete form.dataset.send;
      button.style.boxSizing = button.style.width = button.style.flex = '';
      if (live) live.textContent = '';
    },
  };
}
