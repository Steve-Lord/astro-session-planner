import { describe, expect, it } from 'vitest';
import { BUILTIN_CAMERAS, BUILTIN_SMART, BUILTIN_TELESCOPES } from '../../src/lib/gear/parts';
import { sensorMm } from '../../src/lib/gear/rig';
import type { FilterKind } from '../../src/lib/types';

const KINDS: FilterKind[] = ['none', 'broadband-lp', 'dual-band', 'narrowband'];
const ALL = [...BUILTIN_CAMERAS, ...BUILTIN_TELESCOPES, ...BUILTIN_SMART];
const inRange = (v: number | undefined, lo: number, hi: number) => v === undefined || (v >= lo && v <= hi);

describe('built-in part lists', () => {
  it('have enough entries and the named ids', () => {
    expect(BUILTIN_CAMERAS.length).toBeGreaterThanOrEqual(25);
    expect(BUILTIN_TELESCOPES.length).toBeGreaterThanOrEqual(30);
    expect(BUILTIN_SMART.length).toBeGreaterThanOrEqual(6);
    expect(BUILTIN_SMART[0].id).toBe('seestar-s50-pro');
    const ids = ALL.map((p) => p.id);
    expect(ids).toContain('zwo-asi2600mc-air');
    expect(ids).toContain('william-optics-ultracat-76');
  });

  it('every entry is built in, sourced and dated', () => {
    for (const p of ALL) {
      expect(p.builtIn, p.id).toBe(true);
      expect(p.source, p.id).toMatch(/^https:\/\//);
      expect(p.checked, p.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('ids are unique and kebab-case', () => {
    const ids = ALL.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('cameras are within the form ranges and have a sensor size that agrees with the pixels', () => {
    for (const c of BUILTIN_CAMERAS) {
      expect(inRange(c.pixelUm, 1, 20), c.id).toBe(true);
      expect(inRange(c.pixelsW, 100, 20000) && inRange(c.pixelsH, 100, 20000), c.id).toBe(true);
      expect(inRange(c.sensorWmm, 1, 100) && inRange(c.sensorHmm, 1, 100), c.id).toBe(true);
      expect(sensorMm(c), c.id).not.toBeNull();
      if (c.pixelsW != null && c.pixelsH != null && c.sensorWmm != null && c.sensorHmm != null) {
        const w = (c.pixelsW * c.pixelUm) / 1000;
        const h = (c.pixelsH * c.pixelUm) / 1000;
        expect(Math.abs(w - c.sensorWmm) / c.sensorWmm, `${c.id} width`).toBeLessThanOrEqual(0.03);
        expect(Math.abs(h - c.sensorHmm) / c.sensorHmm, `${c.id} height`).toBeLessThanOrEqual(0.03);
      }
    }
  });

  it('has both colour and mono cameras', () => {
    expect(BUILTIN_CAMERAS.some((c) => c.colour === 'colour')).toBe(true);
    expect(BUILTIN_CAMERAS.some((c) => c.colour === 'mono')).toBe(true);
  });

  it('telescopes are within the form ranges, with reducer factors 0.3–1.5', () => {
    for (const t of BUILTIN_TELESCOPES) {
      expect(inRange(t.apertureMm, 20, 1000), t.id).toBe(true);
      expect(inRange(t.focalLengthMm, 50, 4000), t.id).toBe(true);
      for (const r of t.reducers) {
        expect(r.name.length, t.id).toBeGreaterThan(0);
        expect(inRange(r.factor, 0.3, 1.5), `${t.id} ${r.name}`).toBe(true);
      }
    }
  });

  it('smart telescopes are within the form ranges and carry valid filters', () => {
    for (const s of BUILTIN_SMART) {
      expect(inRange(s.focalLengthMm, 50, 4000), s.id).toBe(true);
      expect(inRange(s.pixelUm, 1, 20), s.id).toBe(true);
      expect(inRange(s.sensorWmm, 1, 100) && inRange(s.sensorHmm, 1, 100), s.id).toBe(true);
      expect(s.filters.length, s.id).toBeGreaterThan(0);
      const fids = s.filters.map((f) => f.id);
      expect(new Set(fids).size, s.id).toBe(fids.length);
      for (const f of s.filters) expect(KINDS, `${s.id} ${f.id}`).toContain(f.kind);
    }
  });
});
