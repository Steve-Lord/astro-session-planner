import type {
  CameraSpec, EmissionClass, FilterKind, Gear, Rig, Settings, Site, SmartScopeSpec, Target, TelescopeSpec,
} from '../types';
import { SEESTAR_S50_PRO, SEESTAR_S50_PRO_SPEC } from '../gear/fit';
import { SEESTAR_RIG, resolveRig, sensorMm } from '../gear/rig';
import { BUILTIN_CAMERAS, BUILTIN_SMART, BUILTIN_TELESCOPES, allParts } from '../gear/parts';
import { DEFAULT_SETTINGS } from '../sky/brightness';

export interface AppState {
  version: 1;
  sites: Site[];
  /** Every rig, built-in and own; each resolves to the Gear the planner uses. */
  rigs: Rig[];
  /** The owner's own parts only (builtIn false); built-in parts live in gear/parts.ts. */
  cameras: CameraSpec[];
  telescopes: TelescopeSpec[];
  smartScopes: SmartScopeSpec[];
  settings: Settings;
  selectedSiteId: string | null;
  selectedGearId: string;
  selectedFilterId: string;
  customTargets: Target[];
  /** Ids of one-time hints the user has dismissed (e.g. 'ios-install', 'backup-after-horizon'). */
  dismissed: string[];
  /** The Settings switch: fetch and show an Open-Meteo cloud forecast. */
  cloudForecast: boolean;
  /** Tonight list order: best score first, or by when each target's best window starts. */
  tonightSort: 'score' | 'time';
}

export const STORAGE_KEY = 'asp:v1';
export const CORRUPT_KEY = 'asp:v1:corrupt';
const DEFAULT_FILTER_ID = 'dual-band';

/** The filter to fall back to when the selected one isn't offered: dual-band if offered, else the first. */
export function fallbackFilterId(filterIds: string[]): string {
  return filterIds.includes(DEFAULT_FILTER_ID) ? DEFAULT_FILTER_ID : (filterIds[0] ?? DEFAULT_FILTER_ID);
}

