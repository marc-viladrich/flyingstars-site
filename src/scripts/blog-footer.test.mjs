import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { brandedShowSection, renderPostLinks, youtubeId } from '../components/blog/post-links.mjs';
import * as embed from '../components/youtube-embed.mjs';

test('the formation belongs to the last branded closing section', () => {
  const first = '<h2 id="first">Drone Shows by Flying Stars</h2><p>First</p>';
  const lastHeading = '<h2 id="shows">FlyingStars – Experts in Drone Light Shows</h2>';
  const lastBody = '<p>Learn about our shows.</p><h3>Pricing</h3><p>See our packages.</p>';
  const following = '<h2 id="faq">FAQ</h2><p>Answer.</p>';
  const html = first + lastHeading + lastBody + following;
  const section = brandedShowSection(html);
  assert.equal(section.id, 'shows');
  assert.equal(html.slice(section.start, section.content), lastHeading);
  assert.equal(html.slice(section.content, section.end), lastBody);
  assert.equal(html.slice(section.end), following);
  assert.equal(brandedShowSection(following), undefined);
});

const noVideo = { poster: () => undefined, embed: () => { throw new Error('kein Video erwartet'); } };

test('standalone price actions are text links with an arrow while contextual links remain in the text', () => {
  const inline = '<p>The <a href="/en/drohnenshow-preise/">cost of a drone show</a> varies.</p>';
  const price = '<p><a href="/en/drohnenshow-preise/">View pricing</a></p>';
  const rendered = renderPostLinks(inline + price, noVideo);
  assert.ok(rendered.startsWith(inline));
  assert.ok(rendered.endsWith('<p><a href="/en/drohnenshow-preise/" class="link">View pricing <span aria-hidden="true">→</span></a></p>'));
  assert.doesNotMatch(rendered, /class="btn/);
  assert.equal(renderPostLinks('<p><a href="/kontakt/">Anfragen</a></p>', noVideo), '<p><a href="/kontakt/" class="btn primary">Anfragen</a></p>');
});

test('YouTube links become the shared two-click player of the reference pages, titled by their heading', () => {
  const { youtubeEmbedHtml } = embed;
  const poster = { src: '/media/blog/youtube/2b5Y9QjZ4UQ.webp', width: 1280, height: 720 };
  const html = '<h3 id="arena">Weihnachtssingen &#x26; Arena</h3><p>Text.</p><p><a href="https://youtu.be/2b5Y9QjZ4UQ?si=x">Video ansehen</a></p>';
  const rendered = renderPostLinks(html, {
    poster: (id) => (id === '2b5Y9QjZ4UQ' ? poster : undefined),
    embed: (video) => youtubeEmbedHtml({ ...video, playLabel: 'Video abspielen', note: 'Hinweis', openLabel: 'Auf YouTube ansehen', openNote: 'Neuer Tab' }),
  });
  assert.ok(rendered.startsWith('<h3 id="arena">Weihnachtssingen &#x26; Arena</h3><p>Text.</p>'));
  assert.match(rendered, /<div class="yt" data-yt="2b5Y9QjZ4UQ" data-yt-title="Weihnachtssingen &amp; Arena">/);
  assert.match(rendered, /aria-label="Video abspielen: Weihnachtssingen &amp; Arena"/);
  assert.match(rendered, /<img src="\/media\/blog\/youtube\/2b5Y9QjZ4UQ\.webp" width="1280" height="720"/);
  assert.doesNotMatch(rendered, /<p><div/);
  // ohne lokales Vorschaubild bleibt der Film ein Textlink
  assert.match(renderPostLinks(html, noVideo), /class="link">Video ansehen <span/);
});

test('films whose owners block embedding open YouTube in a new tab instead of the inline player', () => {
  const { youtubeEmbedHtml, NO_EMBED } = embed;
  const labels = { playLabel: 'Video abspielen', note: 'Hinweis', openLabel: 'Auf YouTube ansehen', openNote: 'Neuer Tab' };
  const poster = { src: '/media/blog/youtube/gS22Hjtd4RA.webp', width: 1280, height: 720 };
  const html = youtubeEmbedHtml({ id: 'gS22Hjtd4RA', title: 'Arena', poster, ...labels });
  assert.ok(NO_EMBED.has('gS22Hjtd4RA'));
  assert.match(html, /^<div class="yt is-external">/);
  assert.match(html, /<a class="yt-poster" href="https:\/\/www\.youtube\.com\/watch\?v=gS22Hjtd4RA" target="_blank" rel="noopener" aria-label="Auf YouTube ansehen: Arena">/);
  assert.doesNotMatch(html, /data-yt/);
  assert.match(html, /<p class="yt-note">Neuer Tab<\/p>/);
  assert.doesNotMatch(youtubeEmbedHtml({ id: '2b5Y9QjZ4UQ', title: 'X', poster, ...labels }), /target=/);
});

test('every YouTube film linked from a post has a local high-resolution poster', async () => {
  const sharp = (await import('sharp')).default;
  const posts = new URL('../content/posts/', import.meta.url);
  const ids = new Set();
  for (const file of globSync('**/*.md', { cwd: posts })) {
    for (const [, href] of readFileSync(new URL(file, posts), 'utf8').matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) {
      const id = youtubeId(href);
      if (id) ids.add(id);
    }
  }
  assert.ok(ids.size > 0);
  for (const id of ids) {
    const { width, height } = await sharp(fileURLToPath(new URL(`../../public/media/blog/youtube/${id}.webp`, import.meta.url))).metadata();
    assert.equal(Math.round(width * 9 / 16), height, `${id}: 16:9`);
    // maxresdefault (1280) wo YouTube es anbietet; sd/hq nur, wenn der Film keine höhere Auflösung hat
    assert.ok(width >= 1280 || ['d8DzW5xIMkc', 'mqcyXwUE024'].includes(id), `${id}: ${width} px`);
  }
});

test('migrated posts use the shared enquiry and omit legacy artwork and emoji', () => {
  const posts = new URL('../content/posts/', import.meta.url);
  for (const file of globSync('**/*.md', { cwd: posts })) {
    const contents = readFileSync(new URL(file, posts), 'utf8');
    if (!/^legacyPath:/m.test(contents)) continue;
    const body = contents.split(/^---\s*$/m).at(-1);
    assert.doesNotMatch(body, /350a8cc09aa9f85f1626c8c5e166eaac33cc2e79a4cd8041453ac8536b470ff0/, file);
    assert.doesNotMatch(body, /^\[[^\]]+\]\(\/(?:en\/|nl\/)?kontakt\/\)\s*$/m, file);
    assert.doesNotMatch(body, /\p{Extended_Pictographic}/u, file);
  }
});

