import type { APIRoute } from 'astro';
import { LOCALES, LOCALE_NAMES, localizedHref } from '../i18n/routing.mjs';
import { getSite } from '../site.config';

const pages = [
  ['/', 'Drohnenshows', 'Drone shows', 'Droneshows'],
  ['/drohnenshow-preise/', 'Preise', 'Pricing', 'Prijzen'],
  ['/referenzen/', 'Referenzen', 'Our work', 'Onze shows'],
  ['/faq/', 'Häufige Fragen', 'Frequently asked questions', 'Veelgestelde vragen'],
  ['/ueber-uns/', 'Über uns', 'About us', 'Over ons'],
  ['/kontakt/', 'Kontakt', 'Contact', 'Contact'],
];

export const GET: APIRoute = ({ site }) => {
  const lines = ['# FlyingStars', '', '> ' + getSite('en').description];
  for (const locale of LOCALES) {
    lines.push('', '## ' + LOCALE_NAMES[locale], '');
    for (const [path, de, en, nl] of pages) {
      lines.push(`- [${{ de, en, nl }[locale]}](${new URL(localizedHref(path, locale), site)})`);
    }
  }
  return new Response(lines.join('\n') + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
