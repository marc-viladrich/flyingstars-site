import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {findUnresolvedTokens,unresolvedTokens} from './unresolved-tokens.mjs';

test('Build-Wächter findet unaufgelöste Platzhalter in jedem ausgelieferten HTML, auch in Attributen', () => {
  const dist=mkdtempSync(`${tmpdir()}/fs-tokens-`);
  mkdirSync(`${dist}/en/drone-show/advertising-marketing`,{recursive:true});
  writeFileSync(`${dist}/en/drone-show/advertising-marketing/index.html`,'<span class="lf-t mono">3.5 h set-up · {{duration.outdoor.min}}–{{duration.outdoor.max}} min show</span><meta content="{{ price.base }}">');
  writeFileSync(`${dist}/index.html`,'<p>Eine Show dauert 8–12 Minuten.</p>');
  // Fremdbibliotheken nutzen eigene Vorlagen ohne Punkt ({{revisionMessage}} im Consent-Banner): kein Faktenplatzhalter
  writeFileSync(`${dist}/consent.html`,'<script>d.replace(`{{revisionMessage}}`,"")</script>');
  assert.deepEqual(findUnresolvedTokens(dist),[{file:'en/drone-show/advertising-marketing/index.html',tokens:['{{duration.outdoor.min}}','{{duration.outdoor.max}}','{{ price.base }}']}]);
  assert.throws(()=>unresolvedTokens().hooks['astro:build:done']({dir:new URL(`file://${dist}/`)}),/advertising-marketing\/index\.html: \{\{duration\.outdoor\.min\}\}/);
});

test('der Wächter hängt am öffentlichen Build, und ProcessList projiziert jedes Textfeld, nicht nur den Fließtext', () => {
  const config=readFileSync(new URL('../astro.config.mjs',import.meta.url),'utf8');
  assert.match(config,/publicIntegrations=isEditor\?\[\]:\[[^\]]*unresolvedTokens\(\)/);
  const list=readFileSync(new URL('../src/components/ProcessList.astro',import.meta.url),'utf8');
  assert.match(list,/Object\.entries\(item\)\.map\(\(\[key, value\]\) => \[key, typeof value === 'string' \? factText\(value, locale\)/);
});
