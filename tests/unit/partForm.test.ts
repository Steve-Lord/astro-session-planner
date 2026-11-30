import { describe, expect, it } from 'vitest';
import { validateCamera, validateTelescope } from '../../src/lib/gear/partForm';

const cam = (over: Record<string, string> = {}) => ({
  maker: 'Acme', model: 'Cam', colour: 'mono', pixelUm: '3.76', pixelsW: '6000', pixelsH: '4000', sensorWmm: '', sensorHmm: '', ...over,
});
const scope = (over: Record<string, string> = {}) => ({
  maker: 'Acme', model: 'Scope', apertureMm: '80', focalLengthMm: '400', ...over,
});

describe('validateCamera', () => {
  it('accepts a resolution and trims names', () => {
    const r = validateCamera(cam({ maker: ' Acme ' }));
    expect(r).toEqual({ ok: true, value: { maker: 'Acme', model: 'Cam', colour: 'mono', pixelUm: 3.76, pixelsW: 6000, pixelsH: 4000 } });
  });
  it('accepts a sensor size alone', () => {
    const r = validateCamera(cam({ pixelsW: '', pixelsH: '', sensorWmm: '23.5', sensorHmm: '15.7' }));
    expect(r).toEqual({ ok: true, value: { maker: 'Acme', model: 'Cam', colour: 'mono', pixelUm: 3.76, sensorWmm: 23.5, sensorHmm: 15.7 } });
  });
  it('requires maker and model', () => {
    expect(validateCamera(cam({ maker: ' ' })).ok).toBe(false);
    expect(validateCamera(cam({ model: '' })).ok).toBe(false);
  });
  it('pixel size edges 1 and 20 pass; 0.9 and 20.1 fail', () => {
    expect(validateCamera(cam({ pixelUm: '1' })).ok).toBe(true);
    expect(validateCamera(cam({ pixelUm: '20' })).ok).toBe(true);
    expect(validateCamera(cam({ pixelUm: '0.9' })).ok).toBe(false);
    expect(validateCamera(cam({ pixelUm: '20.1' })).ok).toBe(false);
  });
  it('needs the resolution or the size', () => {
    const none = validateCamera(cam({ pixelsW: '', pixelsH: '' }));
    expect(none).toEqual({ ok: false, error: 'Give either the resolution or the sensor size' });
    expect(validateCamera(cam({ pixelsH: '' })).ok).toBe(false);
    expect(validateCamera(cam({ pixelsW: '', pixelsH: '', sensorWmm: '20' })).ok).toBe(false);
  });
  it('range edges of counts and sides', () => {
    expect(validateCamera(cam({ pixelsW: '99' })).ok).toBe(false);
    expect(validateCamera(cam({ pixelsW: '20001' })).ok).toBe(false);
    expect(validateCamera(cam({ pixelsW: '100', pixelsH: '20000' })).ok).toBe(true);
    expect(validateCamera(cam({ pixelsW: '', pixelsH: '', sensorWmm: '0.9', sensorHmm: '10' })).ok).toBe(false);
    expect(validateCamera(cam({ pixelsW: '', pixelsH: '', sensorWmm: '100', sensorHmm: '1' })).ok).toBe(true);
    expect(validateCamera(cam({ pixelsW: '', pixelsH: '', sensorWmm: '100.1', sensorHmm: '1' })).ok).toBe(false);
  });
  it('rejects an invalid pair even when the other pair is fine', () => {
    expect(validateCamera(cam({ sensorWmm: '500', sensorHmm: '10' })).ok).toBe(false);
  });
  it('rejects non-numbers and a bad colour', () => {
    expect(validateCamera(cam({ pixelUm: 'abc' })).ok).toBe(false);
    expect(validateCamera(cam({ colour: 'purple' })).ok).toBe(false);
  });
});

describe('validateTelescope', () => {
  it('accepts a plain telescope', () => {
    expect(validateTelescope(scope())).toEqual({
      ok: true, value: { maker: 'Acme', model: 'Scope', apertureMm: 80, focalLengthMm: 400, reducers: [] },
    });
  });
  it('aperture and focal length edges', () => {
    expect(validateTelescope(scope({ apertureMm: '20' })).ok).toBe(true);
    expect(validateTelescope(scope({ apertureMm: '19' })).ok).toBe(false);
    expect(validateTelescope(scope({ apertureMm: '1001' })).ok).toBe(false);
    expect(validateTelescope(scope({ focalLengthMm: '50' })).ok).toBe(true);
    expect(validateTelescope(scope({ focalLengthMm: '4001' })).ok).toBe(false);
  });
  it('reads reducer rows, skips blank ones', () => {
    const r = validateTelescope(scope({ reducerName0: '0.8× reducer', reducerFactor0: '0.8', reducerName1: '', reducerFactor1: '' }));
    expect(r).toEqual({ ok: true, value: { maker: 'Acme', model: 'Scope', apertureMm: 80, focalLengthMm: 400, reducers: [{ name: '0.8× reducer', factor: 0.8 }] } });
  });
  it('factor edges: 0.3 and 1.5 pass, 1.6 and 0.2 fail', () => {
    expect(validateTelescope(scope({ reducerName0: 'a', reducerFactor0: '0.3' })).ok).toBe(true);
    expect(validateTelescope(scope({ reducerName0: 'a', reducerFactor0: '1.5' })).ok).toBe(true);
    expect(validateTelescope(scope({ reducerName0: 'a', reducerFactor0: '1.6' })).ok).toBe(false);
    expect(validateTelescope(scope({ reducerName0: 'a', reducerFactor0: '0.2' })).ok).toBe(false);
  });
  it('a reducer row needs both a name and a factor', () => {
    expect(validateTelescope(scope({ reducerName0: '', reducerFactor0: '0.8' })).ok).toBe(false);
    expect(validateTelescope(scope({ reducerName0: 'a', reducerFactor0: '' })).ok).toBe(false);
  });
  it('rejects duplicate reducer names, ignoring case and spaces', () => {
    const r = validateTelescope(scope({ reducerName0: '0.8× reducer', reducerFactor0: '0.8', reducerName1: ' 0.8× REDUCER ', reducerFactor1: '0.7' }));
    expect(r).toEqual({ ok: false, error: 'Reducer names must be different' });
  });
  it('allows at most 4 reducers', () => {
    const four = { reducerName0: 'a', reducerFactor0: '0.8', reducerName1: 'b', reducerFactor1: '0.7', reducerName2: 'c', reducerFactor2: '0.6', reducerName3: 'd', reducerFactor3: '0.5' };
    expect(validateTelescope(scope(four)).ok).toBe(true);
    expect(validateTelescope(scope({ ...four, reducerName4: 'e', reducerFactor4: '0.9' })).ok).toBe(false);
  });
});
