// Steuerung der kuratierten Hero-Highlight-Teaser auf der Referenzen-Seite.
// Verträge:
// - Kein Autoplay und keine Netzwerkanfragen beim Laden (weder Desktop noch Touch).
// - Immer höchstens eine laufende Animation auf der gesamten Seite (inkl. Koordination mit Video-Karten).
// - Hover (mit kurzer Absichtsverzögerung), Tastaturfokus (:focus-visible + Escape) und Touch-/Klick-Knopf.
// - Respektiert prefers-reduced-motion, html.motion-paused, Save-Data, Tab-Sichtbarkeit und Filter.
import { getMotionPolicy, subscribeMotionPolicy, type MotionPolicy } from './motion-policy.ts';

export const HOVER_INTENT_MS = 90;
export const REF_MEDIA_EVENT = 'flyingstars:ref-media-active';

export type TeaserMode = 'hover' | 'focus' | 'manual';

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
  canvas: HTMLCanvasElement;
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
  const cards = [...root.querySelectorAll<HTMLElement>('[data-reel-teaser]')];
  if (!cards.length) return () => {};

  const entries: CardEntry[] = [];
  for (const card of cards) {
    const src = card.dataset.reelTeaser;
    const canvas = card.querySelector<HTMLCanvasElement>('[data-teaser-canvas]');
    if (!src || !canvas) continue;
    const item = (card.closest('.ref-item') as HTMLElement | null) ?? card;
    const button = item.querySelector<HTMLButtonElement>('[data-teaser-toggle]');
    const segments = [...card.querySelectorAll<HTMLElement>('[data-teaser-seg]')];
    entries.push({
      item,
      card,
      canvas,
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
  let visibilityObserver: IntersectionObserver | null = null;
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

  const unwatchVisibility = () => {
    visibilityObserver?.disconnect();
    visibilityObserver = null;
  };

  const stopActive = () => {
    generation++;
    pendingAbort?.abort();
    pendingAbort = null;
    stopPlayback?.();
    stopPlayback = null;
    unwatchVisibility();
    if (active) {
      active.card.classList.remove('is-teaser-loading', 'is-teaser-playing');
      active.item.classList.remove('is-teaser-active');
      syncButton(active, false);
      active = null;
      activeMode = null;
    }
  };

  const watchActiveVisibility = (entry: CardEntry) => {
    unwatchVisibility();
    if (typeof IntersectionObserver === 'undefined') return;
    visibilityObserver = new IntersectionObserver(
      (list) => {
        const hit = list.at(-1);
        if (hit && !hit.isIntersecting && active === entry) stopActive();
      },
      { threshold: 0.05 },
    );
    visibilityObserver.observe(entry.card);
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
    const controller = new AbortController();
    pendingAbort = controller;

    entry.card.classList.add('is-teaser-loading');
    entry.item.classList.add('is-teaser-active');
    syncButton(entry, true);
    watchActiveVisibility(entry);

    document.dispatchEvent(new CustomEvent(REF_MEDIA_EVENT, { detail: { owner: entry.card } }));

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
          canvas: entry.canvas,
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
        stopActive();
      });
  };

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
  };
  document.addEventListener('flyingstars:refs-filtered', onFiltered);

  const unsubscribePolicy = subscribeMotionPolicy((nextPolicy) => {
    policy = nextPolicy;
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
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener(REF_MEDIA_EVENT, onOtherMedia);
    document.removeEventListener('flyingstars:refs-filtered', onFiltered);
    for (const fn of cleanups) fn();
  };
}
