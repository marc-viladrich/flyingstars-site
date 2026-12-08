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
};

type Turnstile = {
  render(container: HTMLElement, options: WidgetOptions): string;
  remove(id: string): void;
};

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

export function contactTurnstile(container: HTMLElement, locale: string) {
  const sitekey = container.dataset.turnstile ?? '';
  if (!sitekey) return;

  let active = false;
  let current: ReturnType<typeof render> | undefined;

  function render(api: Turnstile) {
    let token = '';
    let expiresAt = 0;
    let failed = false;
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
        expiresAt = Date.now() + 300_000;
        onToken?.(value);
      },
      'expired-callback': () => { token = ''; },
      'error-callback': () => { fail(); return true; },
      'timeout-callback': fail,
    });
    return {
      get failed() { return failed; },
      get waiting() { return onFailure !== undefined; },
      getToken() {
        if (failed) return Promise.reject(new Error('Turnstile challenge failed'));
        if (token && Date.now() < expiresAt) return Promise.resolve(token);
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
    widget?.remove();
  }

  return {
    showStep(index: number) {
      active = index === 1;
      // Laden und Prüfen erst beim Absenden (getToken), nicht beim Öffnen von Schritt 2: Die Prüfung blockiert in
      // WebKit/Safari den Hauptthread bis zu ~1,5 s, und der Himmel über dem Formular ruckelt sonst genau beim
      // Schrittwechsel (Marc, 03.12.2026; gemessen: ohne Turnstile längster Frame 39 ms, mit 1.454 ms). Ein schon
      // vorhandenes Widget bleibt beim erneuten Weiter bestehen; Zurück bricht einen laufenden Versandversuch ab.
      if (!active && current?.waiting) discard();
    },
    async getToken() {
      let widget: typeof current;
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
