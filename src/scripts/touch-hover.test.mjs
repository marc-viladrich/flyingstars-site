import test from 'node:test';
import assert from 'node:assert/strict';
import postcss from 'postcss';
import { cssMedia, guardHover } from '../../scripts/css-media.mjs';
import { focusModality } from './focus-modality.ts';

test('CSS: Touch-Schutz gilt auch für neue Komponenten, ohne Auswahl oder Tastatur zu verändern', async () => {
  const selector = '.link:is(:hover, :focus-visible), .card:has(a:hover), b:not(:hover), [aria-current]';
  const css = (await postcss([cssMedia()]).process(selector + '{color:red}', { from: undefined })).css;
  const guard = ':where(:not([data-pointer-type="touch"] *))';
  assert.equal(css, selector.replaceAll(':hover', ':hover'+guard)+'{color:red}');
  assert.equal(guardHover(guardHover(selector)),guardHover(selector));
  const literal = String.raw`[title=":hover"] .class\:hover :hovered`;
  assert.equal(guardHover(literal),literal);
});

test('Hybridgerät: Tap und Scrollen unterdrücken Hover, Maus stellt ihn wieder her, Tab bleibt unabhängig', () => {
  const old = globalThis.document;
  const dataset = {};
  const root = Object.assign(new EventTarget(), {documentElement:{dataset}});
  try {
    globalThis.document = root;
    focusModality();
    const send = (type,data) => root.dispatchEvent(Object.assign(new Event(type),data));
    send('pointerdown',{pointerType:'touch'});
    send('pointermove',{pointerType:'touch'});
    assert.deepEqual(dataset,{pointerType:'touch',input:'pointer'});
    send('keydown',{key:'Tab'});
    assert.deepEqual(dataset,{pointerType:'touch',input:'keyboard'});
    send('pointermove',{pointerType:'mouse'});
    assert.equal(dataset.pointerType,'mouse');
    send('pointerdown',{pointerType:'pen'});
    assert.equal(dataset.pointerType,'touch');
    send('pointerdown',{pointerType:'mouse'});
    assert.deepEqual(dataset,{pointerType:'mouse',input:'pointer'});
  } finally { globalThis.document=old; }
});
