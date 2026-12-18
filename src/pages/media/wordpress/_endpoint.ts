// Gemeinsamer Handler für mitgelieferte WordPress-Bilder unter /media/wordpress/<name>.<ext>, siehe src/lib/bundled-media.mjs.
import type { APIRoute, GetStaticPaths } from 'astro';
import { bundledImages, readBundledImage } from '../../../lib/bundled-media.mjs';

export function wordpressMediaEndpoint(ext: 'jpg' | 'png' | 'webp') {
  const suffix = `.${ext}`;
  const getStaticPaths = (async () =>
    (await bundledImages())
      .filter((file) => file.endsWith(suffix))
      .map((file) => ({ params: { name: file.slice(0, -suffix.length) } }))) satisfies GetStaticPaths;
  const GET: APIRoute = ({ params }) => readBundledImage(`${params.name}${suffix}`);
  return { getStaticPaths, GET };
}
