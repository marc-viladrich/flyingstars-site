import { beginLayoutMotion, endLayoutMotion } from './layout-motion.mjs';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => reduced.matches || document.documentElement.classList.contains('motion-paused');

if (CSS.supports('interpolate-size', 'allow-keywords')) {
  const panelSelector = 'details[data-disclosure] > [data-disclosure-panel]';
  const checking = new Set<HTMLElement>();
  const expectHeightTransition = (panel: HTMLElement) => {
    beginLayoutMotion(panel);
    if (checking.has(panel)) return;
    checking.add(panel);
    // The newly opened native details can expose its children to IntersectionObserver before transitionrun.
    // Wait for CSS to start the transition, or release if the click was canceled or there is no height change.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      checking.delete(panel);
      if (!panel.getAnimations().some(animation =>
        animation instanceof CSSTransition && animation.transitionProperty === 'height')) endLayoutMotion(panel);
    }));
  };

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || still() || !(event.target instanceof Element)) return;
    const summary = event.target.closest('details[data-disclosure] > summary');
    const panel = summary?.parentElement?.querySelector<HTMLElement>(':scope > [data-disclosure-panel]');
    if (panel) expectHeightTransition(panel);
  });

  for (const type of ['transitionrun', 'transitionend', 'transitioncancel'] as const) {
    document.addEventListener(type, (event) => {
      if (event.pseudoElement || event.propertyName !== 'height' ||
          !(event.target instanceof HTMLElement) || !event.target.matches(panelSelector)) return;
      if (type === 'transitionrun') beginLayoutMotion(event.target);
      else if (type === 'transitioncancel') expectHeightTransition(event.target);
      else endLayoutMotion(event.target);
    });
  }
} else {
  // WebKit lässt beim Schließen die Höhe des nativen Inhalts sofort wegfallen.
  // Deshalb bleibt das Element bis zum Ende der Animation offen.
  let timing: KeyframeAnimationOptions | undefined;
  const options = () => {
    if (timing) return timing;
    const root = getComputedStyle(document.documentElement);
    const duration = root.getPropertyValue('--dur-disclose').trim();
    return (timing = {
      duration: parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000),
      easing: root.getPropertyValue('--ease-glide').trim(),
    });
  };
  const running = new Map<HTMLDetailsElement, Animation>();
  const finishWhenPaused = () => { if (still()) for (const animation of running.values()) animation.finish(); };
  reduced.addEventListener('change', finishWhenPaused);
  document.addEventListener('flyingstars:motion-change', finishWhenPaused);

  for (const details of document.querySelectorAll<HTMLDetailsElement>('details[data-disclosure]')) {
    const summary = details.querySelector(':scope > summary');
    const panel = details.querySelector<HTMLElement>(':scope > [data-disclosure-panel]');
    const content = panel?.querySelector<HTMLElement>('[data-disclosure-content]');
    if (!summary || !panel || !content) continue;
    summary.addEventListener('click', (event) => {
      if (still()) return;
      event.preventDefault();
      const previous = running.get(details);
      const closing = details.open && !details.hasAttribute('data-closing');
      const from = details.open ? panel.getBoundingClientRect().height : 0;
      const opacity = previous ? getComputedStyle(panel).opacity : (details.open ? 1 : 0);
      const timing = options();
      previous?.cancel();
      details.open = true;
      const to = closing ? 0 : content.getBoundingClientRect().height;

      details.toggleAttribute('data-closing', closing);
      panel.style.overflow = 'clip';
      beginLayoutMotion(details);
      const animation = panel.animate([
        { height: `${from}px`, opacity },
        { height: `${to}px`, opacity: closing ? 0 : 1 },
      ], timing);
      running.set(details, animation);
      const finish = () => {
        if (running.get(details) !== animation) return;
        running.delete(details);
        // Ein zwischenzeitlich geschlossener Menüdialog hat seine Unterpunkte bereits zurückgesetzt.
        if (closing) details.open = false;
        details.removeAttribute('data-closing');
        panel.style.overflow = '';
        endLayoutMotion(details);
      };
      animation.onfinish = finish;
      animation.oncancel = finish;
    });
  }
}
