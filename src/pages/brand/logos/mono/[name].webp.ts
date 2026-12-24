// WebP-Fassungen einfarbiger Logos, beim Build abgeleitet (welche und warum: src/lib/mono-logo.mjs). Die .png- und
// .svg-Adressen bleiben für bestehende Verweise bestehen.
import type { APIRoute, GetStaticPaths } from 'astro';
import { monoWebpNames, renderMonoWebp } from '../../../../lib/mono-logo.mjs';

export const getStaticPaths = (async () => (await monoWebpNames()).map((name) => ({ params: { name } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => {
  const { body, type } = await renderMonoWebp(params.name!);
  return new Response(new Uint8Array(body), { headers: { 'Content-Type': type } });
};
