import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

let cached: string | null | undefined;

/** The bundled SKC logo as a data URI, so boards render offline. Null if it can't be read. */
export async function getStallBoardLogoDataUri(): Promise<string | null> {
  if (cached !== undefined) return cached;
  try {
    const asset = Asset.fromModule(require('../assets/skc-logo.png'));
    await asset.downloadAsync();
    if (!asset.localUri) throw new Error('no local uri');
    cached = `data:image/png;base64,${await new File(asset.localUri).base64()}`;
  } catch (e) {
    console.warn('Stall board logo unavailable, using website logo:', e);
    cached = null;
  }
  return cached;
}
