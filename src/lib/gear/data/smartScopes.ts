// Built-in smart telescopes (the Seestar S50 Pro lives in fit.ts and is listed first by parts.ts).
// Sensor mm is the long side × short side of the main (telephoto) camera. Filters are only those
// the maker lists for the device. Every figure is from the `source` page unless a note says
// otherwise, checked on the `checked` date.
import type { Filter, SmartScopeSpec } from '../../types';

const CHECKED = '2026-11-29';

const NONE: Filter = { id: 'none', name: 'No filter', kind: 'none' };
const LP: Filter = { id: 'lp', name: 'Light-pollution', kind: 'broadband-lp' };
const DUAL_BAND: Filter = { id: 'dual-band', name: 'Dual-band (Hα/OIII)', kind: 'dual-band' };

function smart(s: Omit<SmartScopeSpec, 'checked' | 'builtIn'>): SmartScopeSpec {
  return { ...s, checked: CHECKED, builtIn: true };
}

export const SMART_SCOPES: SmartScopeSpec[] = [
  // Seestar pages name the sensor and resolution but not the pixel size. The 2.9 µm pixels are
  // from camera makers' pages for the same chips (IMX462: Player One Mars-M II; IMX662: ZWO
  // ASI662; IMX585: ZWO ASI585), and sensor mm is pixels × 2.9 µm, as for the S50 Pro. The
  // resulting fields agree with the fields of view each Seestar page states.
  smart({ id: 'seestar-s50', maker: 'ZWO', model: 'Seestar S50', focalLengthMm: 250,
    sensorWmm: 5.568, sensorHmm: 3.132, pixelUm: 2.9, colour: 'colour', filters: [NONE, DUAL_BAND],
    source: 'https://www.seestar.com/products/seestar-s50' }),
  smart({ id: 'seestar-s30', maker: 'ZWO', model: 'Seestar S30', focalLengthMm: 150,
    sensorWmm: 5.568, sensorHmm: 3.132, pixelUm: 2.9, colour: 'colour', filters: [NONE, DUAL_BAND],
    source: 'https://www.seestar.com/products/seestar-s30-all-in-one-smart-telescope' }),
  smart({ id: 'seestar-s30-pro', maker: 'ZWO', model: 'Seestar S30 Pro', focalLengthMm: 160,
    sensorWmm: 11.136, sensorHmm: 6.264, pixelUm: 2.9, colour: 'colour', filters: [NONE, DUAL_BAND],
    source: 'https://www.seestar.com/products/seestar-s30-pro' }),

  // Vaonis sells its light-pollution and dual-band filters for all Vespera models.
  smart({ id: 'vaonis-vespera-ii', maker: 'Vaonis', model: 'Vespera II', focalLengthMm: 250,
    sensorWmm: 11.2, sensorHmm: 6.3, pixelUm: 2.9, colour: 'colour', filters: [NONE, LP, DUAL_BAND],
    source: 'https://vaonis.com/products/vespera-2' }),
  smart({ id: 'vaonis-vespera-pro-2', maker: 'Vaonis', model: 'Vespera Pro 2', focalLengthMm: 245,
    sensorWmm: 7.0, sensorHmm: 7.0, pixelUm: 2, colour: 'colour', filters: [NONE, LP, DUAL_BAND],
    source: 'https://vaonis.com/products/vespera-pro2' }),

  // Unistellar publishes pixel size, focal length and field of view but not the sensor size, so
  // sensor mm is focal length × field of view (in radians). Neither model carries a filter.
  smart({ id: 'unistellar-evscope-2', maker: 'Unistellar', model: 'eVscope 2', focalLengthMm: 450,
    sensorWmm: 5.97, sensorHmm: 4.48, pixelUm: 2.9, colour: 'colour', filters: [NONE],
    source: 'https://www.unistellar.com/compare/' }),
  smart({ id: 'unistellar-odyssey', maker: 'Unistellar', model: 'Odyssey', focalLengthMm: 320,
    sensorWmm: 4.19, sensorHmm: 3.13, pixelUm: 1.45, colour: 'colour', filters: [NONE],
    source: 'https://www.unistellar.com/odyssey/' }),
];
