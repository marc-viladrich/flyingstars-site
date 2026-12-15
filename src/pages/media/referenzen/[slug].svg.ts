import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { cardTeaser, posterStillOf } from '../../../components/projects/refs';
import { referencePoster } from '../../../lib/reference-poster.mjs';

export async function getStaticPaths() {
  const projects = await getCollection('projects', p => !p.data.draft);
  const slugs = new Set(projects.flatMap(p => [cardTeaser(p)?.slug, posterStillOf(p)]).filter(Boolean));
  return [...slugs].map(slug => ({ params: { slug } }));
}

export const GET: APIRoute = async ({ params }) => new Response(await referencePoster(params.slug!), {
  headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
});
