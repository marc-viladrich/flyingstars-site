// editor-motion.js (nur im Editor-Vorschaubuild): im Bearbeiten-Rahmen steht Bewegung still, in der Vorschau des Editors
// (html.native-editor-preview) gilt der Bewegungsschalter der Site. Außerhalb des Editor-Rahmens tut das Skript nichts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('./editor-motion.js', import.meta.url), 'utf8');

function page({framed = true, search = '', stored = null, reduce = false, classes = ['reveal']} = {}) {
  const set = new Set(classes), events = [];
  let observer = null;
  const root = {classList: {
    contains: name => set.has(name),
    toggle: (name, on) => { if (on) set.add(name); else set.delete(name); observer?.(); },
    remove: name => { set.delete(name); observer?.(); },
  }};
  const self = {}, window = {self, top: framed ? {} : self};
  vm.runInNewContext(source, {
    window, location: {search}, document: {documentElement: root, dispatchEvent: event => events.push(event.type)},
    matchMedia: () => ({matches: reduce}),
    sessionStorage: {getItem: () => stored},
    Event: class { constructor(type) { this.type = type; } },
    MutationObserver: class { constructor(callback) { this.callback = callback; } observe() { observer = () => this.callback([]); } },
  });
  return {set, events, setClass(name, on) { root.classList.toggle(name, on); }};
}

test('Bearbeiten-Rahmen: Bewegung pausiert, Reveal-Startzustand weg, Site wird benachrichtigt', () => {
  const p = page();
  assert.ok(p.set.has('motion-paused'));
  assert.ok(!p.set.has('reveal'));
  assert.deepEqual(p.events, ['flyingstars:motion-change']);
});

test('Vorschau des Editors: Bewegung läuft, außer bei gespeicherter Pause oder reduzierter Bewegung', () => {
  const p = page();
  p.setClass('native-editor-preview', true);
  assert.ok(!p.set.has('motion-paused'), 'Vorschau läuft');
  p.setClass('native-editor-preview', false);
  assert.ok(p.set.has('motion-paused'), 'zurück im Bearbeiten-Modus wieder still');
  const paused = page({stored: 'paused', classes: ['native-editor-preview']});
  assert.ok(paused.set.has('motion-paused'), 'gespeicherte Pause gilt in der Vorschau');
  const reduced = page({reduce: true, classes: ['native-editor-preview']});
  assert.ok(reduced.set.has('motion-paused'), 'reduzierte Bewegung gilt in der Vorschau');
  const chosen = page({reduce: true, stored: 'running', classes: ['native-editor-preview']});
  assert.ok(!chosen.set.has('motion-paused'), 'die Wahl am Bewegungsschalter schlägt die Systemeinstellung');
});

test('Ohne Editor-Rahmen und ohne ?editor bleibt die Seite unberührt', () => {
  const p = page({framed: false});
  assert.deepEqual([...p.set], ['reveal']);
  assert.deepEqual(p.events, []);
  assert.ok(page({framed: false, search: '?editor'}).set.has('motion-paused'));
});
