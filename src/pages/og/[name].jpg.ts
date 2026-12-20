import { getCollection } from 'astro:content';
import { cornerstones } from '../../components/blog/cornerstone';
import { ogImageName, renderOgImage } from '../../lib/og-image.mjs';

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
  const bytes = await renderOgImage(props.src);
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/jpeg' } });
}
