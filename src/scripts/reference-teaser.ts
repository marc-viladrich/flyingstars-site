// Steuerung der kuratierten Hero-Highlight-Teaser auf der Referenzen-Seite.
// Verträge:
// - Auf Touch-Geräten startet die mittlere sichtbare Karte nach kurzer Verweildauer.
// - Immer höchstens eine laufende Animation auf der gesamten Seite (inkl. Koordination mit Video-Karten).
// - Hover (mit kurzer Absichtsverzögerung), Tastaturfokus (:focus-visible + Escape) und Touch-/Klick-Knopf.
// - Respektiert prefers-reduced-motion, html.motion-paused, Save-Data, Tab-Sichtbarkeit und Filter.
import { createPlayback } from './video-controller.ts';
import { getMotionPolicy, subscribeMotionPolicy, type MotionPolicy } from './motion-policy.ts';

export const HOVER_INTENT_MS = 90;
export const REF_MEDIA_EVENT = 'flyingstars:ref-media-active';

export type TeaserMode = 'hover' | 'focus' | 'manual' | 'scroll';

export function teaserAutoAllowed(policy: MotionPolicy): boolean {
  return policy.pageVisible && !policy.globalPaused && !policy.reduced && !policy.saveData;
}

export function teaserManualAllowed(policy: MotionPolicy): boolean {
  return policy.pageVisible && !policy.globalPaused;
}

interface PlayerModule {
  loadTeaser: (src: string, opts?: { signal?: AbortSignal }) => Promise<unknown>;
  startTeaserPlayback: (opts: {
    canvas: HTMLCanvasElement;
    teaser: unknown;
    segments: HTMLElement[];
    onFirstFrame: () => void;
  }) => () => void;
}

interface InitOptions {
  loadPlayer?: () => Promise<PlayerModule>;
  hoverDelayMs?: number;
}

interface CardEntry {
  item: HTMLElement;
  card: HTMLElement;
  stage: Element;
  canvas: HTMLCanvasElement | null;
  video: HTMLVideoElement | null;
  button: HTMLButtonElement | null;
  segments: HTMLElement[];
  src: string;
  hovered: boolean;
  suppressedWhileHovered: boolean;
  hoverTimer: ReturnType<typeof setTimeout> | null;
}

