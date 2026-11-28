import { describe, expect, it } from 'vitest';
import { SEESTAR_S50_PRO, frameFit } from '../../src/lib/gear/fit';
import { framePreview, previewGeometry } from '../../src/lib/gear/preview';
import { SKY_ENDPOINT, skyImageRequest } from '../../src/lib/sky/skyImage';
import type { Target } from '../../src/lib/types';

describe('skyImageRequest', () => {
  it('pins the query', () => {
    const r = skyImageRequest({ ra: 314.7499, dec: 44.31234 }, { vbW: 358, h: 200, s: 2 })!;
    expect(r.url.startsWith(SKY_ENDPOINT + '?')).toBe(true);
    const q = new URL(r.url).searchParams;
    expect([...q.keys()]).toEqual(['hips', 'width', 'height', 'fov', 'projection', 'ra', 'dec', 'format']);
    expect(Object.fromEntries(q)).toEqual({
      hips: 'CDS/P/DSS2/color', width: '720', height: '400', fov: '2.98',
      projection: 'TAN', ra: '314.7499', dec: '44.3123', format: 'jpg',
    });
    expect(r.url).toContain('hips=CDS%2FP%2FDSS2%2Fcolor');
    expect(r).toMatchObject({ fovDeg: 2.98, widthPx: 720, heightPx: 400 });
  });

  it('is stable', () => {
    const a = skyImageRequest({ ra: 314.7499, dec: 44.31234 }, { vbW: 358, h: 200, s: 2 });
    const b = skyImageRequest({ ra: 314.7499 + 1e-9, dec: 44.31234 - 1e-9 }, { vbW: 358, h: 200 + 1e-9, s: 2 + 1e-9 });
    expect(b!.url).toBe(a!.url);
  });

  it('refuses huge fields', () => {
    const at = (fieldDeg: number) => skyImageRequest({ ra: 1, dec: 1 }, { vbW: fieldDeg * 60, h: 200, s: 1 });
    expect(at(10)).not.toBeNull();
    expect(at(10)!.fovDeg).toBe(10);
    expect(at(10.5)).toBeNull();
  });

  it('for a small object', () => {
    const t: Target = { id: 'T', names: ['T'], ra: 10, dec: 20, type: 'Neb', majArcmin: 10, minArcmin: 10,
      posAngle: null, mag: null, surfBr: null, emission: 'emission' };
    const g = previewGeometry(framePreview(t, SEESTAR_S50_PRO, frameFit(t, SEESTAR_S50_PRO, 0.05)));
    const r = skyImageRequest(t, g)!;
    expect(r.fovDeg).toBeCloseTo(358 / g.s / 60, 1);
    expect(r.fovDeg).toBeGreaterThan(2.4);
    expect(r.fovDeg).toBeLessThan(2.6);
    expect(r.heightPx % 8).toBe(0);
  });
});
