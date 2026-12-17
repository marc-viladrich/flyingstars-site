const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type WidgetOptions = {
  sitekey: string;
  appearance: 'interaction-only';
  size: 'flexible';
  theme: 'dark';
  language: string;
  'response-field': false;
  retry: 'never';
  'refresh-expired': 'auto';
  'refresh-timeout': 'manual';
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => true;
  'timeout-callback': () => void;
  'before-interactive-callback': () => void;
  'after-interactive-callback': () => void;
};

type Turnstile = {
  render(container: HTMLElement, options: WidgetOptions): string;
  remove(id: string): void;
  reset?(id: string): void;
};

// Ein Token gilt 300 s und genau einmal. Für den Versand zählt er nur, solange Zeit für Übertragung und Prüfung am Server
// bleibt; danach wird vor dem Senden neu geprüft.
const TOKEN_LIFETIME = 300_000;
const TOKEN_MARGIN = 30_000;

let scriptReady: Promise<Turnstile> | undefined;
function loadScript() {
  scriptReady ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error('Turnstile script unavailable'));
    };
    const timer = setTimeout(fail, 15_000);
    script.src = SCRIPT_URL;
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      const api = (window as Window & { turnstile?: Turnstile }).turnstile;
      if (!api) return fail();
      clearTimeout(timer);
      resolve(api);
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    scriptReady = undefined;
    throw error;
  });
  return scriptReady;
}

export function contactTurnstile(container: HTMLElement, locale: string, hooks: { interactive?: (open: boolean) => void } = {}) {
  const sitekey = container.dataset.turnstile ?? '';
  if (!sitekey) return;

  let active = false;
  let current: ReturnType<typeof render> | undefined;
  // Vorab-Prüfung (Marc, 17.12.2026): höchstens eine je Widget, still. Solange niemand auf Senden getippt hat, bleibt der
  // Platz des Widgets zu (data-quiet, ContactForm.astro), auch wenn Cloudflare eine sichtbare Prüfung verlangt; die läuft
  // dann in ihr Zeitlimit, und das Senden prüft wie bisher neu.
  let warmed = false;
  const quiet = (on: boolean) => { container.toggleAttribute?.('data-quiet', on); container.toggleAttribute?.('inert', on); };

  function render(api: Turnstile) {
    let token = '';
    let expiresAt = 0;
    let failed = false;
    let interactive = false;
    let onToken: ((value: string) => void) | undefined;
    let onFailure: (() => void) | undefined;
    const fail = () => {
      failed = true;
      token = '';
      onFailure?.();
    };
    const id = api.render(container, {
      sitekey, appearance: 'interaction-only', size: 'flexible', theme: 'dark', language: locale,
      'response-field': false, retry: 'never', 'refresh-expired': 'auto', 'refresh-timeout': 'manual',
      callback(value) {
        if (failed) return;
        token = value;
        expiresAt = Date.now() + TOKEN_LIFETIME;
        onToken?.(value);
      },
      'expired-callback': () => { token = ''; },
      'error-callback': () => { fail(); return true; },
      'timeout-callback': fail,
      'before-interactive-callback': () => { interactive = true; hooks.interactive?.(true); },
      'after-interactive-callback': () => { interactive = false; hooks.interactive?.(false); },
    });
    const fresh = () => token !== '' && Date.now() < expiresAt - TOKEN_MARGIN;
    return {
      get failed() { return failed; },
      get waiting() { return onFailure !== undefined; },
      get ready() { return !failed && fresh(); },
      get interactive() { return interactive; },
      getToken() {
        if (failed) return Promise.reject(new Error('Turnstile challenge failed'));
        if (fresh()) return Promise.resolve(token);
        // Abgelaufen oder zu knapp vor dem Ablauf: verwerfen und neu prüfen (Turnstile erneuert selbst erst nach dem Ablauf)
        if (token) { token = ''; api.reset?.(id); }
        return new Promise<string>((resolve, reject) => {
          const timer = setTimeout(fail, 300_000);
          const cleanup = () => {
            clearTimeout(timer);
            onToken = onFailure = undefined;
          };
          onToken = (value) => { cleanup(); resolve(value); };
          onFailure = () => { cleanup(); reject(new Error('Turnstile challenge failed')); };
        });
      },
      remove() { fail(); api.remove(id); },
    };
  }

  async function prepare() {
    const api = await loadScript();
    if (!active) return;
    if (current?.failed) discard();
    current ??= render(api);
    return current;
  }

  function discard() {
    const widget = current;
    current = undefined;
    warmed = false;
    quiet(false);
    widget?.remove();
  }

  return {
    showStep(index: number) {
      active = index === 1;
      // Laden und Prüfen erst beim Absenden (getToken), nicht beim Öffnen von Schritt 2: Die Prüfung blockiert in
      // WebKit/Safari den Hauptthread bis zu ~1,5 s, und der Himmel über dem Formular ruckelt sonst genau beim
      // Schrittwechsel (Marc, 03.12.2026; gemessen: ohne Turnstile längster Frame 39 ms, mit 1.454 ms). Ein schon
      // vorhandenes Widget bleibt beim erneuten Weiter bestehen; Zurück bricht einen laufenden Versandversuch ab.
      // Seit 17.12.2026 startet die Prüfung still nach der ersten Eingabe in Schritt 2 (prewarm), weiterhin nicht beim
      // Schrittwechsel selbst.
      if (!active && current?.waiting) discard();
    },
    /** Still vorab prüfen. Mehrfache Aufrufe (jeder Tastendruck) starten genau eine Prüfung; ein Fehlschlag wartet auf das Senden. */
    prewarm() {
      if (!active || warmed || current) return;
      warmed = true;
      quiet(true);
      // Schritt vor dem Laden wieder verlassen: nichts gerendert, die nächste Eingabe in Schritt 2 darf erneut anstoßen.
      // Skript nicht erreichbar: kein zweiter stiller Versuch, das Senden prüft wie bisher selbst.
      void prepare().then((widget) => { if (!widget) { warmed = false; quiet(false); } }, () => { quiet(false); });
    },
    /** Liegt jetzt ein gültiger Token bereit? Dann entfällt die Prüfphase beim Senden. */
    get ready() { return active && !!current?.ready; },
    /** Wartet das Widget gerade auf eine sichtbare Bestätigung (nach einer stillen Vorab-Prüfung erst beim Senden zu sehen)? */
    get interactive() { return !!current?.interactive; },
    async getToken() {
      let widget: typeof current;
      quiet(false);
      try {
        if (active) widget = await prepare();
        if (!active || !widget) throw new Error('Turnstile step closed');
        return await widget.getToken();
      } catch {
        if (widget && current === widget) discard();
        throw new Error('Turnstile verification unavailable');
      }
    },
    discard,
  };
}