export function initReferenceTeasers(
  root: ParentNode = document,
  {
    loadPlayer = () => import('./reference-teaser-player.mjs') as Promise<PlayerModule>,
    hoverDelayMs = HOVER_INTENT_MS,
  }: InitOptions = {},
): () => void {
  const cards = [...root.querySelectorAll<HTMLElement>('[data-reel-teaser]'), ...root.querySelectorAll<HTMLElement>('[data-loop-manual]')];
  if (!cards.length) return () => {};

  const entries: CardEntry[] = [];
  for (const card of cards) {
    const video = card.querySelector<HTMLVideoElement>('video.loop');
    const src = video?.dataset.src ?? card.dataset.reelTeaser;
    const canvas = card.querySelector<HTMLCanvasElement>('[data-teaser-canvas]');
    if (!src || (!canvas && !video)) continue;
    const item = (card.closest('.ref-item') as HTMLElement | null) ?? card;
    const button = item.querySelector<HTMLButtonElement>('[data-teaser-toggle]');
    const segments = [...card.querySelectorAll<HTMLElement>('[data-teaser-seg]')];
    entries.push({
      item,
      card,
      stage: card.querySelector('.img') ?? card,
      canvas,
      video,
      button,
      segments,
      src,
      hovered: false,
      suppressedWhileHovered: false,
      hoverTimer: null,
    });
  }
  if (!entries.length) return () => {};

  let policy: MotionPolicy = getMotionPolicy();
  let active: CardEntry | null = null;
  let activeMode: TeaserMode | null = null;
  let stopPlayback: (() => void) | null = null;
  let pendingAbort: AbortController | null = null;
  let generation = 0;
  const films = new Map<CardEntry, ReturnType<typeof createPlayback>>();
  let playerPromise: Promise<PlayerModule> | null = null;
  const cleanups: Array<() => void> = [];

  const syncButton = (entry: CardEntry, on: boolean) => {
    const btn = entry.button;
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(on));
    const aria = on ? btn.dataset.pauseAria : btn.dataset.playAria;
    if (aria) {
      btn.setAttribute('aria-label', aria);
      btn.title = aria;
    }
    const label = btn.querySelector<HTMLElement>('[data-teaser-label]');
    if (label) {
      const text = on ? btn.dataset.playingLabel : btn.dataset.idleLabel;
      if (text) label.textContent = text;
    }
  };

  const clearHoverTimer = (entry: CardEntry) => {
    if (entry.hoverTimer !== null) {
      clearTimeout(entry.hoverTimer);
      entry.hoverTimer = null;
    }
  };

  const stopActive = () => {
    generation++;
    pendingAbort?.abort();
    pendingAbort = null;
    const stop = stopPlayback;
    stopPlayback = null;
    if (active) {
      active.card.classList.remove('is-teaser-loading', 'is-teaser-playing', 'playing');
      active.item.classList.remove('is-teaser-active');
      syncButton(active, false);
      active = null;
      activeMode = null;
    }
    stop?.();
  };

  const startEntry = (entry: CardEntry, mode: TeaserMode) => {
    if (entry.item.hidden) return;
    if (mode === 'manual' ? !teaserManualAllowed(policy) : !teaserAutoAllowed(policy)) return;
    if (active === entry) {
      if (mode === 'manual') activeMode = 'manual';
      return;
    }

    stopActive();
    clearHoverTimer(entry);
    active = entry;
    activeMode = mode;
    const req = ++generation;

    entry.card.classList.add('is-teaser-loading');
    entry.item.classList.add('is-teaser-active');
    syncButton(entry, true);
    paused.delete(entry);

    document.dispatchEvent(new CustomEvent(REF_MEDIA_EVENT, { detail: { owner: entry.card } }));

    if (entry.video) {
      let film = films.get(entry);
      if (!film) {
        film = createPlayback(entry.video, {
          source: () => entry.src,
          onError: () => {
            films.get(entry)?.dispose();
            films.delete(entry);
          },
          onState: (playing) => {
            entry.card.classList.toggle('playing', playing);
            if (playing) entry.card.classList.remove('is-teaser-loading');
            else if (active === entry) { paused.add(entry); stopActive(); }
          },
        });
        films.set(entry,film);
      }
      stopPlayback = () => film.update(false);
      film.update(true);
      return;
    }
    const controller = new AbortController();
    pendingAbort = controller;
    const canvas = entry.canvas!;
    playerPromise ??= loadPlayer().catch((err) => {
      playerPromise = null;
      throw err;
    });

    void playerPromise
      .then((mod) => mod.loadTeaser(entry.src, { signal: controller.signal }).then((teaser) => ({ mod, teaser })))
      .then(({ mod, teaser }) => {
        if (req !== generation || active !== entry || entry.item.hidden) return;
        pendingAbort = null;
        stopPlayback = mod.startTeaserPlayback({
          canvas,
          teaser,
          segments: entry.segments,
          onFirstFrame: () => {
            if (req !== generation || active !== entry) return;
            entry.card.classList.remove('is-teaser-loading');
            entry.card.classList.add('is-teaser-playing');
          },
        });
      })
      .catch(() => {
        if (req !== generation || active !== entry) return;
        paused.add(entry);
        stopActive();
      });
  };

  // Nur sichtbare Bilder vermessen. Bei zwei vollständig sichtbaren Karten
  // entscheidet die Nähe zur Viewportmitte mit etwas Spielraum beim Scrollen.
  const touch = matchMedia('(hover: none), (pointer: coarse)');
  const visible = new Set<CardEntry>();
  const stages = new Map(entries.map(e => [e.stage, e]));
  const paused = new Set<CardEntry>();
  let queued: CardEntry | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let frame = 0;
  const cancelStart = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    queued = null;
  };
  const pick = () => {
    if (!touch.matches || !teaserAutoAllowed(policy) || (active && activeMode !== 'scroll')) return null;
    const center = window.innerHeight / 2;
    let best = null, distance = Infinity;
    for (const entry of visible) {
      if (entry.item.hidden) continue;
      const rect = entry.stage.getBoundingClientRect();
      const shown = Math.min(rect.bottom,window.innerHeight) - Math.max(rect.top,0);
      if (!rect.height || shown < rect.height*(active === entry ? .55 : .75)) continue;
      const delta = Math.abs((rect.top+rect.bottom)/2-center) - (active === entry ? 24 : 0);
      if (delta < distance) { best = entry; distance = delta; }
    }
    return best && paused.has(best) ? null : best;
  };
  const selectVisible = () => {
    frame = 0;
    const next = pick();
    if (active && activeMode === 'scroll' && active !== next) stopActive();
    if (next === queued) return;
    cancelStart();
    if (!next || next === active) return;
    queued = next;
    // Beim schnellen Durchwischen keine Downloads für übersprungene Karten.
    timer = setTimeout(() => {
      timer = null;
      queued = null;
      if (pick() === next) startEntry(next, 'scroll');
    }, hoverDelayMs);
  };
  const schedule = () => {
    if (!frame && (touch.matches || activeMode === 'scroll') && typeof requestAnimationFrame === 'function')
      frame = requestAnimationFrame(selectVisible);
  };
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(hits => {
    for (const hit of hits) {
      const entry = stages.get(hit.target);
      if (!entry) continue;
      if (hit.isIntersecting) visible.add(entry);
      else {
        visible.delete(entry);
        paused.delete(entry);
        if (active === entry) stopActive();
      }
    }
    schedule();
  }, { threshold: [0, .55, .75, 1] });
  stages.forEach((_, stage) => observer?.observe(stage));
  touch.addEventListener('change', schedule);
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('resize', schedule);
  cleanups.push(() => {
    observer?.disconnect();
    touch.removeEventListener('change', schedule);
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    cancelStart();
    if (frame) cancelAnimationFrame(frame);
  });

  const isKeyboardFocus = (el: Element | null) => {
    if (!el) return false;
    try {
      return el.matches(':focus-visible');
    } catch {
      return document.documentElement.dataset.input === 'keyboard';
    }
  };

  for (const entry of entries) {
    const onPointerEnter = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      entry.hovered = true;
      if (entry.suppressedWhileHovered || !teaserAutoAllowed(policy)) return;
      if (active === entry) return;
      clearHoverTimer(entry);
      if (hoverDelayMs <= 0) {
        startEntry(entry, 'hover');
        return;
      }
      entry.hoverTimer = setTimeout(() => {
        entry.hoverTimer = null;
        if (entry.hovered && !entry.suppressedWhileHovered && teaserAutoAllowed(policy)) {
          startEntry(entry, 'hover');
        }
      }, hoverDelayMs);
    };

    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      entry.hovered = false;
      entry.suppressedWhileHovered = false;
      clearHoverTimer(entry);
      if (active === entry && activeMode === 'hover') stopActive();
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Element | null;
      if (!isKeyboardFocus(target)) return;
      if (!teaserAutoAllowed(policy)) return;
      if (active === entry) return;
      startEntry(entry, 'focus');
    };

    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next && entry.item.contains(next)) return;
      if (active === entry && activeMode === 'focus') stopActive();
    };

    const onToggleClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      clearHoverTimer(entry);
      if (active === entry) {
        paused.add(entry);
        if (entry.hovered) entry.suppressedWhileHovered = true;
        stopActive();
      } else {
        entry.suppressedWhileHovered = false;
        startEntry(entry, 'manual');
      }
    };

    entry.item.addEventListener('pointerenter', onPointerEnter);
    entry.item.addEventListener('pointerleave', onPointerLeave);
    entry.item.addEventListener('focusin', onFocusIn);
    entry.item.addEventListener('focusout', onFocusOut);
    entry.button?.addEventListener('click', onToggleClick);
    cleanups.push(() => {
      clearHoverTimer(entry);
      entry.item.removeEventListener('pointerenter', onPointerEnter);
      entry.item.removeEventListener('pointerleave', onPointerLeave);
      entry.item.removeEventListener('focusin', onFocusIn);
      entry.item.removeEventListener('focusout', onFocusOut);
      entry.button?.removeEventListener('click', onToggleClick);
    });
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && active) {
      paused.add(active);
      if (active.hovered) active.suppressedWhileHovered = true;
      stopActive();
    }
  };
  document.addEventListener('keydown', onKeyDown);

  const onOtherMedia = (event: Event) => {
    const owner = (event as CustomEvent<{ owner?: HTMLElement }>).detail?.owner;
    if (active && owner !== active.card) stopActive();
  };
  document.addEventListener(REF_MEDIA_EVENT, onOtherMedia);

  const onFiltered = () => {
    if (active && active.item.hidden) stopActive();
    schedule();
  };
  document.addEventListener('flyingstars:refs-filtered', onFiltered);

  const unsubscribePolicy = subscribeMotionPolicy((nextPolicy) => {
    policy = nextPolicy;
    schedule();
    if (!active) return;
    if (!teaserManualAllowed(policy)) {
      stopActive();
    } else if (activeMode !== 'manual' && !teaserAutoAllowed(policy)) {
      stopActive();
    }
  });

  return () => {
    stopActive();
    unsubscribePolicy();
    films.forEach(film => film.dispose());
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener(REF_MEDIA_EVENT, onOtherMedia);
    document.removeEventListener('flyingstars:refs-filtered', onFiltered);
    for (const fn of cleanups) fn();
  };
}
