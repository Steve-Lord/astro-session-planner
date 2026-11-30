import { describe, expect, it } from 'vitest';
import {
  SEESTAR_RIG, availableFilters, factorLabel, imageScaleArcsec, resolveRig, samplingHint,
} from '../../src/lib/gear/rig';
import { SEESTAR_S50_PRO, SEESTAR_S50_PRO_SPEC, fovArcmin, withMount } from '../../src/lib/gear/fit';
import type { CameraSpec, PartLists, Rig, TelescopeSpec } from '../../src/lib/types';

const cam: CameraSpec = {
  id: 'c', maker: 'M', model: 'Cam', colour: 'colour', pixelUm: 3.76, pixelsW: 6248, pixelsH: 4176,
  source: 'https://example.com/', checked: '2026-11-29', builtIn: false,
};
const tel: TelescopeSpec = {
  id: 't', maker: 'M', model: 'Scope', apertureMm: 80, focalLengthMm: 400,
  reducers: [{ name: '0.8× reducer', factor: 0.8 }], source: 'https://example.com/', checked: '2026-11-29', builtIn: false,
};
const parts = (c: CameraSpec = cam): PartLists => ({ cameras: [c], telescopes: [tel], smartScopes: [SEESTAR_S50_PRO_SPEC] });
const rig = (over: Partial<Rig> & { factor?: number } = {}): Rig => ({
  id: 'r', name: 'R', parts: { kind: 'camera', cameraId: 'c', telescopeId: 't', factor: over.factor ?? 1 },
  mount: 'eq', minAltDeg: 20, filterIds: ['none'], builtIn: false, ...over,
});

describe('resolveRig', () => {
  it("resolves the Seestar rig to exactly today's Gear", () => {
    const p = { cameras: [], telescopes: [], smartScopes: [SEESTAR_S50_PRO_SPEC] };
    expect(resolveRig(SEESTAR_RIG, p)).toEqual(SEESTAR_S50_PRO);
    expect(resolveRig({ ...SEESTAR_RIG, mount: 'eq' }, p)).toEqual(withMount(SEESTAR_S50_PRO, 'eq'));
  });

  it('camera rig uses pixels × size when no published size', () => {
    const g = resolveRig(rig(), parts())!;
    expect(g.sensorWmm).toBeCloseTo(23.49, 2);
    expect(g.sensorHmm).toBeCloseTo(15.7, 2);
    expect(g.focalLengthMm).toBe(400);
    expect(g.maxAltDeg).toBe(90);
  });

  it('published sensor size wins', () => {
    const g = resolveRig(rig(), parts({ ...cam, sensorWmm: 23.5, sensorHmm: 15.7 }))!;
    expect(g.sensorWmm).toBe(23.5);
    expect(g.sensorHmm).toBe(15.7);
  });

  it('factor scales focal length and shrinks the field', () => {
    const g1 = resolveRig(rig(), parts())!;
    const g85 = resolveRig(rig({ factor: 0.85 }), parts())!;
    expect(g85.focalLengthMm).toBe(340);
    expect(Math.abs(fovArcmin(g85).long / (fovArcmin(g1).long / 0.85) - 1)).toBeLessThan(0.01);
  });

  it('missing part resolves to null', () => {
    const bad: Rig = { ...rig(), parts: { kind: 'camera', cameraId: 'c', telescopeId: 'nope', factor: 1 } };
    expect(resolveRig(bad, parts())).toBeNull();
    expect(resolveRig(rig(), parts({ ...cam, pixelsH: undefined }))).toBeNull();
  });

  it('filters follow the camera colour and the ticked ids', () => {
    const ids = (r: Rig, p: PartLists) => resolveRig(r, p)!.filters.map((f) => f.id);
    expect(ids(rig({ filterIds: ['dual-band', 'none'] }), parts())).toEqual(['none', 'dual-band']);
    const mono = parts({ ...cam, colour: 'mono' });
    expect(resolveRig(rig({ filterIds: ['narrowband'] }), mono)!.filters)
      .toEqual([{ id: 'narrowband', name: 'Narrowband (Hα/OIII/SII)', kind: 'narrowband' }]);
    expect(resolveRig(rig({ filterIds: ['dual-band'] }), mono)!.filters).toEqual([]);
    expect(availableFilters(rig(), mono).map((f) => f.id)).toEqual(['lrgb', 'narrowband']);
  });
});

describe('image scale and sampling', () => {
  it('Seestar scale and hints', () => {
    const s = imageScaleArcsec(SEESTAR_S50_PRO);
    expect(s).toBeCloseTo(2.3, 2);
    expect(samplingHint(s)).toBe('well sampled');
    expect(samplingHint(0.79)).toBe('oversampled');
    expect(samplingHint(0.8)).toBe('well sampled');
    expect(samplingHint(2.5)).toBe('well sampled');
    expect(samplingHint(2.51)).toBe('undersampled');
  });
});

describe('factorLabel', () => {
  it('names none, reducers and custom factors', () => {
    expect(factorLabel(1, tel)).toBe('none');
    expect(factorLabel(0.8, tel)).toBe('0.8× reducer');
    expect(factorLabel(0.85, tel)).toBe('custom 0.85×');
    expect(factorLabel(0.7, tel)).toBe('custom 0.7×');
  });
});
