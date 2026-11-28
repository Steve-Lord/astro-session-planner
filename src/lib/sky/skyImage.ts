import type { Target } from '../types';

export const SKY_SURVEY = 'CDS/P/DSS2/color';
export const SKY_WIDTH_PX = 720;
export const SKY_MAX_FOV_DEG = 10;
export const SKY_ENDPOINT = 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits';

export interface SkyImageRequest {
  url: string;
  fovDeg: number;
  widthPx: number;
  heightPx: number;
}

/** hips2fits request covering the whole preview viewBox, or null when the field is too wide. */
export function skyImageRequest(
  target: Pick<Target, 'ra' | 'dec'>,
  geom: { vbW: number; h: number; s: number },
): SkyImageRequest | null {
  const fieldDeg = geom.vbW / geom.s / 60;
  if (fieldDeg > SKY_MAX_FOV_DEG) return null;
  const fovDeg = Number(fieldDeg.toPrecision(3));
  const heightPx = Math.max(8, Math.round((SKY_WIDTH_PX * geom.h) / geom.vbW / 8) * 8);
  const q = new URLSearchParams({
    hips: SKY_SURVEY,
    width: String(SKY_WIDTH_PX),
    height: String(heightPx),
    fov: String(fovDeg),
    projection: 'TAN',
    ra: target.ra.toFixed(4),
    dec: target.dec.toFixed(4),
    format: 'jpg',
  });
  return { url: `${SKY_ENDPOINT}?${q.toString()}`, fovDeg, widthPx: SKY_WIDTH_PX, heightPx };
}

export type SkyImageResult = { ok: true; blobUrl: string } | { ok: false; reason: 'offline' | 'failed' };

/** Fetches a sky image into a blob URL (the service worker answers repeat requests from its cache). Never throws. */
export async function loadSkyImage(
  url: string,
  deps: { fetch?: typeof fetch; online?: () => boolean; createObjectURL?: (b: Blob) => string } = {},
): Promise<SkyImageResult> {
  const doFetch = deps.fetch ?? ((u, i) => fetch(u, i));
  const online = deps.online ?? (() => navigator.onLine);
  const create = deps.createObjectURL ?? ((b) => URL.createObjectURL(b));
  try {
    const res = await doFetch(url, { mode: 'cors' });
    if (!res.ok) return { ok: false, reason: 'failed' };
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return { ok: false, reason: 'failed' };
    return { ok: true, blobUrl: create(blob) };
  } catch {
    return { ok: false, reason: online() ? 'failed' : 'offline' };
  }
}

export function releaseSkyImage(blobUrl: string | null, revoke: (u: string) => void = (u) => URL.revokeObjectURL(u)): void {
  if (blobUrl) revoke(blobUrl);
}