export function defaultState(): AppState {
  return {
    version: 1,
    sites: [],
    rigs: [structuredClone(SEESTAR_RIG)],
    cameras: [],
    telescopes: [],
    smartScopes: [],
    settings: { ...DEFAULT_SETTINGS },
    selectedSiteId: null,
    selectedGearId: SEESTAR_S50_PRO.id,
    selectedFilterId: DEFAULT_FILTER_ID,
    customTargets: [],
    dismissed: [],
    cloudForecast: true,
    tonightSort: 'score',
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function mergeSettings(raw: Record<string, unknown>): Settings {
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const v = raw[key];
    if (key === 'darkSunAlt') {
      if (v === -18 || v === -12) out[key] = v;
    } else if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
  }
  return out as unknown as Settings;
}

function checkHorizon(h: unknown, path: string): void {
  if (!isObj(h)) throw new Error(`${path} must be null or an object`);
  const arrays: [string, (v: unknown) => boolean][] = [
    ['altitudes', (v) => typeof v === 'number' && Number.isFinite(v)],
    ['seasonal', (v) => typeof v === 'boolean'],
    ['leafOffAltitudes', (v) => typeof v === 'number' && Number.isFinite(v)],
  ];
  for (const [k, ok] of arrays) {
    const a = h[k];
    if (!Array.isArray(a) || a.length !== 360) throw new Error(`${path}.${k} must have 360 entries`);
    if (!a.every(ok)) throw new Error(`${path}.${k} has invalid entries`);
  }
  if (h.calibration === undefined) h.calibration = null;
  else if (h.calibration !== null) {
    const c = h.calibration;
    if (!isObj(c) || typeof c.target !== 'string' || typeof c.at !== 'string' || typeof c.residualAltDeg !== 'number' || !Number.isFinite(c.residualAltDeg)) {
      throw new Error(`${path}.calibration must be null or { target, at, residualAltDeg }`);
    }
  }
  if (h.unswept !== undefined) {
    if (!Array.isArray(h.unswept) || h.unswept.length !== 360) throw new Error(`${path}.unswept must have 360 entries`);
    if (!h.unswept.every((v) => typeof v === 'boolean')) throw new Error(`${path}.unswept has invalid entries`);
  }
  if (h.sweptHere !== undefined && h.sweptHere !== true) throw new Error(`${path}.sweptHere must be true when present`);
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const EMISSIONS: EmissionClass[] = ['emission', 'broadband', 'mixed'];
const FILTER_KINDS: FilterKind[] = ['none', 'broadband-lp', 'dual-band', 'narrowband'];

function validTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function checkTarget(t: Record<string, unknown>, path: string): void {
  if (typeof t.id !== 'string') throw new Error(`${path}.id must be a string`);
  if (!Array.isArray(t.names) || t.names.length === 0 || !t.names.every((n) => typeof n === 'string')) {
    throw new Error(`${path}.names must be a non-empty list of strings`);
  }
  if (!finite(t.ra)) throw new Error(`${path}.ra must be a finite number`);
  if (!finite(t.dec)) throw new Error(`${path}.dec must be a finite number`);
  if (typeof t.type !== 'string') throw new Error(`${path}.type must be a string`);
  for (const k of ['majArcmin', 'minArcmin', 'posAngle', 'mag', 'surfBr']) {
    if (t[k] === undefined) t[k] = null;
    else if (t[k] !== null && !finite(t[k])) throw new Error(`${path}.${k} must be null or a finite number`);
  }
  if (!EMISSIONS.includes(t.emission as EmissionClass)) throw new Error(`${path}.emission must be one of ${EMISSIONS.join(', ')}`);
}

function checkPositive(o: Record<string, unknown>, keys: string[], path: string): void {
  for (const k of keys) {
    if (!finite(o[k]) || (o[k] as number) <= 0) throw new Error(`${path}.${k} must be a positive number`);
  }
}

function checkStrings(o: Record<string, unknown>, keys: string[], path: string): void {
  for (const k of keys) {
    if (typeof o[k] !== 'string') throw new Error(`${path}.${k} must be a string`);
  }
}

function checkFilters(o: Record<string, unknown>, path: string): void {
  if (!Array.isArray(o.filters)) throw new Error(`${path}.filters must be an array`);
  o.filters.forEach((f: unknown, j: number) => {
    const fp = `${path}.filters[${j}]`;
    if (!isObj(f)) throw new Error(`${fp} must be an object`);
    if (typeof f.id !== 'string') throw new Error(`${fp}.id must be a string`);
    if (typeof f.name !== 'string') throw new Error(`${fp}.name must be a string`);
    if (!FILTER_KINDS.includes(f.kind as FilterKind)) throw new Error(`${fp}.kind must be one of ${FILTER_KINDS.join(', ')}`);
  });
}

/** An entry of the old saved `gear` list. */
function checkGear(g: Record<string, unknown>, path: string): void {
  checkStrings(g, ['id', 'name'], path);
  checkPositive(g, ['focalLengthMm', 'sensorWmm', 'sensorHmm', 'pixelUm', 'minAltDeg', 'maxAltDeg'], path);
  checkFilters(g, path);
}

const MIN_FACTOR = 0.3;
const MAX_FACTOR = 1.5;
const COLOURS = ['colour', 'mono'];
const MIN_RIG_ALT = 0;
const MAX_RIG_ALT = 60;

function checkFactor(v: unknown, path: string): void {
  if (!finite(v) || v < MIN_FACTOR || v > MAX_FACTOR) throw new Error(`${path} must be between ${MIN_FACTOR} and ${MAX_FACTOR}`);
}

/** Fields every own part shares. Own parts may have an empty source; they are always saved as builtIn false. */
function checkOwnPart(p: Record<string, unknown>, path: string): void {
  checkStrings(p, ['id', 'maker', 'model', 'source', 'checked'], path);
  p.builtIn = false;
}

function checkColour(p: Record<string, unknown>, path: string): void {
  if (!COLOURS.includes(p.colour as string)) throw new Error(`${path}.colour must be one of ${COLOURS.join(', ')}`);
}

function checkCamera(c: Record<string, unknown>, path: string): void {
  checkOwnPart(c, path);
  checkColour(c, path);
  checkPositive(c, ['pixelUm'], path);
  checkPositive(c, ['pixelsW', 'pixelsH', 'sensorWmm', 'sensorHmm'].filter((k) => c[k] !== undefined), path);
  if (!sensorMm(c as unknown as CameraSpec)) throw new Error(`${path} needs a sensor size or a resolution`);
}

function checkTelescope(t: Record<string, unknown>, path: string): void {
  checkOwnPart(t, path);
  checkPositive(t, ['apertureMm', 'focalLengthMm'], path);
  if (!Array.isArray(t.reducers)) throw new Error(`${path}.reducers must be an array`);
  t.reducers.forEach((r: unknown, j: number) => {
    const rp = `${path}.reducers[${j}]`;
    if (!isObj(r)) throw new Error(`${rp} must be an object`);
    if (typeof r.name !== 'string') throw new Error(`${rp}.name must be a string`);
    checkFactor(r.factor, `${rp}.factor`);
  });
}

function checkSmartScope(s: Record<string, unknown>, path: string): void {
  checkOwnPart(s, path);
  checkPositive(s, ['focalLengthMm', 'sensorWmm', 'sensorHmm', 'pixelUm'], path);
  checkColour(s, path);
  checkFilters(s, path);
}

function checkRig(r: Record<string, unknown>, path: string): void {
  checkStrings(r, ['id', 'name'], path);
  const parts = r.parts;
  const pp = `${path}.parts`;
  if (!isObj(parts)) throw new Error(`${pp} must be an object`);
  if (parts.kind === 'smart') {
    checkStrings(parts, ['smartId'], pp);
  } else if (parts.kind === 'camera') {
    checkStrings(parts, ['cameraId', 'telescopeId'], pp);
    checkFactor(parts.factor, `${pp}.factor`);
  } else {
    throw new Error(`${pp}.kind must be one of smart, camera`);
  }
  if (r.mount !== 'altaz' && r.mount !== 'eq') throw new Error(`${path}.mount must be one of altaz, eq`);
  if (!finite(r.minAltDeg) || r.minAltDeg < MIN_RIG_ALT || r.minAltDeg > MAX_RIG_ALT) {
    throw new Error(`${path}.minAltDeg must be between ${MIN_RIG_ALT} and ${MAX_RIG_ALT}`);
  }
  if (!Array.isArray(r.filterIds) || !r.filterIds.every((f) => typeof f === 'string')) {
    throw new Error(`${path}.filterIds must be a list of strings`);
  }
  if (typeof r.builtIn !== 'boolean') throw new Error(`${path}.builtIn must be true or false`);
}

/** Validates a list that may be missing (new fields default to empty); throws naming the first problem. */
function checkList(raw: Record<string, unknown>, key: string, check: (o: Record<string, unknown>, path: string) => void): unknown[] {
  const list = raw[key] ?? [];
  if (!Array.isArray(list)) throw new Error(`${key} must be an array`);
  list.forEach((o, i) => {
    if (!isObj(o)) throw new Error(`${key}[${i}] must be an object`);
    check(o, `${key}[${i}]`);
  });
  return list;
}

function clampAlt(v: number): number {
  return Math.min(MAX_RIG_ALT, Math.max(MIN_RIG_ALT, v));
}

/** Throws `duplicate <what> id: <id>` for the first repeated id. */
function checkUniqueIds(ids: string[], what: string): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`duplicate ${what} id: ${id}`);
    seen.add(id);
  }
}

