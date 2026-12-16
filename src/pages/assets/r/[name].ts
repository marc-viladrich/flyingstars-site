// Verkleinerte Fassungen statischer Rasterbilder als statische Dateien (/assets/r/<name>), siehe src/lib/asset-renditions.mjs.
import type { APIRoute } from 'astro';
import { allRenditions, renderRendition } from '../../../lib/asset-renditions.mjs';

export async function getStaticPaths() {
  return (await allRenditions()).map(({ name, file, width, format }) => ({ params: { name }, props: { file, width, format } }));
}

export const GET: APIRoute = async ({ props }) => {
  const format = (props.format as 'webp' | 'avif') ?? 'webp';
  const body = await renderRendition(props.file as string, props.width as number, format);
  return new Response(new Uint8Array(body), { headers: { 'Content-Type': format === 'avif' ? 'image/avif' : 'image/webp' } });
};
