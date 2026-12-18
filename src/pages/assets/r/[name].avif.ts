// Verkleinerte Fassungen statischer Rasterbilder (.avif), siehe src/lib/asset-renditions.mjs. Die Endung steht im
// Routennamen, damit trailingSlash 'always' die Datei nicht als Seite behandelt.
import { renditionEndpoint } from './_endpoint';

const endpoint = renditionEndpoint('avif');
export const getStaticPaths = endpoint.getStaticPaths;
export const GET = endpoint.GET;
