// Mitgelieferte WordPress-Bilder (.png), siehe src/lib/bundled-media.mjs. Die Endung steht im Routennamen, damit
// trailingSlash 'always' die Datei nicht als Seite behandelt.
import { wordpressMediaEndpoint } from './_endpoint';

const endpoint = wordpressMediaEndpoint('png');
export const getStaticPaths = endpoint.getStaticPaths;
export const GET = endpoint.GET;
