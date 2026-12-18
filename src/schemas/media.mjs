import {fieldPolicy} from '../i18n/field-policy.mjs';
import {z} from 'zod';
// Shared by ordinary section images and case-study photographs.
export const imageSource = z.union([fieldPolicy(z.url({protocol:/^https$/}), 'shared'),fieldPolicy(z.string().regex(/^\/(?:assets|media\/wordpress)\/[a-f0-9]{64}\.(?:png|jpg|webp)$/), 'shared')]).describe('URL im Medienspeicher oder geprüfter Editor-Upload').meta({'x-afe':{label:'Bild',help:'Bild aus der Mediathek oder ein geprüfter Upload'}});
/**
 * A text field that stores the path of one image file (a logo, a sharing image, a motif preview) is an image field too:
 * the editor shows the picture with preview and the media library instead of a path input (format "image", AFE media
 * field; Marc, 17.12.2026: „nur ein Path statt Bild … das darf es nirgends geben“). Existing metadata stays.
 * @template {import('zod').ZodType} T @param {T} schema @param {string} [policy] media policy for choosing a file @returns {T}
 */
export const imagePath = (schema, policy) => {
  const own = schema.meta() ?? {};
  return schema.meta({ ...own, format: 'image', 'x-afe': { ...own['x-afe'], ...(policy ? { media: { policy, shape: { kind: 'path' } } } : {}) } });
};
export const imageMetadata = {format:'image','x-afe':{widget:'flyingstars/image',media:{policy:'flyingstars/uploads',shape:{kind:'object',source:['src'],alt:['alt'],width:['width'],height:['height']}}}};

// Logos (Laufband, Presse, Qualität & Sicherheit): Bildfeld mit Vorschau, Auswahl aus „Logos & Marken“ in der Mediathek
export const brandPath = imagePath(fieldPolicy(z.string().regex(/^\/brand\/[a-z0-9/._-]+\.(svg|png|webp)$/).describe('Logo aus „Logos & Marken“ in der Mediathek'), 'shared'), 'flyingstars/logos');
