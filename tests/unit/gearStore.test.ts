import { describe, expect, it } from 'vitest';
import { flushSync } from 'svelte';
import { appState } from '../../src/lib/store/state.svelte';
import { ensureFilter, findGear, gearState } from '../../src/lib/store/gear.svelte';
import type { CameraSpec, TelescopeSpec } from '../../src/lib/types';

const cam: CameraSpec = {
  id: 'cam1', maker: 'ZWO', model: 'ASI2600MC-Air', colour: 'colour', pixelUm: 3.76, pixelsW: 6248, pixelsH: 4176,
  source: '', checked: '', builtIn: false,
};
const tel: TelescopeSpec = {
  id: 'tel1', maker: 'WO', model: 'Ultra-Cat 76', apertureMm: 76, focalLengthMm: 342,
  reducers: [], source: '', checked: '', builtIn: false,
};

describe('gearState', () => {
  it('follows an edit to an own camera used by the selected rig', () => {
    expect(gearState.selected.id).toBe('seestar-s50-pro');
    appState.cameras.push(structuredClone(cam));
    appState.telescopes.push(structuredClone(tel));
    appState.rigs.push({
      id: 'rig1', name: 'Cam on Scope', parts: { kind: 'camera', cameraId: 'cam1', telescopeId: 'tel1', factor: 1 },
      mount: 'eq', minAltDeg: 15, filterIds: ['none'], builtIn: false,
    });
    appState.selectedGearId = 'rig1';
    flushSync();
    expect(gearState.list.map((g) => g.id)).toEqual(['seestar-s50-pro', 'rig1']);
    expect(gearState.selected.pixelUm).toBe(3.76);
    appState.cameras[0].pixelUm = 2.0;
    flushSync();
    expect(gearState.selected.pixelUm).toBe(2.0);
    expect(findGear('rig1')?.pixelUm).toBe(2.0);
  });

  it('falls back to dual-band, as parseState does, when the filter is lost', () => {
    appState.cameras.length = 0; appState.telescopes.length = 0; appState.rigs.length = 1;
    appState.cameras.push(structuredClone(cam));
    appState.telescopes.push(structuredClone(tel));
    appState.rigs.push({
      id: 'mono', name: 'Mono', parts: { kind: 'camera', cameraId: 'cam1', telescopeId: 'tel1', factor: 1 },
      mount: 'eq', minAltDeg: 15, filterIds: ['lrgb', 'none'], builtIn: false,
    });
    appState.selectedGearId = 'mono';
    appState.selectedFilterId = 'lrgb';
    flushSync();
    appState.selectedGearId = 'seestar-s50-pro';
    ensureFilter();
    expect(appState.selectedFilterId).toBe('dual-band');
  });
});
