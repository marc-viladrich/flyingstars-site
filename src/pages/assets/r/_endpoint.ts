// Gemeinsamer Handler für verkleinerte statische Rasterbilder unter /assets/r/<name>.<format>, siehe src/lib/asset-renditions.mjs.
import type { APIRoute, GetStaticPaths } from 'astro';
import { allRenditions, renderRendition } from '../../../lib/asset-renditions.mjs';

export function renditionEndpoint(format: 'webp' | 'avif') {
  const suffix = `.${format}`;
  const mime = format === 'avif' ? 'image/avif' : 'image/webp';
  const getStaticPaths = (async () =>
    (await allRenditions())
      .filter((entry) => entry.format === format && entry.name.endsWith(suffix))
      .map(({ name, file, width }) => ({
        params: { name: name.slice(0, -suffix.length) },
        props: { file, width },
      }))) satisfies GetStaticPaths;
  const GET: APIRoute = async ({ props }) => {
    const body = await renderRendition(props.file as string, props.width as number, format);
    return new Response(new Uint8Array(body), { headers: { 'Content-Type': mime } });
  };
  return { getStaticPaths, GET };
}
