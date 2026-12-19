export const BUTTON_VARIANTS = /** @type {const} */ (['primary','secondary','outline','link']);
export const BUTTON_LABELS = {primary:'Primär',secondary:'Sekundär',outline:'Umriss',link:'Link'};
const classes = {primary:'btn primary',secondary:'btn secondary',outline:'btn outline',link:'link'};
export function buttonClass(action, fallback='btn primary') {
  return action?.variant && Object.hasOwn(classes,action.variant) ? classes[action.variant] : fallback;
}
