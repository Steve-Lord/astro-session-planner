import type { FilterKind, Settings, Target } from '../types'
import { isGalaxyType } from '../catalog/surfaceBrightness'
import { effectiveSky, moonlitSqm } from '../sky/brightness'
import { WEIGHTS } from './score'

/** What the per-step sky depends on besides the Moon: site baseline SQM, selected filter, settings. */
export interface SkyEnv { baseSqm: number; filterKind: FilterKind; settings: Settings }

/**
 * Contrast in magnitudes: target surface brightness minus effective sky (both mag/arcsec²).
 * Larger = target fainter relative to the sky. Null when surface brightness is unknown.
 * Galaxies use surfBr − WEIGHTS.galaxySbOffsetMag (D25 B-band mean → V-band bright body).
 */
export function contrastMag(t: Target, effSky: number): number | null {
  if (t.surfBr === null) return null
  return t.surfBr - (isGalaxyType(t.type) ? WEIGHTS.galaxySbOffsetMag : 0) - effSky
}

/**
 * Too faint when contrast exceeds Settings.faintLimitMag (default 3.9 mag, tuned on the spec §7.10
 * regression set: NGC 7000 dual-band half Moon OK; M101 dual-band half Moon and full Moon too faint;
 * M101 new Moon no filter OK; Iris Nebula unfiltered under a 96% Moon too faint).
 * Unknown contrast is never too faint.
 */
export function isTooFaint(contrast: number | null, s: Settings): boolean {
  return contrast !== null && contrast > s.faintLimitMag
}

/**
 * Contrast at one 5-minute step: moonlit sky (Krisciunas & Schaefer, this step's Moon altitude,
 * illumination and separation, and the target's altitude) through the selected filter.
 * Null when surface brightness is unknown.
 */
export function stepContrast(
  t: Target, targetAlt: number, moon: { alt: number; illum: number; sepDeg: number }, env: SkyEnv,
): number | null {
  if (t.surfBr === null) return null
  const sky = moonlitSqm(env.baseSqm, moon.alt, moon.illum, targetAlt, moon.sepDeg)
  return contrastMag(t, effectiveSky(sky, t.emission, env.filterKind, env.settings))
}
