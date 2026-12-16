import { getMotionPolicy, subscribeMotionPolicy, observeVisibility, type MotionPolicy } from './motion-policy.ts';
import type { PreferredRendition } from './hero-video-sizing.ts';
// Wie die mobilen Video-Layouts in global.css: em bezieht sich in Media Queries auf die Browser-Grundschrift.
export const VIDEO_MOBILE_QUERY = '(max-width: 43.75em)';
export type VideoTrigger = 'ambient' | 'manual' | 'hover';
export type VideoSourceChoice = string | { src: string; fallback?: string };
export function parseAv1Attr(raw?: string): PreferredRendition | undefined {
  if (!raw) return undefined;
  try { return JSON.parse(raw) as PreferredRendition; } catch { return undefined; }
}
/** Bevorzugt AV1 nach positiver, flüssiger MediaCapabilities-Prüfung (<=720p Loops laufen per dav1d auch ohne HW-AV1
 *  flüssig, während Safari 18.6/M1 supported:false meldet); H.264 bleibt sicherer Rückfall. */
export async function resolveVideoSource(
  fallback: string,
  preferred?: PreferredRendition,
  capabilities: MediaCapabilities | undefined = typeof navigator !== 'undefined' ? navigator.mediaCapabilities : undefined,
  timeoutMs = 250,
): Promise<VideoSourceChoice> {
  if (!fallback) return '';
  if (!preferred || !capabilities?.decodingInfo) return fallback;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      capabilities.decodingInfo({
        type: 'file',
        video: {
          contentType: preferred.contentType,
          width: preferred.width,
          height: preferred.height,
          bitrate: preferred.bitrate,
          framerate: preferred.fps,
        },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Decoder query timed out')), timeoutMs);
      }),
    ]);
    return result.supported && result.smooth && preferred.src !== fallback ? { src: preferred.src, fallback } : fallback;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}
