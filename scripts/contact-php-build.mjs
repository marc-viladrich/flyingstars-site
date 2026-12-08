// Astro-Integration: schreibt die Daten des PHP-Kontaktformulars (scripts/contact-php-data.mjs) beim Build frisch nach
// dist/api/_lib/contact-data.json. So passen Übersetzungen und Preise auf Hetzner auch dann zum Build, wenn eine
// Inhaltsänderung aus dem Editor ohne CI online geht und die eingecheckte Kopie in public/ noch den alten Stand hat.
import { writeFileSync } from 'node:fs';

export function contactPhpData() {
  return {
    name: 'flyingstars:contact-php-data',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const { contactData, serialize } = await import('./contact-php-data.mjs');
        writeFileSync(new URL('api/_lib/contact-data.json', dir), serialize(contactData()));
        logger.info('api/_lib/contact-data.json aus dem Quellstand erzeugt');
      },
    },
  };
}
