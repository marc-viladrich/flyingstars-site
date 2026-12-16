// Ambient-Reels teilen Quelle, Sichtbarkeit und Motion-Policy mit Anlass-Hero und Referenzkarten.
// Startseiten-Hero am Handy (Marc, 21.11.2026): runder Play/Pause-Knopf ohne Beschriftung wie im Anlass-Seitenkopf, damit
// alle Videos am Handy gleich bedienbar sind. Mit Knopf läuft der Controller als 'manual': ohne Wahl verhält er sich wie
// 'ambient' (videoWanted), die Wahl des Knopfes hat Vorrang; die globale Pause bleibt verbindlich.
import { createVideoController, resolveVideoSource } from './video-controller';
import { mountResponsiveHero } from './responsive-hero';
import { selectCaseHeroEntry, type CaseHeroSource } from './hero-video-sizing';

function mountCaseHero(reel: HTMLVideoElement, host: HTMLElement, sources: CaseHeroSource[]) {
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
  new ResizeObserver(resize).observe(reel);
  window.addEventListener('resize', resize);
}

const start = () => document.querySelectorAll<HTMLVideoElement>('video[data-reel]').forEach(async (reel) => {
  const host = reel.closest<HTMLElement>('[data-reel-host]') ?? reel.parentElement!;
  if (reel.dataset.caseReelSources) {
    mountCaseHero(reel, host, JSON.parse(reel.dataset.caseReelSources));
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
  let controller: { setChoice: (value: boolean | null) => void } | undefined;
  if (reel.dataset.reelSources) {
    controller = await mountResponsiveHero(reel, JSON.parse(reel.dataset.reelSources), { trigger, onState: show })
      .catch(() => { host.classList.remove('reel-on'); return undefined; });
  } else {
    controller = createVideoController(reel, { host, trigger, onState: (on) => { if (on) host.classList.add('reel-on'); show(on); }, onError: () => host.classList.remove('reel-on') });
  }
  if (!btn || !controller) return;
  btn.hidden = false;
  btn.addEventListener('click', () => controller!.setChoice(!host.classList.contains('reel-playing')));
});
if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });
