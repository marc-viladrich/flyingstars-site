// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import {cssMedia} from './scripts/css-media.mjs';
import {browserUiKeyGuard} from './scripts/browser-ui-keys.mjs';
import {routeBrowserUi,editorBrowserUi} from './scripts/browser-ui-graph.mjs';
import {routeCss} from './scripts/route-css.mjs';
import {contactPhpData} from './scripts/contact-php-build.mjs';
import {sitemapStyle} from './scripts/sitemap-style.mjs';
import {unresolvedTokens} from './scripts/unresolved-tokens.mjs';
const markerIntegration='astro-frontend-editor/astro/markers';
// Editor-Vorschaubuild (AFE_MODE=editor, nur für den Editor, nie öffentlich): Feldmarker an, und alles weg, was nur die
// ausgelieferte Site braucht. CSS-Zuschnitt je Route, Routen-Wörterbücher, PHP-Formulardaten, Sitemap und Bildumrechnung
// (auch die OG-Bilder unter /og/) kosten im Editor Minuten, ohne dass ein Mensch dort etwas davon sieht. Ohne AFE_MODE
// bleibt der öffentliche Build exakt wie bisher.
const isEditor=process.env.AFE_MODE==='editor';
const editorIntegrations=isEditor?[(await import(markerIntegration)).default(),editorBrowserUi()]:[];
import {sitemapOptions} from './src/i18n/sitemap.mjs';
const publicIntegrations=isEditor?[]:[routeCss(), routeBrowserUi(), contactPhpData(), sitemap(sitemapOptions()), sitemapStyle(), unresolvedTokens()];
import {DEFAULT_BUILD_ORIGIN,mediaHosts} from './src/site-policy.mjs';
import { LOCALES } from './src/i18n/routing.mjs';

// SITE_URL und MEDIA_HOST kommen aus der Umgebung (lokal .env, in CI als Variable),
// damit dieselbe Codebasis für Preview und Produktion gebaut werden kann.
const site = process.env.SITE_URL ?? DEFAULT_BUILD_ORIGIN;
const mediaHost = process.env.MEDIA_HOST ?? 'media.example.invalid';

export default defineConfig({
  site,
  output: 'static',
  trailingSlash: 'always',
  cacheDir: process.env.FLYINGSTARS_IMAGE_CACHE_DIR ?? './.astro/cache',
  i18n: { defaultLocale: 'de', locales: [...LOCALES], routing: { prefixDefaultLocale: false } },
  devToolbar: { enabled: !isEditor },
  integrations: [...editorIntegrations, ...publicIntegrations],
  image: {
    ...((isEditor || process.env.FLYINGSTARS_OFFLINE_MEDIA === '1') ? { service: { entrypoint: 'astro/assets/services/noop' } } : {}),
    // Nur der zentrale Medienspeicher darf als Remote-Bildquelle dienen.
    remotePatterns: mediaHosts(mediaHost).map((hostname) => ({ protocol: 'https', hostname })),
  },
  build: { inlineStylesheets: 'auto', concurrency: 4 },
  // Lokal leitet Tailscale den Dev-Port (4391) aufs Handy weiter und belegt ihn dafür auf der Tailnet-Adresse. Vite hält
  // den Port dann für belegt und weicht aus; mit STRICT_PORT=1 bindet es trotzdem an 127.0.0.1:4391.
  // Worker als ES-Module bauen (alle Worker starten mit { type: 'module' }): im Standardformat IIFE kann Rollup nicht
  // aufteilen und zieht jeden dynamischen Import der Aufgabenliste in ein Bündel. Der Szenen-Worker (scenes/compute.js)
  // lud so beim Start der Preisseite 200 kB (73 kB gz) für Kranz, Countdown, Tanz und Kundenlogos auf einmal; als ES-Modul
  // holt er nur die Teile der Aufgaben, die gerade gerechnet werden (tests/show-start-budget.spec.ts).
  vite: { plugins: [browserUiKeyGuard()], worker: { format: 'es' }, css: { postcss: { plugins: [cssMedia()] } }, cacheDir: '.astro/vite', server: { strictPort: process.env.STRICT_PORT === '1' } },
  // Keine Astro-Weiterleitungen: Alle alten und früheren URLs leiten als echte 301 in einem Sprung weiter
  // (public/.htaccess, public/_redirects, docs/url-struktur.md). Astro legte dafür Ordner mit meta refresh an, an deren
  // slashlose Form der Hetzner-Front-Controller erst einen Schrägstrich hängte (zwei Sprünge).
});
