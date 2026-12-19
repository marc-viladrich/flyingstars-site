// Himmel und Schriftstärke, siehe docs/himmel.md
import { staerke } from './staerke';
import { STAGES } from './buehnen';

import type { FolgeLoader } from './schwarm';

export function initHimmel(loadFolge?: FolgeLoader) {
  // Erst nach dem Laden der Überschriftenschrift messen.
  (document.fonts?.ready ?? Promise.resolve()).then(staerke);

  const root = document.documentElement;
  if (root.hasAttribute('data-static-scenes')) {
    // Bewegung erst in der Vorschau starten.
    const paint = async (options = {}) => (await import('./scene-poster.mjs')).paintPosters(document, options);
    Object.assign(window, {flyingStarsPosters:paint});
    void paint().catch(error => console.warn('Standbild nicht verfügbar', error));
    document.addEventListener('flyingstars:scenes-live', () => initHimmel(loadFolge), {once:true});
    return;
  }
  if (!loadFolge && document.querySelector('[data-reel-order]')) {
    loadFolge = async (...args) => (await import('./folge-laden')).loadFolge(...args);
  }
  let go = false;
  const start = () => {
    if (go) return; go = true;
    import('./schwarm').then(async ({ initSchwarm }) => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (!root.hasAttribute('data-static-scenes')) initSchwarm(loadFolge);
    }).catch((e) => console.warn('Himmel nicht verfügbar:', e));
  };
  const idle = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 150));
  const afterFirstView = (then: () => void) => {
    const reel = document.querySelector<HTMLVideoElement>('video[data-reel]');
    let done = false;
    const ready = () => { if (!done) { done = true; idle(then); } };
    if (reel && !document.documentElement.classList.contains('motion-paused')) {
      if (reel.readyState >= 3 && !reel.paused) ready();
      else reel.addEventListener('playing', ready, { once: true });
      setTimeout(ready, 2500);
    } else setTimeout(ready, 1500);
  };
  const stages = [...document.querySelectorAll(STAGES)];
  if (!stages.length) return;
  let near = false, cleared = false;
  const maybe = () => { if (near && cleared) start(); };
  let io: IntersectionObserver | null = null;
  const watch = (rootMargin: string) => {
    io?.disconnect();
    io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { near = true; io?.disconnect(); io = null; maybe(); }
    }, { rootMargin });
    stages.forEach((el) => io!.observe(el));
  };
  watch(scrollY > 0 ? '200% 0px 200% 0px' : '0px');
  const clear = () => { cleared = true; maybe(); };
  addEventListener('scroll', () => {
    if (!near) watch('200% 0px 200% 0px');
    clear();
  }, { once: true, passive: true });
  if (document.readyState === 'complete') afterFirstView(clear); else addEventListener('load', () => afterFirstView(clear), { once: true });
}
