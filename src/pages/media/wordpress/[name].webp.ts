// Mitgelieferte WordPress-Bilder (.webp), siehe src/lib/bundled-media.mjs. Die Endung steht im Routennamen, damit
// trailingSlash 'always' die Datei nicht als Seite behandelt.
import { wordpressMediaEndpoint } from './_endpoint';

const endpoint = wordpressMediaEndpoint('webp');
export const getStaticPaths = endpoint.getStaticPaths;
export const GET = endpoint.GET;
