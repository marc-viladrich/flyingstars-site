// Steuerung der kuratierten Hero-Highlight-Teaser auf der Referenzen-Seite, der Startseite und den Landingpages.
// Verträge:
// - Desktop (Maus): Nur Karten mit data-ref-autoplay (Bokkenrijders, Marc 15.12.2026) starten von selbst, sobald sie
//   zur Hälfte im Bild sind. Alle anderen spielen nur auf Absicht: Maus-Hover, Tastaturfokus oder Knopf.
// - Touch ohne Hover (TOUCH_QUERY, Marc 15.12.2026): Von allen Vorschau-Karten der Seite spielt automatisch die mit der
//   größten sichtbaren Fläche, sobald sie zu TOUCH_START_RATIO im Bild ist. Die laufende Karte wechselt erst, wenn eine
//   andere mehr sichtbare Fläche hat (plus TOUCH_SWITCH_MARGIN gegen Flattern), und stoppt unter AUTOPLAY_KEEP_RATIO.
//   Eine per Knopf gestartete Karte bleibt, solange sie AUTOPLAY_KEEP_RATIO sichtbar ist; eine per Knopf angehaltene
//   startet erst wieder automatisch, nachdem sie den Viewport verlassen hat.
// - Eine ausdrücklich angehaltene Autoplay-Karte bleibt auf Desktop angehalten, bis jemand sie wieder startet.
// - Immer höchstens eine laufende Animation auf der gesamten Seite (inkl. Koordination mit Video-Karten und über
//   mehrere Sections hinweg).
// - Hover (mit kurzer Absichtsverzögerung), Tastaturfokus (:focus-visible + Escape) und Touch-/Klick-Knopf.
// - Respektiert prefers-reduced-motion, html.motion-paused, Save-Data, Tab-Sichtbarkeit und Filter.
import { createPlayback } from './video-controller.ts';
import { getMotionPolicy, subscribeMotionPolicy, type MotionPolicy } from './motion-policy.ts';

export const HOVER_INTENT_MS = 90;
export const REF_MEDIA_EVENT = 'flyingstars:ref-media-active';

export type TeaserMode = 'hover' | 'focus' | 'manual' | 'auto';
/** Anteil der Bühne, der sichtbar sein muss, damit eine Autoplay-Karte startet bzw. weiterläuft. */
export const AUTOPLAY_START_RATIO = 0.5;
export const AUTOPLAY_KEEP_RATIO = 0.25;
/** Geräte ohne Hover: dieselbe Abfrage wie die Touch-Regeln im CSS (Gallery, Team). */
export const TOUCH_QUERY = '(hover: none), (pointer: coarse)';
export const TOUCH_START_RATIO = 0.9;
/** Neue Karte braucht so viel mehr sichtbare Fläche als die laufende (relativ), damit gewechselt wird. */
export const TOUCH_SWITCH_MARGIN = 0.03;

export interface AutoplayCandidate<K> {
  key: K;
  /** Sichtbarer Anteil der Bühne (0–1), bei Bühnen größer als der Viewport relativ zum Viewport. */
  ratio: number;
  /** Sichtbare Fläche in px². */
  area: number;
  /** Abstand der Bühnenmitte zur Viewportmitte in px, entscheidet bei gleicher Fläche. */
  centerDistance: number;
}

/**
 * Welche Karte automatisch spielt. Neue Karten brauchen `start`, die laufende hält sich ab `keep` und wird nur von einer
 * Karte mit mehr sichtbarer Fläche (× 1 + margin) abgelöst; `sticky` (per Knopf gestartet) wird gar nicht abgelöst.
 */
export function chooseAutoplay<K>(
  candidates: AutoplayCandidate<K>[],
  current: K | null,
  { start, keep, margin = 0, sticky = false }: { start: number; keep: number; margin?: number; sticky?: boolean },
): K | null {
  const cur = current === null ? undefined : candidates.find((c) => c.key === current);
  const holds = cur !== undefined && cur.ratio >= keep;
  if (holds && sticky) return current;
  let best: AutoplayCandidate<K> | undefined;
  for (const c of candidates) {
    if (c.ratio < start) continue;
    if (!best || c.area > best.area || (c.area === best.area && c.centerDistance < best.centerDistance)) best = c;
  }
  if (!holds) return best?.key ?? null;
  if (best && best.key !== current && best.area > cur.area * (1 + margin)) return best.key;
  return current;
}

