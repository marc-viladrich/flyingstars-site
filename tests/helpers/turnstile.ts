import type { Page } from '@playwright/test';

// Turnstile ist ein Pflichtteil des Kontaktformulars (wird erst beim Absenden geladen). In Tests kommt es nie aus dem Netz:
// ohne window.turnstile bricht der Versand vor dem POST ab. Der Mock entspricht dem Typ `Turnstile` in
// src/scripts/contact-turnstile.ts: render() gibt das Token asynchron heraus.
export const isTurnstile = (url: URL) => url.hostname === 'challenges.cloudflare.com' && url.pathname === '/turnstile/v0/api.js';
export const turnstileMock = `window.turnstile = { render(el, opts) { setTimeout(() => opts.callback('test-token')); return 'w1'; }, remove() {} };`;
export const fulfillTurnstile = (route: Parameters<Parameters<Page['route']>[1]>[0]) =>
  route.fulfill({ status: 200, contentType: 'application/javascript', body: turnstileMock });

// Nur das Turnstile-Skript abfangen, alles andere bleibt unberührt
export const mockTurnstile = (page: Page) =>
  page.route((url) => isTurnstile(url), fulfillTurnstile);
