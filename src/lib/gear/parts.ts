// Built-in part lists, and the full lists (built-in first, then the owner's own parts).
import type { CameraSpec, PartLists, SmartScopeSpec, TelescopeSpec } from '../types';
import type { AppState } from '../store/state';
import { SEESTAR_S50_PRO_SPEC } from './fit';
import { CAMERAS } from './data/cameras';
import { TELESCOPES } from './data/telescopes';
import { SMART_SCOPES } from './data/smartScopes';

export const BUILTIN_CAMERAS: CameraSpec[] = CAMERAS;
export const BUILTIN_TELESCOPES: TelescopeSpec[] = TELESCOPES;
export const BUILTIN_SMART: SmartScopeSpec[] = [SEESTAR_S50_PRO_SPEC, ...SMART_SCOPES];

export function allParts(s: Pick<AppState, 'cameras' | 'telescopes' | 'smartScopes'>): PartLists {
  return {
    cameras: [...BUILTIN_CAMERAS, ...s.cameras],
    telescopes: [...BUILTIN_TELESCOPES, ...s.telescopes],
    smartScopes: [...BUILTIN_SMART, ...s.smartScopes],
  };
}
