import type { Page } from '@playwright/test';

// Seit perf/show-renderer zeichnen die Show-Bühnen (show-field.js: Konfigurator, Teaser, Showfolgen) per WebGL2. Ein
// WebGL-Canvas hat keinen 2D-Kontext, und ohne preserveDrawingBuffer ist sein Puffer nach dem Zusammensetzen leer:
// toDataURL() liefert dann immer dasselbe leere Bild, und ein Vergleich „Bild steht still“ wäre immer wahr.
//
// readableCanvases() schaltet NUR im Test preserveDrawingBuffer ein, ohne die Zeichnung zu ändern. canvasData() liest
// danach die Pixel jedes Canvas (2D oder WebGL) mit Alpha, wie vorher getContext('2d').getImageData(). Die Punkte selbst
// (Lage, Farbe, Alpha) sind dieselben wie im Produkt; nur der Puffer bleibt zwischen zwei Bildern stehen.

/** Vor page.goto() aufrufen. Installiert window.__canvasData(canvas, x?, y?, w?, h?) → ImageData. */
export function readableCanvases(page: Page) {
  return page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: Record<string, unknown>) {
      if (type === 'webgl2' || type === 'webgl') options = { ...(options ?? {}), preserveDrawingBuffer: true };
      return (original as (t: string, o?: unknown) => RenderingContext | null).call(this, type, options);
    } as typeof original;
    const scratch = document.createElement('canvas');
    (window as unknown as { __canvasData: unknown }).__canvasData = (cv: HTMLCanvasElement, x = 0, y = 0, w = cv.width, h = cv.height) => {
      // Ein bereits angelegter 2D-Kontext wird direkt gelesen; bei WebGL liefert getContext('2d') null.
      const own = cv.getContext('2d');
      if (own) return own.getImageData(x, y, w, h);
      scratch.width = w; scratch.height = h;
      const g = scratch.getContext('2d', { willReadFrequently: true })!;
      g.clearRect(0, 0, w, h);
      g.drawImage(cv, x, y, w, h, 0, 0, w, h);
      return g.getImageData(0, 0, w, h);
    };
  });
}

/** Typ für die evaluate-Funktionen in den Specs. */
export type CanvasData = (cv: HTMLCanvasElement, x?: number, y?: number, w?: number, h?: number) => ImageData;
