// Die Vorschau endet vor der größten Preiszeile. Größere Anfragen behalten ihre Zahl.
import { floorDrones, sliderScale } from './price-model.mjs';
import { DRONES_MAX } from './show-packages.ts';
export { DRONES_MAX };
export const { dronesToSlider, sliderToDrones } = sliderScale(DRONES_MAX, { drones: 300, share: 0.6 });
/** @param {number} n */
export const clampDrones = (n) => Math.min(DRONES_MAX, floorDrones(n));
