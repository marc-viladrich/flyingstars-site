// Verkleinerte Fassungen der /assets/-Bilder als statische Dateien (/assets/r/<sha256>-<breite>.webp), siehe src/lib/asset-renditions.mjs.
import type { APIRoute } from 'astro';
import { allRenditions, renderRendition } from '../../../lib/asset-renditions.mjs';

export async function getStaticPaths() {
  return (await allRenditions()).map(({ name, file, width }) => ({ params: { name }, props: { file, width } }));
}

export const GET: APIRoute = async ({ props }) => {
  const body = await renderRendition(props.file as string, props.width as number);
  return new Response(new Uint8Array(body), { headers: { 'Content-Type': 'image/webp' } });
};
