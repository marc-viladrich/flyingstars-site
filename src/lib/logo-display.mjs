import {localImageSize} from './local-image-size.mjs';

/** The list index belongs to the caller. A failed asset never shifts that index.
 * @param {string | undefined} src
 * @param {{cleared?: boolean, optimize?: (src: string, height: number) => Promise<any>}} options
 */
export async function logoDisplay(src, {cleared=true, optimize=undefined}={}) {
  if (!cleared) return {display:'text',reason:'Keine Logofreigabe'};
  if (!src) return {display:'unavailable',reason:'Logo fehlt'};
  try {
    const local=src.startsWith('/brand/logos/') || src.endsWith('.svg');
    const asset=local ? {src,...await localImageSize(src)} : await optimize?.(src,92);
    if (!asset?.width || !asset.height) throw Error('Maße fehlen');
    return {display:'logo',asset};
  } catch {
    return {display:'unavailable',reason:'Logodatei fehlt oder ist nicht lesbar'};
  }
}
