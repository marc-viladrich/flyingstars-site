import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { localizedCollection } from '../i18n/content';
import { contentRoute } from '../i18n/public-routes.mjs';
import { entryPath, LOCALES, LOCALE_NAMES, localizedHref } from '../i18n/routing.mjs';
import { forPath } from '../i18n/server';
import { getSite } from '../site.config';

const pages = [
  ['/', 'Drohnenshows', 'Drone shows', 'Droneshows'],
  ['/drohnenshow-preise/', 'Preise', 'Pricing', 'Prijzen'],
  ['/drohnenshow-hochzeit/', 'Hochzeit', 'Weddings', 'Bruiloften'],
  ['/drohnenshow-indoor/', 'Indoor', 'Indoor', 'Indoor'],
  ['/drohnenshow-werbung/', 'Werbung', 'Advertising', 'Reclame'],
  ['/referenzen/', 'Referenzen', 'Our work', 'Onze shows'],
  ['/faq/', 'Häufige Fragen', 'Frequently asked questions', 'Veelgestelde vragen'],
  ['/blog/', 'Blog', 'Blog', 'Blog'],
  ['/ueber-uns/', 'Über uns', 'About us', 'Over ons'],
  ['/presse/', 'Presse', 'Press coverage', 'Pers'],
  ['/nachhaltigkeit/', 'Nachhaltigkeit', 'Sustainability', 'Duurzaamheid'],
  ['/kontakt/', 'Kontakt', 'Contact', 'Contact'],
];

export const GET: APIRoute = async ({ site }) => {
  const entries = await getCollection('pages', page => !page.data.noindex);
  const descriptions = new Map(entries.map(({ id, data }) => [entryPath(id), data.description]));
  const lines = ['# FlyingStars', '', '> ' + getSite('en').description];
  for (const locale of LOCALES) {
    const { t, fact } = forPath(localizedHref('/', locale));
    lines.push('', '## ' + LOCALE_NAMES[locale], '');
    for (const [path, de, en, nl] of pages) {
      const route = localizedHref(path, locale);
      const description = path === '/blog/' ? t('blogindex.howDroneShowsWorkHowTheyReProgrammedAndHow')
        : path === '/drohnenshow-preise/' ? t('preise.metaDescription') : descriptions.get(route);
      if (!description) continue;
      const summary = fact(description).split('☎')[0].replaceAll(' ✓ ', ' · ').replace(/\s+/g, ' ').trim();
      lines.push(`- [${{ de, en, nl }[locale]}](${new URL(route, site)}): ${summary}`);
    }
    const projects = await localizedCollection('projects', locale, ({ data }) =>
      !data.draft && data.featured && data.showcase);
    if (projects.length) {
      lines.push('', '## ' + { de: 'Fallstudien', en: 'Case studies', nl: 'Praktijkvoorbeelden' }[locale], '');
      for (const { id, data } of projects) {
        const route = contentRoute('projects', id, data);
        if (!route || !data.showcase) continue;
        const { name, meta } = data.showcase;
        lines.push(`- [${name}](${new URL(route, site)}): ${fact(meta.description)}`);
      }
    }
  }
  return new Response(lines.join('\n') + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
