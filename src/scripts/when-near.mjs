import { afterLayoutMotion } from './layout-motion.mjs';

/** Load an optional enhancement near its element, or as soon as someone interacts.
 * Concurrent triggers share a promise; a failed download can be retried. */
const observerDefaults = { rootMargin: '600px 0px' };
export function whenNear(element, load, { rootMargin = observerDefaults.rootMargin } = {}) {
  let pending;
  let observer;
  let near = false;
  const events = ['focusin', 'pointerenter', 'pointerdown'];
  const cleanup = () => {
    near = false;
    observer?.disconnect();
    events.forEach((event) => element.removeEventListener(event, trigger));
  };
  const go = () => {
    if (!pending) pending = Promise.resolve().then(load).then((value) => {
      cleanup();
      return value;
    }, (error) => {
      pending = undefined;
      throw error;
    });
    return pending;
  };
  const trigger = () => { void go().catch((error) => console.warn('Optional enhancement could not load', error)); };
  events.forEach((event) => element.addEventListener(event, trigger, { passive: true }));
  if ('IntersectionObserver' in globalThis) {
    const loadIfNear = () => { if (near) trigger(); };
    observer = new IntersectionObserver((entries) => {
      near = entries[entries.length - 1].isIntersecting;
      if (near) afterLayoutMotion(loadIfNear);
    }, { rootMargin });
    observer.observe(element);
  } else trigger();
  return go;
}

/** Load a chain of modules one stage per task (Runde 6, 18.11.2026): evaluating a large module graph in one go was a long
 * task (> 50 ms at 4× CPU throttling) right when a section came near. Each loader runs after the previous one has finished
 * and the main thread got a turn; returns the value of the last loader. */
export async function importInStages(...loaders) {
  let value;
  for (const [i, load] of loaders.entries()) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 0));
    value = await load();
  }
  return value;
}

/** Resolves once the page has loaded and its high-priority images (the LCP candidates) are decoded and painted (two
 * frames later). WebKit often paints the hero still only after `load`; an engine requested in that frame counts as
 * loading before the LCP (tests/landing-hero-show.spec.ts). Runde 20f. */
export function afterHeroPaint() {
  const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise((res) => addEventListener('load', () => res(), { once: true }));
  return loaded
    .then(() => Promise.all([...document.querySelectorAll('img[fetchpriority="high"]')].map((img) => img.decode().catch(() => undefined))))
    .then(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res()))));
}
