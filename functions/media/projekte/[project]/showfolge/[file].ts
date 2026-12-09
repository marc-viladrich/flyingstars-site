import { serveFsbAsset, type FsbAssetContext } from '../../../../_lib/fsb-response';

export async function onRequestGet(context: FsbAssetContext) {
  return serveFsbAsset(context);
}
