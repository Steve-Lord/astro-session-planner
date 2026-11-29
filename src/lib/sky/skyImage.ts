import type { Target } from '../types';

export const SKY_SURVEY = 'CDS/P/DSS2/color';
export const SKY_WIDTH_PX = 720;
export const SKY_MAX_FOV_DEG = 10;
export const SKY_ENDPOINT = 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits';

export const SKY_TIMEOUT_MS = 20_000;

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
  // hips2fits applies `fov` to the larger image side (live check 2026-11-28: 200x100 and 100x200 at fov=1
  // both gave CDELT 0.0050 deg/px). The height is at most 220 px < the 720 px width, so fov spans the width.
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
  deps: { fetch?: typeof fetch; online?: () => boolean; createObjectURL?: (b: Blob) => string; timeoutMs?: number } = {},
): Promise<SkyImageResult> {
  const doFetch = deps.fetch ?? ((u, i) => fetch(u, i));
  const online = deps.online ?? (() => navigator.onLine);
  const create = deps.createObjectURL ?? ((b) => URL.createObjectURL(b));
  try {
    const res = await doFetch(url, { mode: 'cors', signal: AbortSignal.timeout(deps.timeoutMs ?? SKY_TIMEOUT_MS) });
    if (!res.ok) return { ok: false, reason: 'failed' };
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return { ok: false, reason: 'failed' };
    return { ok: true, blobUrl: create(blob) };
  } catch (e) {
    // A stalled load (weak signal) is a failure, not "offline": the button must come back with the retry message.
    if (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')) return { ok: false, reason: 'failed' };
    return { ok: false, reason: online() ? 'failed' : 'offline' };
  }
}

export function releaseSkyImage(blobUrl: string | null, revoke: (u: string) => void = (u) => URL.revokeObjectURL(u)): void {
  if (blobUrl) revoke(blobUrl);
}
