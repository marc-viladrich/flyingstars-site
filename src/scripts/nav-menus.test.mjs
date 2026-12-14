import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { navigationDrops, dismissMenu } from './nav-menus.ts';

class ElementStub extends EventTarget {
  children = [];
  attrs = new Map();
  classes = new Set();
  classList = {
    add: name => this.classes.add(name),
    remove: name => this.classes.delete(name),
    contains: name => this.classes.has(name),
    toggle: (name, value) => value ? this.classes.add(name) : this.classes.delete(name),
  };
  setAttribute(name, value) { this.attrs.set(name, value); }
  contains(elem) { return elem === this || this.children.some(c => c.contains(elem)); }
}

test('Sprache und Navigation teilen Tap, Fokus, Escape und die Rückkehr aus dem Verlauf', () => {
  const saved = globalThis.Node;
  globalThis.Node = ElementStub;
  try {
    const root = new ElementStub();
    root.defaultView = new EventTarget();
    const make = language => {
      const drop = new ElementStub(), toggle = new ElementStub(), list = new ElementStub();
      toggle.classList.add(language ? 'lang-btn' : 'nav-drop-toggle');
      drop.children.push(toggle, list);
      drop.querySelector = s => s.includes('toggle') ? toggle : list;
      toggle.focus = () => { root.activeElement = toggle; };
      const opened = expected => {
        assert.equal(toggle.attrs.get('aria-expanded'),String(expected));
        assert.equal(list.inert,!expected);
      };
      return {drop,toggle,list,opened};
    };
    const lang = make(true), nav = make(false);
    root.querySelectorAll = () => [lang.drop,nav.drop];
    navigationDrops(root);
    lang.opened(false);
    lang.drop.dispatchEvent(Object.assign(new Event('pointerenter'),{pointerType:'touch'}));
    lang.opened(false);
    lang.toggle.focus();
    lang.toggle.dispatchEvent(new Event('click'));
    lang.opened(true);
    lang.toggle.dispatchEvent(new Event('click'));
    lang.opened(false);
    assert.equal(root.activeElement,lang.toggle,'Ein weiterer Tipp darf bei erhaltenem Fokus schließen');
    lang.toggle.dispatchEvent(new Event('click'));
    root.activeElement = lang.list;
    const escape = Object.assign(new Event('keydown',{cancelable:true}),{key:'Escape'});
    root.dispatchEvent(escape);
    assert.ok(escape.defaultPrevented,'Escape in der Sprachliste lässt den äußeren Dialog offen');
    assert.equal(root.activeElement,lang.toggle);
    lang.opened(false);
    for (const entry of [nav,lang]) {
      entry.drop.dispatchEvent(Object.assign(new Event('pointerenter'),{pointerType:'mouse'}));
      entry.opened(true);
      entry.drop.dispatchEvent(Object.assign(new Event('pointerleave'),{pointerType:'mouse'}));
      entry.opened(false);
      entry.toggle.dispatchEvent(new Event('click'));
      root.dispatchEvent(Object.assign(new Event('pointerdown'),{pointerType:'touch'}));
      entry.opened(false);
      entry.toggle.dispatchEvent(new Event('click'));
      root.defaultView.dispatchEvent(new Event('pageshow'));
      entry.opened(false);
    }
  } finally {
    if (saved === undefined) delete globalThis.Node;
    else globalThis.Node = saved;
  }
});

test('Dialog wartet nur auf seine eigene Deckkraft und schließt bei Abbruch oder ohne Bewegung sofort', async () => {
  for (const mode of ['normal','interrupted','still']) {
    const menu = new ElementStub(), fade = Promise.withResolvers();
    let closed = 0;
    menu.open = true;
    menu.close = () => { menu.open = false; closed++; };
    menu.getAnimations = () => mode === 'still' ? [] : [{transitionProperty:'opacity',finished:fade.promise}];
    dismissMenu(menu);
    dismissMenu(menu);
    if (mode !== 'still') {
      assert.equal(closed,0);
      if (mode === 'interrupted') fade.reject(new Error('Motion preference changed'));
      else fade.resolve();
      await Promise.resolve();
    }
    assert.equal(closed,1);
  }
});

test('Bewegungsregeln: Staffelung nur bei aktiver Bewegung und Untermenüs am FAQ-Mechanismus', () => {
  const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
  const base = read('../layouts/Base.astro'), css = read('../styles/global.css'), site = read('site.ts');
  assert.match(base,/sub-drop" data-disclosure[^]*?data-disclosure-panel[^]*?data-disclosure-content/);
  assert.match(base,/--menu-order: \$\{i\}/);
  assert.match(read('../components/LanguageSwitch.astro'),/--menu-order: \$\{i\}/);
  assert.match(site,/import '\.\/details-disclosure'/);
  assert.match(site,/dataset\.pointerType !== 'touch'/);
  assert.match(css,/@media \(prefers-reduced-motion: no-preference\) \{\s+html:not\(\.motion-paused\) \.mobile-menu\[open\][^]*?animation: menu-entry/);
});
