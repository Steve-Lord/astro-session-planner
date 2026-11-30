import type { CameraSpec, Filter, Gear, PartLists, Rig, TelescopeSpec } from '../types';
import { MOUNT_MAX_ALT } from './fit';

export const COLOUR_FILTERS: Filter[] = [
  { id: 'none', name: 'No filter', kind: 'none' },
  { id: 'lp', name: 'Light-pollution', kind: 'broadband-lp' },
  { id: 'dual-band', name: 'Dual-band (Hα/OIII)', kind: 'dual-band' },
];

export const MONO_FILTERS: Filter[] = [
  { id: 'lrgb', name: 'L/RGB', kind: 'none' },
  { id: 'narrowband', name: 'Narrowband (Hα/OIII/SII)', kind: 'narrowband' },
];

export const SEESTAR_RIG: Rig = {
  id: 'seestar-s50-pro',
  name: 'Seestar S50 Pro',
  parts: { kind: 'smart', smartId: 'seestar-s50-pro' },
  mount: 'altaz',
  minAltDeg: 15,
  filterIds: ['none', 'dual-band'],
  builtIn: true,
};

/** The filters a rig can choose from: the smart telescope's own, or the colour/mono menu. */
export function availableFilters(rig: Rig, parts: PartLists): Filter[] {
  if (rig.parts.kind === 'smart') {
    const { smartId } = rig.parts;
    return parts.smartScopes.find((s) => s.id === smartId)?.filters ?? [];
  }
  const { cameraId } = rig.parts;
  const cam = parts.cameras.find((c) => c.id === cameraId);
  if (!cam) return [];
  return cam.colour === 'mono' ? MONO_FILTERS : COLOUR_FILTERS;
}

/** Sensor size in mm: published values win, else pixels x pixel size. Null when neither is complete. */
export function sensorMm(c: CameraSpec): { w: number; h: number } | null {
  if (c.sensorWmm != null && c.sensorHmm != null) return { w: c.sensorWmm, h: c.sensorHmm };
  if (c.pixelsW != null && c.pixelsH != null) {
    return { w: (c.pixelsW * c.pixelUm) / 1000, h: (c.pixelsH * c.pixelUm) / 1000 };
  }
  return null;
}

/** Turns a rig and its parts into the Gear the planner works with; null when a part is missing or the sensor is unknown. */
export function resolveRig(rig: Rig, parts: PartLists): Gear | null {
  let focalLengthMm: number;
  let sensorWmm: number;
  let sensorHmm: number;
  let pixelUm: number;
  if (rig.parts.kind === 'smart') {
    const { smartId } = rig.parts;
    const s = parts.smartScopes.find((x) => x.id === smartId);
    if (!s) return null;
    ({ focalLengthMm, sensorWmm, sensorHmm, pixelUm } = s);
  } else {
    const { cameraId, telescopeId, factor } = rig.parts;
    const cam = parts.cameras.find((x) => x.id === cameraId);
    const tel = parts.telescopes.find((x) => x.id === telescopeId);
    if (!cam || !tel) return null;
    const size = sensorMm(cam);
    if (!size) return null;
    focalLengthMm = tel.focalLengthMm * factor;
    sensorWmm = size.w;
    sensorHmm = size.h;
    pixelUm = cam.pixelUm;
  }
  const chosen = new Set(rig.filterIds);
  return {
    id: rig.id,
    name: rig.name,
    focalLengthMm,
    sensorWmm,
    sensorHmm,
    pixelUm,
    mount: rig.mount,
    minAltDeg: rig.minAltDeg,
    maxAltDeg: MOUNT_MAX_ALT[rig.mount],
    filters: availableFilters(rig, parts).filter((f) => chosen.has(f.id)),
    builtIn: rig.builtIn,
  };
}

export function imageScaleArcsec(g: Gear): number {
  return (206.265 * g.pixelUm) / g.focalLengthMm;
}

export function samplingHint(arcsecPerPx: number): 'oversampled' | 'well sampled' | 'undersampled' {
  if (arcsecPerPx < 0.8) return 'oversampled';
  if (arcsecPerPx <= 2.5) return 'well sampled';
  return 'undersampled';
}

export function factorLabel(factor: number, t: TelescopeSpec): string {
  if (factor === 1) return 'none';
  const match = t.reducers.find((r) => r.factor.toFixed(3) === factor.toFixed(3));
  if (match) return match.name;
  return `custom ${Number(factor.toFixed(2))}×`;
}

export function defaultRigName(c: CameraSpec, t: TelescopeSpec): string {
  return `${c.model} on ${t.model}`;
}

export function partName(p: { maker: string; model: string }): string {
  return `${p.maker} ${p.model}`;
}
