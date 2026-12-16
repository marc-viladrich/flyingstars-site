#!/usr/bin/env node
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isScalar, parseDocument, visit } from 'yaml';
import { addSoftHyphens, softHyphenWords, wordPattern } from '../../src/lib/soft-hyphens.mjs';

const root = new URL('../../', import.meta.url);
const mode = process.argv[2] ?? '--apply';
if (!['--apply', '--scan', '--scan-projects', '--apply-projects'].includes(mode)) {
  throw new Error('Use --apply, --scan, --scan-projects or --apply-projects');
}
const projects = mode.endsWith('-projects');
const apply = mode.startsWith('--apply');

const headings = /^(?:.*(?:headline|kicker|title)|eyebrow|question|navLabel|menuLabel|label)$/i;
const prose = /^(?:body|text|proofText|note|summary|description|bio|intro|lead|value)$/i;
const protectedField = /^(?:seo|meta|translation\w*)$/i;
const protectedBlock = /^ {0,3}(?<fence>`{3,}|~{3,})[^\n]*\n[^]*?(?:^ {0,3}\k<fence>[~`]*[ \t]*$|(?![^]))|^(?: {4}|\t)[^\n]*|^ {0,3}\[[^\]\n]+\]:[^\n]*/.source;
const protectedInline = /<!--[^]*?-->|<(?<tag>pre|code|script|style|kbd|samp)\b[^>]*>[^]*?<\/\k<tag>\s*>|<[^>\n]+>|(?<ticks>`+)[^]*?\k<ticks>|!?\[(?:[^\]\\]|\\.)*\](?:\((?:[^()\\]|\\.|\([^()]*\))*\)|\[[^\]\n]*\])?|\{[^{}\n]+\}|(?:[\w.+-]+@|https?:\/\/|www\.|(?<!\p{L})[/#])[^\s<>"`]+|&(?:#\w+|(?!shy;)\w+);/.source;
const protectedMarkup = new RegExp(protectedBlock + '|' + protectedInline, 'gimu');
const navKeys = new Set();
JSON.parse(readFileSync(new URL('src/content/navigation.json', root), 'utf8'), (key, value) => {
  if (key === 'label') navKeys.add(value);
  return value;
});
const found = new Map();
const changed = new Set();
let replacements = 0;
let filesChanged = 0;

function applyText(text, locale, minimum, file) {
  return text.replace(wordPattern, (word) => {
    const plain = word.replace(/\u00ad|&shy;/gi, '');
    if ([...plain].length < Math.max(minimum, locale === 'en' ? 16 : 0)) return word;
    if (!apply) {
      const key = plain.toLowerCase();
      if (!found.has(key)) found.set(key, { word: plain, locales: new Set(), files: new Set(), minimum });
      const entry = found.get(key);
      entry.locales.add(locale);
      entry.files.add(file);
      entry.minimum = Math.min(entry.minimum, minimum);
      return word;
    }
    const result = addSoftHyphens(word, locale);
    if (result !== word) {
      replacements++;
      changed.add(plain.toLowerCase());
    }
    return result;
  });
}

// Keep destinations, code, images, HTML tags and interpolation tokens verbatim.
function markdown(text, locale, minimum, file) {
  const ranges = minimum === 14 ? [] : [...text.matchAll(
    /^ {0,3}#{1,3}[ \t]+.*$|<h[123]\b[^>]*>[^]*?<\/h[123]>/gim,
  )].map(match => [match.index, match.index + match[0].length]);

  function update(start, end) {
    let output = '';
    for (const [headingStart, headingEnd] of ranges) {
      if (headingEnd <= start) continue;
      if (headingStart >= end) break;
      if (headingStart > start) output += applyText(text.slice(start, headingStart), locale, minimum, file);
      const stop = Math.min(end, headingEnd);
      output += applyText(text.slice(Math.max(start, headingStart), stop), locale, 14, file);
      start = stop;
    }
    return output + applyText(text.slice(start, end), locale, minimum, file);
  }

  let output = '';
  let offset = 0;
  for (const match of text.matchAll(protectedMarkup)) {
    output += update(offset, match.index) + match[0];
    offset = match.index + match[0].length;
  }
  return output + update(offset, text.length);
}

function updateScalar(raw, locale, minimum, file, block) {
  if (!block) return markdown(raw, locale, minimum, file);
  const header = raw.indexOf('\n') + 1;
  const content = raw.slice(header);
  const indentation = Math.min(...[...content.matchAll(/^( +)\S/gm)].map(match => match[1].length));
  if (!Number.isFinite(indentation)) return raw;
  const prefix = new RegExp('^' + ' '.repeat(indentation), 'gm');
  const dedented = content.replace(prefix, '');
  const lines = markdown(dedented, locale, minimum, file).split('\n');
  return raw.slice(0, header) + content.split('\n').map((line, index) =>
    line.length < indentation ? line : line.slice(0, indentation) + lines[index]).join('\n');
}

function structured(text, locale, file, kind) {
  const doc = parseDocument(text);
  if (doc.errors.length) throw doc.errors[0];
  const edits = [];
  visit(doc, {
    Pair(_index, pair, ancestors) {
      const key = pair.key?.value;
      if (typeof key !== 'string' || protectedField.test(key)) return visit.SKIP;
      const node = pair.value;
      if (!isScalar(node) || typeof node.value !== 'string') return;
      let min;
      let language = locale;
      if (kind === 'ui' || kind === 'occasions') {
        if (!['de', 'en', 'nl'].includes(key)) return;
        const owner = ancestors.filter(part => part.key).at(-1)?.key.value ?? '';
        if (/(?:seo|meta|url|href|slug|^mail\.)/i.test(owner) || /(?:\.alt|Alt)(?:$|\.)/.test(owner)
          || ['404.pageNotFound', '404.thisPageDoesnTExistChopperWillHelpYouFind',
            'blogindex.howDroneShowsWorkHowTheyReProgrammedAndHow'].includes(owner)) return;
        language = key;
        min = headings.test(owner) || navKeys.has(owner) || /^nav\./.test(owner) ? 14 : 18;
      } else {
        const topLevel = ancestors.length === 2;
        if (topLevel && /^(?:title|description)$/.test(key)) {
          if (key !== 'title' || (!projects && (apply || kind !== 'posts'))) return;
          min = key === 'title' ? 14 : undefined;
        } else {
          min = headings.test(key) ? 14 : prose.test(key) ? 18 : undefined;
        }
      }
      if (!min) return;
      const [start, end] = node.range;
      const raw = text.slice(start, end);
      const replacement = updateScalar(raw, language, min, file, node.type?.startsWith('BLOCK_'));
      if (replacement !== raw) edits.push({ start, end, replacement });
    },
  });
  for (const { start, end, replacement } of edits.sort((a, b) => b.start - a.start)) {
    text = text.slice(0, start) + replacement + text.slice(end);
  }
  return text;
}

function processFile(file, locale, kind) {
  const path = new URL(file, root);
  const original = readFileSync(path, 'utf8');
  let result;
  if (file.endsWith('.md')) {
    const [, opening, front, closing, body] = original.match(/^(---\r?\n)([^]*?)(^---[ \t]*\r?\n)([^]*)/m) ?? [];
    if (!opening) throw new Error(`Missing frontmatter in ${file}`);
    result = opening + structured(front, locale, file, kind) + closing + markdown(body, locale, 18, file);
  } else {
    result = structured(original, locale, file, kind);
  }
  if (apply && result !== original) {
    filesChanged++;
    writeFileSync(path, result);
    console.log(file);
  }
}

const collections = projects ? ['projects'] : ['pages', 'posts', 'faq'];
for (const collection of collections) {
  for (const locale of ['de', 'en', 'nl']) {
    const dir = `src/content/${collection}/${locale === 'de' ? '' : locale + '/'}`;
    for (const name of readdirSync(new URL(dir, root)).sort()) {
      if (/\.(?:md|ya?ml)$/.test(name)) processFile(dir + name, locale, collection);
    }
  }
}
if (!projects) {
  processFile('src/i18n/ui.json', undefined, 'ui');
  processFile('src/content/occasions.json', undefined, 'occasions');
}

if (!apply) {
  for (const [key, { word, locales, files, minimum }] of [...found].sort(([a], [b]) => a.localeCompare(b))) {
    console.log([word, [...locales].join('/'), minimum, files.size, softHyphenWords.has(key) ? '✓' : '', [...files][0]].join('\t'));
  }
} else {
  console.log(`${changed.size} distinct words, ${replacements} replacements, ${filesChanged} files`);
}
