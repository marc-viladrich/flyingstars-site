import { getMotionPolicy } from './motion-policy';

const active = new WeakMap<Element, Animation>();
/** Short UI transitions are cancellable. Never delay a state change when motion is off. */
export function transitionPanel(el: Element, frames: Keyframe[], duration = 190, delay = 0) {
  active.get(el)?.cancel();
  const policy = getMotionPolicy();
  if (!el.animate || policy.globalPaused || policy.reduced || !policy.pageVisible) return;
  const animation = el.animate(frames, { duration, delay, easing:'cubic-bezier(.2,.7,.25,1)', fill:'backwards' });
  active.set(el, animation);
  return animation;
}

export function revealPanel(el: Element, x = 0, y = 5, delay = 0) {
  return transitionPanel(el, [{ opacity:0, translate:`${x}px ${y}px` }, { opacity:1, translate:'0 0' }], 210, delay);
}
