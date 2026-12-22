import sharp from 'sharp';
import { icons, themeColor } from '../lib/site-icons';

export function getStaticPaths() {
  return icons.map(({ name, size }) => ({ params: { icon: name }, props: { size } }));
}

export async function GET({ props: { size } }: { props: { size: number } }) {
  // Das SVG direkt in Zielauflösung rastern. iOS setzt die abgerundeten Ecken selbst.
  const png = await sharp('public/favicon.svg', { density: 72 * size / 32 })
    .resize(size, size).flatten({ background: themeColor }).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
}
