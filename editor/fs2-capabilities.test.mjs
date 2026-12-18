import test from 'node:test';
import assert from 'node:assert/strict';
import { schemaDescription } from 'astro-frontend-editor/runtime/extensions';
import { sectionSchema, pageSchema, projectSchema, editorLabelGaps } from '../src/schemas/content-schema.mjs';
import { projectShowcaseSchema } from '../src/schemas/project-showcase.mjs';
import { navigationSchema } from '../src/schemas/navigation.mjs';
import { occasionsSchema } from '../src/schemas/occasions.mjs';
import { customerSchema } from '../src/schemas/customer.mjs';
import { siteDownloadSchema } from '../src/schemas/shared-blocks.mjs';
import { renderInlineMarkdown, renderRichMarkdown, hasBlockMarkdown } from '../src/lib/markdown.ts';
import { applySceneOrder, orderReelPlan } from '../src/scripts/show-sequence.js';

const sectionByType = (type) => {
  const option = sectionSchema.options.find((o) => o.shape.type.value === type);
  assert.ok(option, `Missing section type ${type}`);
  return schemaDescription(option);
};

test('all 35 section schemas expose id with format:"anchor" and advanced visibility, and editorLabelGaps stays empty', () => {
  assert.deepEqual(editorLabelGaps, { missing: [], conflicts: [] });
  assert.equal(sectionSchema.options.length, 35);
  for (const option of sectionSchema.options) {
    const type = option.shape.type.value;
    const desc = schemaDescription(option);
    const id = desc.properties.id;
    assert.ok(id, `${type}: missing id field`);
    assert.equal(id.format, 'anchor', `${type}.id must have format: 'anchor'`);
    assert.equal(id.advanced, true, `${type}.id must have advanced visibility`);
    assert.equal(id['x-afe']?.label, 'Sprungmarke (Anker)', `${type}.id label`);
  }
});

test('all href fields across owned schemas carry format:"url"', () => {
  const collectHrefs = (node, at = '') => {
    const found = [];
    if (!node || typeof node !== 'object') return found;
    if (node.properties) {
      for (const [key, child] of Object.entries(node.properties)) {
        const next = at ? `${at}.${key}` : key;
        if (key === 'href') found.push({ path: next, node: child });
        found.push(...collectHrefs(child, next));
      }
    }
    if (node.element) found.push(...collectHrefs(node.element, `${at}[]`));
    if (node.options) node.options.forEach((opt, i) => found.push(...collectHrefs(opt, `${at}<${opt.properties?.type?.value ?? i}>`)));
    if (node.items) node.items.forEach((it, i) => found.push(...collectHrefs(it, `${at}.${i}`)));
    return found;
  };
  for (const [name, schema] of [
    ['page', pageSchema],
    ['project', projectSchema],
    ['navigation', navigationSchema],
    ['occasions', occasionsSchema],
    ['customer', customerSchema],
    ['siteDownload', siteDownloadSchema],
  ]) {
    const hrefs = collectHrefs(schemaDescription(schema), name);
    assert.ok(hrefs.length > 0, `${name} should contain href fields`);
    for (const { path, node } of hrefs) {
      assert.equal(node.format, 'url', `${path} must carry format: 'url'`);
    }
  }
});

test('body prose fields carry format:"markdown" while headlines, kickers, CTA labels and SEO metadata stay plain', () => {
  const page = schemaDescription(pageSchema);
  assert.notEqual(page.properties.title.format, 'markdown');
  assert.notEqual(page.properties.description.format, 'markdown');

  const checks = [
    ['showreelHero', (s) => s.properties.text],
    ['occasions', (s) => s.properties.text],
    ['occasions', (s) => s.properties.cards.element.properties.text],
    ['metrics', (s) => s.properties.items.element.properties.text],
    ['sustainability', (s) => s.properties.facts.element.properties.text],
    ['sustainability', (s) => s.properties.proofText],
    ['faq', (s) => s.properties.closing.properties.text],
    ['pricing', (s) => s.properties.tiers.element.properties.description],
    ['pricing', (s) => s.properties.note],
    ['steps', (s) => s.properties.steps.element.properties.text],
    ['team', (s) => s.properties.memberTexts.element.properties.bio],
    ['tempo', (s) => s.properties.marks.element.properties.text],
    ['landingHero', (s) => s.properties.text],
    ['landingPrice', (s) => s.properties.bonus.properties.text],
    ['landingPrice', (s) => s.properties.factors.element.properties.text],
    ['landingSite', (s) => s.properties.safeguards.element.properties.text],
    ['landingBento', (s) => s.properties.lead.properties.text],
    ['landingBento', (s) => s.properties.items.element.properties.text],
    ['landingSpotlight', (s) => s.properties.entries.element.properties.text],
    ['landingCta', (s) => s.properties.text],
    ['contactForm', (s) => s.properties.text],
  ];
  for (const [type, pick] of checks) {
    assert.equal(pick(sectionByType(type)).format, 'markdown', `${type} body prose should have format: 'markdown'`);
  }

  // Non-prose fields stay non-markdown
  const hero = sectionByType('showreelHero');
  assert.notEqual(hero.properties.headline.format, 'markdown');
  assert.notEqual(hero.properties.eyebrow.format, 'markdown');
  assert.notEqual(hero.properties.cta.properties.label.format, 'markdown');
  assert.equal(hero.properties.cta.properties.href.format, 'url');
});

