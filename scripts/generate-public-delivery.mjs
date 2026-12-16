import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {deliveryRedirects,htaccessText,pagesRedirectsText} from './lib/public-delivery.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const redirects=await deliveryRedirects(root);
await writeFile(new URL('../public/.htaccess',import.meta.url),htaccessText(redirects));
await writeFile(new URL('../public/_redirects',import.meta.url),pagesRedirectsText(redirects));
console.log(`public/.htaccess und public/_redirects: ${redirects.length} Weiterleitungen (docs/url-struktur.md).`);