/** Alle Instanzen einer Seite (z. B. mehrere Referenz-Sections) wählen auf Touch gemeinsam genau eine Karte. */
interface TouchArbiter {
  allowed(): boolean;
  blocked(): boolean;
  candidates(): AutoplayCandidate<unknown>[];
  current(): { key: unknown; sticky: boolean } | null;
  apply(next: unknown): void;
}
const arbiters = new Set<TouchArbiter>();
function arbitrateTouch() {
  const all = [...arbiters];
  if (all.some((a) => a.blocked())) return;
  if (!all.every((a) => a.allowed())) {
    for (const a of all) a.apply(null);
    return;
  }
  const cur = all.map((a) => a.current()).find(Boolean) ?? null;
  const next = chooseAutoplay(all.flatMap((a) => a.candidates()), cur?.key ?? null, {
    start: TOUCH_START_RATIO,
    keep: AUTOPLAY_KEEP_RATIO,
    margin: TOUCH_SWITCH_MARGIN,
    sticky: cur?.sticky,
  });
  for (const a of all) a.apply(next);
}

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
  ambient: boolean;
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
    entries.push({
      item,
      card,
      stage: card.querySelector('.img') ?? card,
      canvas,
      video,
      button,
      ambient: card.dataset.refAutoplay !== undefined,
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
    // Nur der Knopf hebt eine ausdrückliche Pause auf; Hover/Fokus spielen, ohne das Autoplay wieder freizugeben.
    if (mode === 'manual') paused.delete(entry);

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
          segments: [],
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

  // Autoplay: Desktop nur markierte Karten (data-ref-autoplay), Touch alle Karten über arbitrateTouch. Die Sichtbarkeit
  // misst der IntersectionObserver, Scrollen und Größenänderung prüfen nach.
  const visible = new Set<CardEntry>();
  const stages = new Map(entries.map(e => [e.stage, e]));
  const paused = new Set<CardEntry>();
  const ambient = entries.filter(e => e.ambient);
  const touchQuery = typeof matchMedia === 'function' ? matchMedia(TOUCH_QUERY) : null;
  const isTouch = () => Boolean(touchQuery?.matches);
  let frame = 0;
  const measure = (entry: CardEntry): AutoplayCandidate<CardEntry> => {
    const rect = entry.stage.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    const w = Math.max(0, Math.min(rect.right, vw) - Math.max(rect.left, 0));
    const h = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
    const ratio = rect.width && rect.height ? (w / Math.min(rect.width, vw)) * (h / Math.min(rect.height, vh)) : 0;
    const centerDistance = Math.hypot((rect.left + rect.right - vw) / 2, (rect.top + rect.bottom - vh) / 2);
    return { key: entry, ratio, area: w * h, centerDistance };
  };
  const eligible = (pool: CardEntry[]) => pool.filter(e => !e.item.hidden && !paused.has(e) && visible.has(e)).map(measure);
  const autoOwned = () => Boolean(active) && (activeMode === 'auto' || (isTouch() && activeMode === 'manual'));
  const arbiter: TouchArbiter = {
    allowed: () => teaserAutoAllowed(policy),
    blocked: () => Boolean(active) && (activeMode === 'hover' || activeMode === 'focus'),
    candidates: () => eligible(entries),
    current: () => (autoOwned() ? { key: active, sticky: activeMode === 'manual' } : null),
    apply: (next) => {
      const own = entries.find(e => e === next) ?? null;
      if (own) {
        if (own !== active) startEntry(own, 'auto');
      } else if (active && (activeMode === 'auto' || (activeMode === 'manual' && teaserAutoAllowed(policy)))) {
        // Eine per Knopf gestartete Karte endet nur, wenn sie kaum noch sichtbar ist (nicht bei reduzierter Bewegung).
        stopActive();
      }
    },
  };
  arbiters.add(arbiter);
  const selectDesktop = () => {
    if (active && activeMode !== 'auto') return;
    const next = teaserAutoAllowed(policy)
      ? chooseAutoplay(eligible(ambient), active, { start: AUTOPLAY_START_RATIO, keep: AUTOPLAY_KEEP_RATIO })
      : null;
    if (active && active !== next) stopActive();
    if (next && next !== active) startEntry(next, 'auto');
  };
  const selectVisible = () => {
    frame = 0;
    if (isTouch()) arbitrateTouch();
    else selectDesktop();
  };
  const schedule = () => {
    if (frame) return;
    if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(selectVisible);
    else selectVisible();
  };
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(hits => {
    for (const hit of hits) {
      const entry = stages.get(hit.target);
      if (!entry) continue;
      if (hit.isIntersecting) visible.add(entry);
      else {
        visible.delete(entry);
        // Touch: eine per Knopf angehaltene Karte darf nach dem Verlassen des Viewports wieder automatisch starten.
        if (isTouch()) paused.delete(entry);
        if (active === entry) stopActive();
      }
    }
    schedule();
  }, { threshold: [0, AUTOPLAY_KEEP_RATIO, AUTOPLAY_START_RATIO, .75, TOUCH_START_RATIO, 1] });
  stages.forEach((_, stage) => observer?.observe(stage));
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('resize', schedule);
  touchQuery?.addEventListener?.('change', schedule);
  cleanups.push(() => {
    arbiters.delete(arbiter);
    observer?.disconnect();
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    touchQuery?.removeEventListener?.('change', schedule);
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
      if (active === entry && activeMode === 'hover') { stopActive(); schedule(); }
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
      if (active === entry && activeMode === 'focus') { stopActive(); schedule(); }
    };

    const onToggleClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      clearHoverTimer(entry);
      if (active === entry) {
        paused.add(entry);
        if (entry.hovered) entry.suppressedWhileHovered = true;
        stopActive();
        schedule();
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
      schedule();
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