interface Desire { trigger: VideoTrigger; policy: MotionPolicy; visible: boolean; choice: boolean | null; hovered: boolean; touch: boolean; wide: boolean }
export function videoWanted({ trigger, policy, visible, choice, hovered, touch, wide }: Desire): boolean {
  if (!visible || !policy.pageVisible || policy.globalPaused) return false;
  // Eine ausdrückliche Wiedergabe lädt auch bei Save-Data/reduced motion. Die globale Pause bleibt verbindlich.
  if (trigger === 'manual' && choice !== null) return choice;
  if (policy.reduced || policy.saveData) return false;
  return trigger === 'hover' ? hovered || touch : wide;
}
interface PlaybackOptions { source: () => VideoSourceChoice | Promise<VideoSourceChoice>; onState?: (playing: boolean) => void; onError?: () => void }
/** Die Generation verhindert, dass ein spätes play()-Promise einen inzwischen pausierten Film wieder freigibt. */
export function createPlayback(video: HTMLVideoElement, { source, onState = () => {}, onError = () => {} }: PlaybackOptions) {
  let desired = false, playing = false, pending = false, failed = false, disposed = false, generation = 0;
  let resumeAt = 0, cancelMetadata: (() => void) | undefined, activeFallback = '', av1Failed = false;
  const cancelPreparation = () => { cancelMetadata?.(); cancelMetadata = undefined; };
  const update = (want: boolean) => {
    if (disposed || failed) return;
    desired = want;
    if (!want) { generation++; cancelPreparation(); pending = false; playing = false; video.pause(); onState(false); return; }
    if (pending || playing) return;
    const request = ++generation;
    pending = true;
    const current = () => !disposed && desired && request === generation;
    Promise.resolve().then(async () => {
      if (!current()) return;
      let assigned = false;
      if (!video.src) {
        const picked = await source();
        if (!current()) return;
        const src = typeof picked === 'string' ? picked : (av1Failed && picked.fallback ? picked.fallback : picked.src);
        activeFallback = typeof picked === 'string' || av1Failed || !picked.fallback || picked.fallback === src ? '' : picked.fallback;
        if (!src) return;
        video.src = src;
        assigned = true;
      }
      // A replacement resumes only after its timeline exists. Never flash/play frame zero.
      if (resumeAt > 0) {
        if (video.readyState < 1) {
          const ready = await new Promise<boolean>(resolve => {
            const finish = (ok: boolean) => { video.removeEventListener('loadedmetadata', loaded); cancelMetadata = undefined; resolve(ok); };
            const loaded = () => finish(true);
            cancelMetadata = () => finish(false);
            video.addEventListener('loadedmetadata', loaded, { once: true });
            if (assigned) video.load();
          });
          if (!ready || !current()) return;
        }
        video.currentTime = Number.isFinite(video.duration) ? Math.min(resumeAt, Math.max(0, video.duration - 0.05)) : resumeAt;
        resumeAt = 0;
      }
      if (disposed || !desired || request !== generation) return;
      await video.play();
      return true;
    }).then(started => {
      if (disposed || !desired || request !== generation) { if (!desired || disposed) video.pause(); return; }
      pending = false;
      if (started) { playing = true; onState(true); }
    }).catch(reason => {
      if (request !== generation || disposed) return;
      // A decoder rejection is a media failure. Autoplay denial/AbortError must
      // not spend another download or defeat a pause by retrying a different codec.
      if (reason?.name === 'NotSupportedError') error();
      else { pending = false; playing = false; onState(false); }
    });
  };
  const error = () => {
    if (disposed || failed) return;
    if (activeFallback && !av1Failed) {
      const wantRetry = desired;
      av1Failed = true;
      activeFallback = '';
      generation++; cancelPreparation(); pending = false; playing = false;
      video.pause(); onState(false);
      if (typeof video.removeAttribute === 'function') video.removeAttribute('src');
      else video.src = '';
      video.load?.();
      if (wantRetry) queueMicrotask(() => { if (!disposed && !failed && desired) update(true); });
      return;
    }
    generation++; cancelPreparation(); desired = false; failed = true; pending = false; playing = false; video.pause(); onState(false); onError();
  };
  video.addEventListener('error', error);
  return { update,
    resetSource: () => {
      if (disposed) return;
      resumeAt = video.currentTime > 0 ? video.currentTime : resumeAt;
      activeFallback = '';
      generation++; cancelPreparation(); pending = false; playing = false; failed = false;
      video.pause(); onState(false); video.removeAttribute('src'); video.load();
    },
    dispose: () => { disposed = true; desired = false; activeFallback = ''; generation++; cancelPreparation(); video.pause(); onState(false); video.removeEventListener('error', error); } };
}
interface ControllerOptions extends Partial<PlaybackOptions> {
  host?: HTMLElement;
  trigger: VideoTrigger;
  visibilityThreshold?: number;
  /** Feste Mindestbreite in CSS-Pixeln für API-Aufrufer; für responsive Layouts autoMediaQuery verwenden. */
  minAutoWidth?: number;
  /** Media Query passend zum Layout. Hat Vorrang vor dem festen Pixelvertrag minAutoWidth. */
  autoMediaQuery?: string;
}
export function createVideoController(video: HTMLVideoElement, {
  host = video.parentElement!, trigger, visibilityThreshold = 0.2, minAutoWidth = 0,
  autoMediaQuery = `(min-width: ${minAutoWidth}px)`,
  source = () => {
    const mobile = Boolean(matchMedia(VIDEO_MOBILE_QUERY).matches && video.dataset.srcSmall);
    const fallback = (mobile ? video.dataset.srcSmall : video.dataset.src) ?? '';
    const preferred = parseAv1Attr(mobile ? video.dataset.av1Small : video.dataset.av1);
    return preferred ? resolveVideoSource(fallback, preferred) : fallback;
  }, onState, onError,
}: ControllerOptions) {
  const playback = createPlayback(video, { source, onState, onError });
  const width = matchMedia(autoMediaQuery), pointer = matchMedia('(hover: hover) and (pointer: fine)');
  let visible = false, hovered = false, focused = false, choice: boolean | null = null, policy = getMotionPolicy();
  const sync = () => playback.update(videoWanted({ trigger, policy, visible, choice, hovered: hovered || focused, touch: !pointer.matches, wide: width.matches }));
  const enter = (event: PointerEvent) => { if (event.pointerType === 'mouse') { hovered = true; sync(); } };
  const leave = () => { hovered = false; sync(); };
  const focus = () => { focused = true; sync(); };
  const blur = (event: FocusEvent) => { focused = host.contains(event.relatedTarget as Node); sync(); };
  if (trigger === 'hover') { host.addEventListener('pointerenter', enter); host.addEventListener('pointerleave', leave); host.addEventListener('focusin', focus); host.addEventListener('focusout', blur); }
  width.addEventListener('change', sync); pointer.addEventListener('change', sync);
  const unsubscribe = subscribeMotionPolicy((value) => { policy = value; sync(); });
  const unobserve = observeVisibility(host, (value) => { visible = value; sync(); }, visibilityThreshold);
  return {
    setChoice: (value: boolean | null) => { choice = value; sync(); },
    // Keep the same policy, visibility observer and manual choice during a rendition change.
    refreshSource: () => { playback.resetSource(); sync(); },
    dispose: () => { unsubscribe(); unobserve(); width.removeEventListener('change', sync); pointer.removeEventListener('change', sync);
      host.removeEventListener('pointerenter', enter); host.removeEventListener('pointerleave', leave); host.removeEventListener('focusin', focus); host.removeEventListener('focusout', blur); playback.dispose(); },
  };
}