test('the superseded English fireworks article points directly to its canonical article', async () => {
  const { CONSOLIDATED_POST_ALIASES } = await import('../i18n/public-routes.mjs');
  const { localizedHref } = await import('../i18n/routing.mjs');
  const root = new URL('../../', import.meta.url);
  const slug = 'netherlands-fireworks-ban-impact-on-new-years-celebrations-2026-new';
  const article = `/en/blog/2025-08-05-${slug}`;
  const alternate = `/en/${slug}`;
  const canonical = localizedHref('/blog/2025-07-14-niederlande-feuerwerk-verbot/', 'en');
  assert.equal(canonical, '/en/blog/netherlands-fireworks-ban/');
  assert.match(readFileSync(new URL(`src/content/posts/en/2025-08-05-${slug}.md`, root), 'utf8'), /^draft: true$/m);
  const pagesRedirects = readFileSync(new URL('public/_redirects', root), 'utf8').split('\n');
  const apacheRedirects = readFileSync(new URL('public/.htaccess', root), 'utf8').split('\n');
  for (const source of [article, alternate]) {
    assert.equal(localizedHref(CONSOLIDATED_POST_ALIASES[`${source}/`], 'en'), canonical);
    assert.ok(pagesRedirects.includes(`${source} ${canonical} 301`));
    assert.ok(pagesRedirects.includes(`${source}/ ${canonical} 301`));
    assert.ok(apacheRedirects.includes(`RewriteRule ^${source.slice(1)}/?$ ${canonical} [R=301,L]`));
  }
});

test('the article back link is a text link with its own label, not a button repeating the topic', () => {
  const template = readFileSync(new URL('../templates/BlogPost.astro', import.meta.url), 'utf8');
  const back = template.match(/<a class="([^"]*)post-back"[^>]*>[\s\S]*?<\/a>/);
  assert.ok(back, 'Rücklink fehlt');
  assert.equal(back[1].trim(), 'link');
  assert.match(back[0], /t\('blog\.backToBlog'\)/);
});
