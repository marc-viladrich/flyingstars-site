import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRONES_MAX, dronesToSlider, sliderToDrones, clampDrones } from './preview-slider.mjs';
import { listPrice, floorDrones } from './price-model.mjs';
test('Regler und Preisbeispiele teilen eine umkehrbare Vorschau bis 1.200', () => {
  assert.deepEqual([100,200,300,1200,1500].map(dronesToSlider),[0,0.3,0.6,1,1]);
  assert.equal(DRONES_MAX,1200);
  for(let n=100;n<=DRONES_MAX;n+=10) assert.equal(sliderToDrones(Math.round(dronesToSlider(n)*1000)/1000),n);
  assert.equal(clampDrones(1600),1200);
  assert.equal(floorDrones(1600),1600);
  assert.ok(listPrice(1600)>listPrice(1200));
});
