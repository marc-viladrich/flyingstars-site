import { getCollection } from 'astro:content';
import sharp from 'sharp';
import { cornerstones } from '../../components/blog/cornerstone';
import { OG_HEIGHT, OG_QUALITY, OG_WIDTH, ogFit, ogImageName, ogSourceFile } from '../../lib/og-image.mjs';

// Vorschaubilder für Social Sharing (src/lib/og-image.mjs): ein 1200 × 630-JPEG je Quellbild, das eine Seite als
// og:image nutzt. Seitenbilder (pages.image), Titelbilder der Fallstudien und Blogartikel (Cornerstone: Titelbild 16:9);
// Base.astro verweist darauf.
export async function getStaticPaths() {
  // Editor-Vorschaubuild (AFE_MODE=editor): noindex, kein Teilen, also keine Sharp-Umrechnung der OG-Bilder.
  if (process.env.AFE_MODE === 'editor') return [];
  const pages = await getCollection('pages');
  const projects = await getCollection('projects', (entry) => !entry.data.draft && entry.data.showcase);
  const posts = await getCollection('posts', (entry) => !entry.data.draft);
  const sources = new Set<string>([
    ...pages.map((entry) => entry.data.image),
    ...projects.map((entry) => entry.data.cover?.src),
    ...posts.map((entry) => entry.data.cover?.src),
    ...cornerstones().map((article) => article.cover.social[0]?.src),
  ].filter((src): src is string => Boolean(src)));
  return [...sources].map((src) => ({ params: { name: ogImageName(src) }, props: { src } }));
}

export async function GET({ props }: { props: { src: string } }) {
  const input = sharp(ogSourceFile(props.src)).rotate();
  const { width = OG_WIDTH, height = OG_HEIGHT } = await input.metadata();
  const fit = ogFit(props.src, width, height);
  let image: ReturnType<typeof sharp>;
  if (fit.mode === 'cover') {
    image = input.resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover', position: fit.position });
  } else {
    // Ganzes Motiv auf abgedunkeltem, unscharfem Grund aus demselben Foto
    const ground = await input.clone().resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover' }).blur(28).modulate({ brightness: 0.35 }).toBuffer();
    const front = await input.clone().resize(OG_WIDTH, OG_HEIGHT, { fit: 'inside' }).toBuffer();
    image = sharp(ground).composite([{ input: front, gravity: 'centre' }]);
  }
  const bytes = await image.flatten({ background: '#05070d' }).jpeg({ quality: OG_QUALITY, mozjpeg: true, progressive: true }).toBuffer();
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/jpeg' } });
}
