// Validation for the own camera and telescope forms. Ranges are at least as strict as the
// state.ts loader, so a saved part always reloads.
import type { CameraSpec, Reducer, TelescopeSpec } from '../types';

export type OwnCamera = Omit<CameraSpec, 'id' | 'builtIn' | 'source' | 'checked'>;
export type OwnTelescope = Omit<TelescopeSpec, 'id' | 'builtIn' | 'source' | 'checked'>;
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const PIXEL_UM = { min: 1, max: 20 };
export const PIXEL_COUNT = { min: 100, max: 20000 };
export const SENSOR_MM = { min: 1, max: 100 };
export const APERTURE_MM = { min: 20, max: 1000 };
export const FOCAL_MM = { min: 50, max: 4000 };
export const REDUCER_FACTOR = { min: 0.3, max: 1.5 };
export const MAX_REDUCERS = 4;

type Range = { min: number; max: number };
type Parsed = { blank: true } | { blank: false; n: number | null };

function parse(text: string | undefined, r: Range): Parsed {
  const t = (text ?? '').trim();
  if (t === '') return { blank: true };
  const n = Number(t);
  return { blank: false, n: Number.isFinite(n) && n >= r.min && n <= r.max ? n : null };
}

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const rangeText = (label: string, r: Range) => `${label} must be between ${r.min} and ${r.max}`;

/** One number that is required. */
function required(input: Record<string, string>, key: string, label: string, r: Range): number | string {
  const p = parse(input[key], r);
  if (p.blank || p.n === null) return rangeText(label, r);
  return p.n;
}

function names(input: Record<string, string>): { maker: string; model: string } | string {
  const maker = (input.maker ?? '').trim();
  const model = (input.model ?? '').trim();
  if (!maker) return 'Maker is required';
  if (!model) return 'Model is required';
  return { maker, model };
}

/** Both of a pair, or neither; a half pair or an out-of-range value is an error. */
function pair(input: Record<string, string>, a: string, b: string, label: string, r: Range): [number, number] | null | string {
  const pa = parse(input[a], r);
  const pb = parse(input[b], r);
  if (pa.blank && pb.blank) return null;
  if (pa.blank || pb.blank || pa.n === null || pb.n === null) return rangeText(label, r);
  return [pa.n, pb.n];
}

export function validateCamera(input: Record<string, string>): Result<OwnCamera> {
  const nm = names(input);
  if (typeof nm === 'string') return fail(nm);
  const colour = input.colour;
  if (colour !== 'colour' && colour !== 'mono') return fail('Choose colour or mono');
  const pixelUm = required(input, 'pixelUm', 'Pixel size (µm)', PIXEL_UM);
  if (typeof pixelUm === 'string') return fail(pixelUm);
  const px = pair(input, 'pixelsW', 'pixelsH', 'Pixel counts', PIXEL_COUNT);
  if (typeof px === 'string') return fail(px);
  const mm = pair(input, 'sensorWmm', 'sensorHmm', 'Sensor sides (mm)', SENSOR_MM);
  if (typeof mm === 'string') return fail(mm);
  if (!px && !mm) return fail('Give either the resolution or the sensor size');
  const value: OwnCamera = { ...nm, colour, pixelUm };
  if (px) { value.pixelsW = px[0]; value.pixelsH = px[1]; }
  if (mm) { value.sensorWmm = mm[0]; value.sensorHmm = mm[1]; }
  return { ok: true, value };
}

export function validateTelescope(input: Record<string, string>): Result<OwnTelescope> {
  const nm = names(input);
  if (typeof nm === 'string') return fail(nm);
  const apertureMm = required(input, 'apertureMm', 'Aperture (mm)', APERTURE_MM);
  if (typeof apertureMm === 'string') return fail(apertureMm);
  const focalLengthMm = required(input, 'focalLengthMm', 'Focal length (mm)', FOCAL_MM);
  if (typeof focalLengthMm === 'string') return fail(focalLengthMm);
  const reducers: Reducer[] = [];
  const keys = Object.keys(input).map((k) => /^reducer(?:Name|Factor)(\d+)$/.exec(k)?.[1]).filter((x): x is string => x !== undefined);
  const rows = [...new Set(keys.map(Number))].sort((a, b) => a - b);
  for (const i of rows) {
    const name = (input[`reducerName${i}`] ?? '').trim();
    const f = parse(input[`reducerFactor${i}`], REDUCER_FACTOR);
    if (!name && f.blank) continue;
    if (!name) return fail('Each reducer needs a name');
    if (f.blank || f.n === null) return fail(rangeText('Reducer factor', REDUCER_FACTOR));
    if (reducers.some((x) => x.name.toLowerCase() === name.toLowerCase())) return fail('Reducer names must be different');
    reducers.push({ name, factor: f.n });
  }
  if (reducers.length > MAX_REDUCERS) return fail(`At most ${MAX_REDUCERS} reducers`);
  return { ok: true, value: { ...nm, apertureMm, focalLengthMm, reducers } };
}