test('showreelHero.video and landingRefs.skyFigure expose German choices, and setlist items support optional sceneId', () => {
  const showreelHero = sectionByType('showreelHero');
  assert.equal(showreelHero.properties.video.kind, 'enum');
  assert.equal(showreelHero.properties.video['x-afe']?.label, 'Highlight-Video');
  assert.ok(showreelHero.properties.video.choices.includes('/media/video/wordpress-3ac827bd54aa2febfe1d422f230ff2d5463b871772e3da48da704a3a3339214d.mp4'));
  assert.equal(showreelHero.properties.video['x-afe']?.choices?.['/media/video/ford-v1.mp4']?.label, 'Ford Explorer');

  const landingRefs = sectionByType('landingRefs');
  assert.equal(landingRefs.properties.skyFigure.kind, 'enum');
  assert.equal(landingRefs.properties.skyFigure.optional, true);
  assert.equal(landingRefs.properties.skyFigure['x-afe']?.label, 'Drohnenformation im Hintergrund');
  assert.deepEqual(landingRefs.properties.skyFigure.choices, ['statia-oranjestad', 'bokkenrijders', 'ford', 'puma', 'nfl', 'none']);
  assert.equal(landingRefs.properties.skyFigure['x-afe']?.choices?.none?.label, 'Keine Formation');

  const showcase = schemaDescription(projectShowcaseSchema);
  const setlistItem = showcase.properties.setlist.element.properties.items.element;
  assert.equal(setlistItem.properties.sceneId.optional, true);
  assert.equal(setlistItem.properties.sceneId.advanced, true);
  assert.equal(setlistItem.properties.sceneId['x-afe']?.translatable, false);
});

test('renderInlineMarkdown and renderRichMarkdown format markdown safely, preserve Gendersternchen, and localize internal links', () => {
  assert.equal(renderInlineMarkdown('Einfacher Text ohne Markdown.', 'de'), 'Einfacher Text ohne Markdown.');
  assert.equal(
    renderInlineMarkdown('**Fett**, *kursiv*, ~~alt~~ und [Kontakt](/kontakt/)', 'en'),
    '<strong>Fett</strong>, <em>kursiv</em>, <del>alt</del> und <a href="/en/contact/">Kontakt</a>',
  );
  assert.equal(
    renderInlineMarkdown('Mit [Link](/kontakt/) und **fett**', 'de', { allowLinks: false }),
    'Mit Link und <strong>fett</strong>',
  );
  // German Gendersternchen must not become <em>
  assert.equal(
    renderInlineMarkdown('Für jede*n Besucher*in und alle Veranstalter*innen.', 'de'),
    'Für jede*n Besucher*in und alle Veranstalter*innen.',
  );
  // Raw HTML & unsafe URLs are neutralized
  const xss = renderInlineMarkdown('<script>alert(1)</script> [bad](javascript:alert(1))', 'de');
  assert.ok(!xss.includes('<script>'));
  assert.ok(!xss.includes('javascript:'));
  assert.match(xss, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);

  // Rich markdown renders paragraphs & lists cleanly
  const rich = renderRichMarkdown('Erster Absatz.\n\n- Punkt **eins**\n- [Kontakt](/kontakt/)', 'nl');
  assert.match(rich, /<p>Erster Absatz\.<\/p>/);
  assert.match(rich, /<ul>[\s\S]*<li>Punkt <strong>eins<\/strong><\/li>[\s\S]*href="\/nl\/contact\/"/);
  assert.equal(hasBlockMarkdown('Einfacher Absatz mit **fett**.'), false);
  assert.equal(hasBlockMarkdown('- Punkt eins\n- Punkt zwei'), true);
});

test('show-sequence applySceneOrder and orderReelPlan safely reorder scenes, multi-part groups, and highlight reels', () => {
  const scenes = [
    { id: 'e01', duration: 60 },
    { id: 'e02a', duration: 16 },
    { id: 'e02', part: true, duration: 64 },
    { id: 'e03', duration: 54 },
  ];
  const reordered = applySceneOrder(scenes, ['e02a', 'e01', 'e03']);
  assert.deepEqual(reordered.map((s) => s.id), ['e02a', 'e02', 'e01', 'e03']);

  const teaser = {
    reel: [
      ['e01', 10, 30, 1.4],
      ['e02a', 1, 15, 1.2],
      ['e03', 2, 20, 1.5],
      ['e03', 30, 45, 1.1],
    ],
  };
  const orderedPlan = orderReelPlan(teaser, reordered);
  assert.deepEqual(orderedPlan.reel.map((shot) => [shot[0], shot[1]]), [
    ['e02a', 1],
    ['e01', 10],
    ['e03', 2],
    ['e03', 30],
  ]);

  // Removing a motif from sceneOrder omits its shots cleanly without throwing
  const trimmed = applySceneOrder(scenes, ['e03', 'e01']);
  const trimmedPlan = orderReelPlan(teaser, trimmed);
  assert.deepEqual(trimmedPlan.reel.map((shot) => shot[0]), ['e03', 'e03', 'e01']);
});
