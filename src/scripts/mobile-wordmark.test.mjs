import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'postcss';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const css = parse(read('../styles/global.css'));
const component = read('../components/LanguageSwitch.astro');
const lang = parse(component.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1]);

// Prüft die Regeln für die beiden Köpfe getrennt vom Footer. Der tatsächliche
// Umbruch hängt zusätzlich von der geladenen Schrift und der Browsergröße ab.
test('Ab 360 px bleibt der Schriftzug neben der zugänglichen Sprachwahl erhalten', () => {
  const limits = [];
  css.walkDecls('display', d => {
    if (d.value !== 'none' || !d.parent.selector.includes('.logo span')) return;
    const max = /max-width:\s*([\d.]+)em/.exec(d.parent.parent.params);
    if (max) limits.push(Number(max[1])*16);
  });
  assert.deepEqual(limits,[359]);
  const compact = lang.nodes.find(rule => rule.name === 'media' && /24\.3125em/.test(rule.params));
  assert.ok(compact);
  const props = {};
  compact.walkDecls(d => { props[d.parent.selector + ' ' + d.prop] = d.value; });
  assert.equal(props['.lang-btn width'],'2.75rem');
  assert.equal(props['.lang-btn :global(.ico) display'],'none');
  lang.walkDecls('display', d => {
    if (d.value === 'none') assert.doesNotMatch(d.parent.selector, /lang-code|lang-caret/);
  });
  assert.match(component, /class="lang-code"[^>]*>\{locale.toUpperCase\(\)\}/);
  assert.match(component, /<svg class="lang-caret"/);
  assert.match(component,/<button[^>]+class="lang-btn"[^>]+aria-label=/);
  assert.match(component,/<Icon name="languages"/);
});
