// Ambient-Reels teilen Quelle, Sichtbarkeit und Motion-Policy mit Anlass-Hero und Referenzkarten.
// Startseiten-Hero am Handy (Marc, 21.11.2026): runder Play/Pause-Knopf ohne Beschriftung wie im Anlass-Seitenkopf, damit
// alle Videos am Handy gleich bedienbar sind. Mit Knopf läuft der Controller als 'manual': ohne Wahl verhält er sich wie
// 'ambient' (videoWanted), die Wahl des Knopfes hat Vorrang; die globale Pause bleibt verbindlich.
import { createVideoController, resolveVideoSource } from './video-controller.ts';
import { mountResponsiveHero } from './responsive-hero.ts';
import { selectCaseHeroEntry, type CaseHeroSource } from './hero-video-sizing.ts';

const REEL_SOURCE_ATTRS = ['data-src', 'data-src-small', 'data-reel-sources', 'data-case-reel-sources', 'data-av1', 'data-av1-small'] as const;

export const reelKey = (reel: HTMLVideoElement) => [
  reel.dataset.caseReelSources,
  reel.dataset.reelSources,
  reel.dataset.src,
  reel.dataset.srcSmall,
  reel.dataset.av1,
  reel.dataset.av1Small,
].join('\0');

function mountCaseHero(reel: HTMLVideoElement, host: HTMLElement, sources: CaseHeroSource[], signal: AbortSignal) {
  const select = () => {
    const { width, height } = reel.getBoundingClientRect();
    return selectCaseHeroEntry(sources, width, height, getComputedStyle(reel).objectFit, devicePixelRatio);
  };
  let selected = select();
  const controller = createVideoController(reel, {
    host, trigger: 'ambient', source: () => (selected ? resolveVideoSource(selected.src, selected.preferred) : ''),
    onState: on => { if (on) host.classList.add('reel-on'); },
    onError: () => host.classList.remove('reel-on'),
  });
  const resize = () => {
    const next = select();
    if (next?.src === selected?.src) return;
    selected = next;
    host.classList.remove('reel-on');
    controller.refreshSource();
  };
  const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(resize);
  ro?.observe(reel);
  window.addEventListener('resize', resize, { signal });
  return {
    dispose: () => {
      ro?.disconnect();
      controller.dispose();
    },
  };
}

const mounted = new Map<HTMLVideoElement, { key: string; dispose: () => void }>();

function mountReel(reel: HTMLVideoElement) {
  const host = reel.closest<HTMLElement>('[data-reel-host]') ?? reel.parentElement;
  if (!host) return;
  const key = reelKey(reel);
  const ac = new AbortController();
  let disposed = false;
  let innerDispose: (() => void) | undefined;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    ac.abort();
    innerDispose?.();
    innerDispose = undefined;
    delete reel.dataset.reelLive;
    host.classList.remove('reel-on');
    host.classList.remove('reel-playing');
    if (reel.getAttribute?.('src') !== null || reel.src) {
      reel.removeAttribute?.('src');
      reel.load?.();
    }
  };
  mounted.set(reel, { key, dispose });
  reel.dataset.reelLive = 'true';

  if (reel.dataset.caseReelSources) {
    try {
      const controller = mountCaseHero(reel, host, JSON.parse(reel.dataset.caseReelSources), ac.signal);
      innerDispose = controller.dispose;
    } catch {
      host.classList.remove('reel-on');
    }
    return;
  }

  const btn = host.querySelector<HTMLButtonElement>('[data-hero-toggle]');
  const trigger = btn ? 'manual' : 'ambient';
  const show = (on: boolean) => {
    host.classList.toggle('reel-playing', on);
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', (on ? btn.dataset.labelPause : btn.dataset.labelPlay) ?? '');
  };
  const bindToggle = (controller: { setChoice: (value: boolean | null) => void }) => {
    if (!btn || disposed) return;
    btn.hidden = false;
    btn.addEventListener('click', () => controller.setChoice(!host.classList.contains('reel-playing')), { signal: ac.signal });
  };

  if (reel.dataset.reelSources) {
    let sources;
    try {
      sources = JSON.parse(reel.dataset.reelSources);
    } catch {
      host.classList.remove('reel-on');
      return;
    }
    void mountResponsiveHero(reel, sources, { trigger, onState: show }).then((controller) => {
      if (disposed || !reel.isConnected) {
        controller.dispose();
        return;
      }
      innerDispose = controller.dispose;
      bindToggle(controller);
    }).catch(() => {
      if (!disposed) {
        host.classList.remove('reel-on');
        host.classList.remove('reel-playing');
      }
    });
    return;
  }

  const controller = createVideoController(reel, {
    host, trigger,
    onState: (on) => { if (on) host.classList.add('reel-on'); show(on); },
    onError: () => host.classList.remove('reel-on'),
  });
  innerDispose = controller.dispose;
  bindToggle(controller);
}

export function syncReels(root: ParentNode = document) {
  for (const [reel, entry] of [...mounted]) {
    if (!reel.isConnected || reelKey(reel) !== entry.key) {
      mounted.delete(reel);
      entry.dispose();
    }
  }
  root.querySelectorAll<HTMLVideoElement>('video[data-reel]').forEach((reel) => {
    if (reel.isConnected && !mounted.has(reel)) mountReel(reel);
  });
}

export function observeReels(target: Node | null = typeof document !== 'undefined' ? document.body : null, root: ParentNode = document) {
  if (!target || typeof MutationObserver === 'undefined') return () => {};
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      syncReels(root);
    });
  };
  const observer = new MutationObserver(schedule);
  observer.observe(target, { childList: true, subtree: true, attributes: true, attributeFilter: [...REEL_SOURCE_ATTRS] });
  return () => observer.disconnect();
}

if (typeof document !== 'undefined' && typeof addEventListener === 'function') {
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    syncReels();
    observeReels();
  };
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
