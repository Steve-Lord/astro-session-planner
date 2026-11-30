// Built-in part lists, and the full lists (built-in first, then the owner's own parts).
import type { CameraSpec, PartLists, SmartScopeSpec, TelescopeSpec } from '../types';
import type { AppState } from '../store/state';
import { SEESTAR_S50_PRO_SPEC } from './fit';

export const BUILTIN_CAMERAS: CameraSpec[] = [];
export const BUILTIN_TELESCOPES: TelescopeSpec[] = [];
export const BUILTIN_SMART: SmartScopeSpec[] = [SEESTAR_S50_PRO_SPEC];

export function allParts(s: Pick<AppState, 'cameras' | 'telescopes' | 'smartScopes'>): PartLists {
  return {
    cameras: [...BUILTIN_CAMERAS, ...s.cameras],
    telescopes: [...BUILTIN_TELESCOPES, ...s.telescopes],
    smartScopes: [...BUILTIN_SMART, ...s.smartScopes],
  };
}
