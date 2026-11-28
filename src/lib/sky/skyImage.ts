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
