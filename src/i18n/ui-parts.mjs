/**
 * Texte nachgeladener Module. Jede Seite lädt nur das kleine Grundwörterbuch (Base.astro); die Texte der Szenen und des
 * Konfigurators stehen je Sprache in eigenen Dateien und kommen erst mit dem Code, der sie braucht.
 *
 *   withTexts('ui:szenen', () => import(…))   // show-scenes.js
 *
 * lädt den Teil und führt danach den Import aus. scripts/browser-ui-graph.mjs liest dieselbe Kennung aus dem gebauten Code
 * und legt die Texte aller darüber erreichten Module in genau diesen Teil; ohne Kennung landen sie im Grundwörterbuch.
 * Mehrere Teile mit „+“. Im Dev-Server und im Editor steht alles im Grundwörterbuch, dann entfällt das Nachladen.
 */
const loading = new Map();

function part(name) {
  const address = globalThis.__FS_UI_PARTS__?.[name];
  if (!address) return Promise.resolve();
  if (!loading.has(name)) loading.set(name, new Promise((resolve, reject) => {
    // klassisches Skript wie das Grundwörterbuch (kein Top-Level-await, WebKit-Bug 242740)
    const script = document.createElement('script');
    script.src = address;
    script.onload = () => resolve();
    script.onerror = () => {
      loading.delete(name); // der nächste Versuch lädt neu
      script.remove();
      reject(new Error(`UI-Wörterbuch ${name} konnte nicht laden`));
    };
    document.head.append(script);
  }));
  return loading.get(name);
}

/** Lädt die Teile, ohne auf sie warten zu müssen (parallel zum ersten Modul einer Kette). @param {string} mark */
export const loadTexts = (mark) => Promise.all(mark.replace(/^ui:/, '').split('+').map(part));

/** @template T @param {string} mark @param {() => Promise<T>} load @returns {Promise<T>} */
export const withTexts = (mark, load) => loadTexts(mark).then(load);