/** Converts a validated old `gear` list into rigs, plus own smart parts for any entry other than the Seestar. */
function migrateGear(gear: Gear[]): { rigs: Rig[]; smartScopes: SmartScopeSpec[] } {
  const rigs: Rig[] = [];
  const smartScopes: SmartScopeSpec[] = [];
  const seestarMenu = SEESTAR_S50_PRO_SPEC.filters.map((f) => f.id);
  for (const g of gear) {
    const mount: Rig['mount'] = g.mount === 'eq' ? 'eq' : 'altaz';
    const ids = g.filters.map((f) => f.id);
    if (g.id === SEESTAR_RIG.id) {
      const kept = ids.filter((id) => seestarMenu.includes(id));
      rigs.push({ ...structuredClone(SEESTAR_RIG), mount, minAltDeg: clampAlt(g.minAltDeg), filterIds: kept.length ? kept : ['none', 'dual-band'] });
      continue;
    }
    const smartId = `${g.id}-part`;
    smartScopes.push({
      id: smartId, maker: '', model: g.name, focalLengthMm: g.focalLengthMm, sensorWmm: g.sensorWmm, sensorHmm: g.sensorHmm,
      pixelUm: g.pixelUm, colour: 'colour', filters: g.filters, source: '', checked: '', builtIn: false,
    });
    rigs.push({ id: g.id, name: g.name, parts: { kind: 'smart', smartId }, mount, minAltDeg: clampAlt(g.minAltDeg), filterIds: ids, builtIn: false });
  }
  return { rigs, smartScopes };
}

