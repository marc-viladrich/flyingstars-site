import { fieldPolicy } from '../i18n/field-policy.mjs';
import { z } from 'zod';

// Einheitliche Logo-Quelle für Kunden: weiße SVGs / Markenlogos unter public/brand/logos/,
// geprüfte Editor-Uploads (/assets/…) und historische WordPress-PNGs (/media/wordpress/…).
export const customerLogoSource = z.union([
  fieldPolicy(z.string().regex(/^\/brand\/logos\/[a-z0-9][a-z0-9._-]*\.(?:svg|png|webp)$/), 'shared'),
  fieldPolicy(z.string().regex(/^\/(?:assets|media\/wordpress)\/[a-f0-9]{64}\.(?:png|jpg|webp|svg)$/), 'shared'),
  fieldPolicy(z.url({ protocol: /^https$/ }), 'shared'),
]).describe('Logo aus „Logos & Marken“ oder geprüfter Upload').meta({
  'x-afe': { label: 'Logo-Datei', help: 'Bevorzugt ein weißes SVG aus „Logos & Marken“ oder ein geprüfter Upload' },
});

export const customerLogoMetadata = {
  format: 'image',
  'x-afe': {
    widget: 'flyingstars/image',
    media: {
      policy: 'flyingstars/logos',
      shape: { kind: 'object', source: ['src'], alt: ['alt'], width: ['width'], height: ['height'] },
    },
  },
};

export const customerSchema = z.object({
  name: fieldPolicy(z.string().min(1).describe('Name').meta({ 'x-afe': { label: 'Name' } }), 'shared'),
  logo: z.object({
    src: customerLogoSource,
    alt: fieldPolicy(z.string().optional().describe('Alternativtext (optional; ohne Angabe gilt der Kundenname)').meta({ 'x-afe': { label: 'Alternativtext' } }), 'shared'),
    width: fieldPolicy(z.number().int().positive().optional().describe('Quellbreite in Pixeln').meta({ 'x-afe': { label: 'Breite (px)', visibility: 'advanced' } }), 'shared'),
    height: fieldPolicy(z.number().int().positive().optional().describe('Quellhöhe in Pixeln').meta({ 'x-afe': { label: 'Höhe (px)', visibility: 'advanced' } }), 'shared'),
  }).strict().meta(customerLogoMetadata).describe('Logo'),
  detail: fieldPolicy(z.boolean().default(false).describe('PNG mit dunklen Innendetails (Bentley): nicht weiß einfärben').meta({ 'x-afe': { label: 'Dunkle Details behalten', visibility: 'advanced' } }), 'shared'),
  href: fieldPolicy(z.string().min(1).optional().describe('Linkziel (optional, z. B. Fallstudie)').meta({ 'x-afe': { label: 'Linkziel', format: 'url', visibility: 'advanced' } }), 'shared'),
  order: fieldPolicy(z.number().int().positive().describe('Reihenfolge').meta({ 'x-afe': { label: 'Reihenfolge' } }), 'shared'),
}).strict().meta({
  'x-afe': {
    collection: {
      label: 'Kunden',
      icon: 'building-2',
      title: ['name'],
      operations: ['create', 'update', 'delete'],
    },
  },
});
