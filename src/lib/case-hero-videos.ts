import { videoPath, videos } from './videos.ts';
import type { CaseHeroSource } from '../scripts/hero-video-sizing.ts';

// ffprobe dimensions of the actual case-study loops (including the old GIF exports).
const localSizes: Record<string, readonly [number, number]> = {
  '/media/projekte/airpower24/airpower-gif.mp4': [426, 240],
  '/media/projekte/boellerciao/deutsche-umwelthilfe-featured.mp4': [426, 240],
  '/media/projekte/eisenhuettenstadt-75/eisenhuettenstadt-gif.mp4': [426, 240],
  '/media/projekte/extraschicht-duisburg/duisburg-extraschicht-gif.mp4': [426, 240],
  '/media/projekte/fruehlingsfest-essen/fruehlingsfest-gif.mp4': [320, 240],
  '/media/projekte/movie-park-germany/moviepark-featured.mp4': [426, 240],
  '/media/projekte/nfl-muenchen/nfl.mp4': [426, 240],
  '/media/projekte/siemens-mobility/siemens-gif.mp4': [426, 240],
  '/media/projekte/sonnemondsterne/sonnemondsterne-featured.mp4': [426, 240],
  '/media/projekte/spotify-luciano-apache/spotify-gif.mp4': [320, 240],
  '/media/projekte/vw-50-golf/vw-gif-n.mp4': [426, 240],
  '/media/projekte/westfalen-100/westfalen-featured.mp4': [426, 240],
};

const remoteLoops: readonly string[] = [videos.bokkenrijders, videos.nfl, videos.ford, videos.puma];

export function caseHeroSources(src?: string): CaseHeroSource[] {
  if (!src) return [];
  const size = Object.hasOwn(localSizes, src) ? localSizes[src] : undefined;
  if (size) return [{ src, width: size[0], height: size[1] }];
  if (!remoteLoops.includes(src)) return [];

  const sources = [
    { src: videoPath(src, 'preview'), width: 960, height: 540 },
    { src: videoPath(src), width: 1280, height: 720 },
  ];
  if (src === videos.ford) sources.unshift({ src: videoPath(src, 'mobile'), width: 854, height: 480 });
  return sources;
}