/** The rigs that resolve to Gear, in rig order. A rig with a missing part is left out. */
export function resolveAll(s: Pick<AppState, 'rigs' | 'cameras' | 'telescopes' | 'smartScopes'>): Gear[] {
  const parts = allParts(s);
  return s.rigs.map((r) => resolveRig(r, parts)).filter((g): g is Gear => g !== null);
}

/** The selected rig's Gear, or else the Seestar. */
export function selectedGear(s: Pick<AppState, 'rigs' | 'cameras' | 'telescopes' | 'smartScopes' | 'selectedGearId'>): Gear {
  const list = resolveAll(s);
  return list.find((g) => g.id === s.selectedGearId) ?? list.find((g) => g.id === SEESTAR_RIG.id) ?? structuredClone(SEESTAR_S50_PRO);
}

/** Validate untrusted data and normalise it into an AppState; throws Error naming the first problem. */
function parseState(raw: unknown): AppState {
  if (!isObj(raw)) throw new Error('Backup data must be an object');
  if (raw.version !== 1) throw new Error(`Unsupported backup version: ${String(raw.version)} (expected 1)`);
  const hasRigs = Array.isArray(raw.rigs);
  for (const k of ['sites', ...(hasRigs ? [] : ['gear']), 'customTargets']) {
    if (!Array.isArray(raw[k])) throw new Error(`${k} must be an array`);
  }
  if (!isObj(raw.settings)) throw new Error('settings must be an object');

  const sites = raw.sites as unknown[];
  sites.forEach((s, i) => {
    if (!isObj(s)) throw new Error(`sites[${i}] must be an object`);
    if (typeof s.id !== 'string') throw new Error(`sites[${i}].id must be a string`);
    if (typeof s.name !== 'string') throw new Error(`sites[${i}].name must be a string`);
    if (typeof s.lat !== 'number' || !Number.isFinite(s.lat)) throw new Error(`sites[${i}].lat must be a number`);
    if (typeof s.lon !== 'number' || !Number.isFinite(s.lon)) throw new Error(`sites[${i}].lon must be a number`);
    if (typeof s.timezone !== 'string' || !validTimeZone(s.timezone)) {
      throw new Error(`sites[${i}].timezone must be a valid IANA time zone`);
    }
    if (s.sky === undefined) s.sky = {};
    else if (!isObj(s.sky)) throw new Error(`sites[${i}].sky must be an object`);
    if (typeof s.elevation !== 'number' || !Number.isFinite(s.elevation)) s.elevation = 0;
    if (typeof s.treesBare !== 'boolean') s.treesBare = false;
    if (typeof s.isDefault !== 'boolean') s.isDefault = false;
    if (s.horizon === undefined) s.horizon = null;
    else if (s.horizon !== null) checkHorizon(s.horizon, `sites[${i}].horizon`);
  });
  const cameras = checkList(raw, 'cameras', checkCamera) as CameraSpec[];
  const telescopes = checkList(raw, 'telescopes', checkTelescope) as TelescopeSpec[];
  const smartScopes = checkList(raw, 'smartScopes', checkSmartScope) as SmartScopeSpec[];
  let rigs: Rig[];
  if (hasRigs) {
    rigs = checkList(raw, 'rigs', checkRig) as Rig[];
  } else {
    const gear = checkList(raw, 'gear', checkGear) as Gear[];
    checkUniqueIds(gear.map((g) => g.id), 'gear');
    const migrated = migrateGear(gear);
    rigs = migrated.rigs;
    smartScopes.push(...migrated.smartScopes);
  }
  checkUniqueIds(rigs.map((r) => r.id), 'rig');
  const builtInIds = [...BUILTIN_CAMERAS, ...BUILTIN_TELESCOPES, ...BUILTIN_SMART].map((p) => p.id);
  const ownIds = [...cameras, ...telescopes, ...smartScopes].map((p) => p.id);
  checkUniqueIds([...ownIds, ...builtInIds.filter((id) => ownIds.includes(id))], 'part');
  (raw.customTargets as unknown[]).forEach((t, i) => {
    if (!isObj(t)) throw new Error(`customTargets[${i}] must be an object`);
    checkTarget(t, `customTargets[${i}]`);
  });

  if (!rigs.some((r) => r.id === SEESTAR_RIG.id)) rigs.unshift(structuredClone(SEESTAR_RIG));

  const selGear = selectedGear({
    rigs, cameras, telescopes, smartScopes,
    selectedGearId: typeof raw.selectedGearId === 'string' ? raw.selectedGearId : '',
  });
  const filterIds = selGear.filters.map((f) => f.id);
  const selFilter =
    typeof raw.selectedFilterId === 'string' && filterIds.includes(raw.selectedFilterId)
      ? raw.selectedFilterId
      : fallbackFilterId(filterIds);
  // M4: an unresolved selection falls back to the default site, else the first.
  const typedSites = sites as Site[];
  const selectedSiteId =
    typeof raw.selectedSiteId === 'string' && typedSites.some((s) => s.id === raw.selectedSiteId)
      ? raw.selectedSiteId
      : ((typedSites.find((s) => s.isDefault) ?? typedSites[0])?.id ?? null);
  const dismissed = Array.isArray(raw.dismissed) ? raw.dismissed.filter((d): d is string => typeof d === 'string') : [];

  return {
    version: 1,
    sites: sites as Site[],
    rigs,
    cameras,
    telescopes,
    smartScopes,
    settings: mergeSettings(raw.settings),
    selectedSiteId,
    selectedGearId: selGear.id,
    selectedFilterId: selFilter,
    customTargets: raw.customTargets as Target[],
    dismissed,
    cloudForecast: raw.cloudForecast !== false,
    tonightSort: raw.tonightSort === 'time' ? 'time' : 'score',
  };
}

export function importState(json: string): AppState {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('Backup file is not valid JSON');
  }
  return parseState(raw);
}

export function exportState(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

/** Never throws: any failure yields defaults plus a message. Bad raw data is preserved under CORRUPT_KEY. */
export function loadState(storage: Storage): { state: AppState; error: string | null } {
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch (e) {
    return { state: defaultState(), error: `Could not read saved data: ${(e as Error).message}` };
  }
  if (raw === null) return { state: defaultState(), error: null };
  try {
    return { state: importState(raw), error: null };
  } catch (e) {
    try {
      storage.setItem(CORRUPT_KEY, raw);
    } catch {
      /* best effort */
    }
    return { state: defaultState(), error: `Saved data was invalid and has been reset: ${(e as Error).message}` };
  }
}

/** Never throws (quota / private mode); persistence is best effort. */
export function saveState(storage: Storage, state: AppState): void {
  try {
    storage.setItem(STORAGE_KEY, exportState(state));
  } catch {
    /* best effort */
  }
}
