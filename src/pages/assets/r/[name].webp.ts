// Verkleinerte Fassungen statischer Rasterbilder (.webp), siehe src/lib/asset-renditions.mjs. Die Endung steht im
// Routennamen, damit trailingSlash 'always' die Datei nicht als Seite behandelt.
import { renditionEndpoint } from './_endpoint';

const endpoint = renditionEndpoint('webp');
export const getStaticPaths = endpoint.getStaticPaths;
export const GET = endpoint.GET;
