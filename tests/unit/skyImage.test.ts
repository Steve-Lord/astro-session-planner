import { describe, expect, it, vi } from 'vitest';
import { SEESTAR_S50_PRO, frameFit } from '../../src/lib/gear/fit';
import { framePreview, previewGeometry } from '../../src/lib/gear/preview';
import { SKY_ENDPOINT, loadSkyImage, releaseSkyImage, skyImageRequest } from '../../src/lib/sky/skyImage';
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

describe('loadSkyImage', () => {
  const jpeg = () => new Response(new Blob(['x'], { type: 'image/jpeg' }), { status: 200 });

  it('returns a blob URL on 200 image/jpeg', async () => {
    const fetch = vi.fn(async () => jpeg());
    const r = await loadSkyImage('https://x/y', { fetch, online: () => true, createObjectURL: () => 'blob:x' });
    expect(r).toEqual({ ok: true, blobUrl: 'blob:x' });
    expect(fetch).toHaveBeenCalledWith('https://x/y', { mode: 'cors', signal: expect.any(AbortSignal) });
  });

  it('reports failed on 500 or a non-image body', async () => {
    const base = { online: () => true, createObjectURL: () => 'blob:x' };
    const r500 = await loadSkyImage('u', { ...base, fetch: async () => new Response('', { status: 500 }) });
    expect(r500).toEqual({ ok: false, reason: 'failed' });
    const html = await loadSkyImage('u', {
      ...base,
      fetch: async () => new Response(new Blob(['<p>'], { type: 'text/html' }), { status: 200 }),
    });
    expect(html).toEqual({ ok: false, reason: 'failed' });
  });

  it('reports offline when fetch throws and offline, failed when online', async () => {
    const fetch = async () => { throw new TypeError('network'); };
    const createObjectURL = () => 'blob:x';
    expect(await loadSkyImage('u', { fetch, online: () => false, createObjectURL })).toEqual({ ok: false, reason: 'offline' });
    expect(await loadSkyImage('u', { fetch, online: () => true, createObjectURL })).toEqual({ ok: false, reason: 'failed' });
  });
});

describe('loadSkyImage timeout', () => {
  it('maps a stalled fetch to failed, even when online or offline-less', async () => {
    const fetch = ((_u: string, init?: RequestInit) =>
      new Promise((_res, rej) => {
        init?.signal?.addEventListener('abort', () => rej(init.signal!.reason));
      })) as unknown as typeof globalThis.fetch;
    const r = await loadSkyImage('u', { fetch, online: () => true, createObjectURL: () => 'b', timeoutMs: 20 });
    expect(r).toEqual({ ok: false, reason: 'failed' });
  });
  it('gives fetch a signal by default', async () => {
    let signal: AbortSignal | null | undefined;
    const fetch = (async (_u: string, init?: RequestInit) => {
      signal = init?.signal;
      return new Response('', { status: 500 });
    }) as unknown as typeof globalThis.fetch;
    await loadSkyImage('u', { fetch });
    expect(signal).toBeInstanceOf(AbortSignal);
  });
});

describe('releaseSkyImage', () => {
  it('revokes the blob URL, and ignores null', () => {
    const revoke = vi.fn();
    releaseSkyImage('blob:x', revoke);
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:x');
    releaseSkyImage(null, revoke);
    expect(revoke).toHaveBeenCalledTimes(1);
  });
});
