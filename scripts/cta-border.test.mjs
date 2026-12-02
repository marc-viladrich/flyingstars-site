import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import postcss from 'postcss';

test('CtaBox paints the gradient on all four sides of its own border box', () => {
  const css = postcss.parse(readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8'));
  const declarations = new Map();

  css.walkRules(rule => {
    if (rule.selector === '.promise') {
      rule.walkDecls(declaration => declarations.set(declaration.prop, declaration.value));
    }
    if (/^\.promise::?(before|after)$/.test(rule.selector)) {
      rule.walkDecls(/mask/, () => assert.fail('CtaBox must not paint its border with a pseudo-element mask'));
    }
  });

  assert.equal(declarations.get('--promise-border'), 'var(--space-0-25)');
  assert.equal(declarations.get('border'), 'var(--promise-border) solid transparent');
  assert.equal(declarations.get('border-radius'), 'var(--radius)');
  assert.deepEqual(postcss.list.comma(declarations.get('background') ?? ''), [
    'linear-gradient(var(--surface), var(--surface)) padding-box',
    'var(--grad) border-box',
  ]);
});
