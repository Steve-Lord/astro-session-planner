// The resolved Gear every screen reads, derived from the saved rigs and parts in appState.
// appState holds only what is saved; the derived values live here, so an edit to a rig or an
// own part reaches every screen.
import type { Gear } from '../types';
import { appState } from './state.svelte';
import { fallbackFilterId, resolveAll, selectedGear } from './state';
import { SEESTAR_RIG } from '../gear/rig';

class GearStore {
  /** Every rig that resolves, in rig order. */
  readonly list: Gear[] = $derived(resolveAll(appState));
  /** The selected rig's Gear, or else the Seestar. */
  readonly selected: Gear = $derived(selectedGear(appState));
}

export const gearState: { readonly list: Gear[]; readonly selected: Gear } = new GearStore();

export function findGear(id: string): Gear | undefined {
  return gearState.list.find((g) => g.id === id);
}

/**
 * Keeps the selection usable: a selected rig that no longer resolves (or was deleted) falls back
 * to the Seestar, and a filter the selected rig doesn't have falls back to dual-band, else its first filter.
 */
export function ensureFilter(): void {
  if (!findGear(appState.selectedGearId)) appState.selectedGearId = SEESTAR_RIG.id;
  const g = findGear(appState.selectedGearId);
  if (g && !g.filters.some((f) => f.id === appState.selectedFilterId)) appState.selectedFilterId = fallbackFilterId(g.filters.map((f) => f.id));
}
