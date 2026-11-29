import type { FilterKind, Gear, Settings, Site, Target, TimeWindow } from '../types'
import { darkWindow, nightBounds } from '../astro/time'
import {
  altAz, lstDeg, moonAltAz, moonIllumination, moonRaDec, moonRiseSet, precessToDate,
} from '../astro/positions'
import { frameClears, heightAt, neededHeight } from '../horizon/profile'
import { fovArcmin } from '../gear/fit'
import { pickDarkWindow, sepDeg } from './visibility'
import { stepContrast, type SkyEnv } from './faintness'

const STEP_MS = 5 * 60000

export interface NightSeries {
  span: TimeWindow
  /** The dark window the planner used (pickDarkWindow); null when there is none. */
  dark: TimeWindow | null
  twilight: { civil: TimeWindow | null; nautical: TimeWindow | null; astro: TimeWindow | null }
  times: number[]
  alt: Float32Array
  az: Float32Array
  horizon: Float32Array
  needed: Float32Array
  moonAlt: Float32Array
  /** NaN while the Moon is below 0 degrees. */
  moonSep: Float32Array
  /** Moon illuminated fraction at each step. */
  moonIllumAt: Float32Array
  /**
   * 1 where the horizon test passes, the step fails the faint limit, the Moon is above 0° and the
   * step lies inside `dark` (all 0 without `sky`); matches visibility()'s `moonlit` on shared steps.
   */
  moonlit: Uint8Array
  moonIllum: number
  moonRise: number | null
  moonSet: number | null
}

/** Precession epoch the planner uses: the dark midpoint, else the span midpoint. */
export function nightEpoch(span: TimeWindow, dark: TimeWindow | null): number {
  return dark ? (dark.start + dark.end) / 2 : (span.start + span.end) / 2
}

/** Per-target altitude series from sunset to sunrise, on the same 5-min grid as buildContext. */
export function nightSeries(
  site: Site, gear: Gear, settings: Settings, date: string, target: Target,
  sky?: { baseSqm: number; filterKind: FilterKind },
): NightSeries {
  const bounds = nightBounds(date, site.timezone)
  const span = darkWindow(site, date, -0.833) ?? bounds
  const { dark } = pickDarkWindow(site, date, settings)

  // Align to the buildContext grid (dark.start + k*STEP) when there is a dark window.
  const origin = dark ? dark.start : span.start
  const k0 = Math.ceil((span.start - origin) / STEP_MS)
  const times: number[] = []
  for (let t = origin + k0 * STEP_MS; t <= span.end; t += STEP_MS) times.push(t)

  const mid = nightEpoch(span, dark)
  const p = precessToDate(target.ra, target.dec, mid)
  const halfDiag = fovArcmin(gear).halfDiagDeg
  const n = times.length
  const alt = new Float32Array(n)
  const az = new Float32Array(n)
  const horizon = new Float32Array(n)
  const needed = new Float32Array(n)
  const moonAlt = new Float32Array(n)
  const moonSep = new Float32Array(n)
  const moonIllumAt = new Float32Array(n)
  const moonlit = new Uint8Array(n)
  const env: SkyEnv | null = sky && target.surfBr !== null ? { ...sky, settings } : null
  for (let i = 0; i < n; i++) {
    const t = times[i]
    const r = altAz(p.ra, p.dec, site.lat, lstDeg(t, site.lon))
    alt[i] = r.alt
    az[i] = r.az
    horizon[i] = heightAt(site.horizon, r.az, site.treesBare)
    needed[i] = neededHeight(site.horizon, site.treesBare, r.alt, r.az, halfDiag, settings.clearanceDeg)
    const m = moonAltAz(t, site)
    moonAlt[i] = m.alt
    const illum = moonIllumination(t)
    moonIllumAt[i] = illum
    let sep = 0
    if (m.alt > 0) {
      const eq = moonRaDec(t)
      sep = sepDeg(p.ra, p.dec, eq.ra, eq.dec)
      moonSep[i] = sep
    } else {
      moonSep[i] = NaN
    }
    // Same test as visibility(): inside the dark window with the Moon up, altitude limits plus
    // frame clearance, then the faint limit.
    if (env && dark && t >= dark.start && t <= dark.end && m.alt > 0 &&
        r.alt >= gear.minAltDeg && r.alt <= gear.maxAltDeg &&
        frameClears(site.horizon, site.treesBare, r.alt, r.az, halfDiag, settings.clearanceDeg)) {
      const c = stepContrast(target, r.alt, { alt: m.alt, illum, sepDeg: sep }, env)!
      if (c > settings.faintLimitMag) moonlit[i] = 1
    }
  }

  const { rise, set } = moonRiseSet(site, bounds)
  return {
    span,
    dark,
    twilight: {
      civil: darkWindow(site, date, -6),
      nautical: darkWindow(site, date, -12),
      astro: darkWindow(site, date, -18),
    },
    times, alt, az, horizon, needed, moonAlt, moonSep, moonIllumAt, moonlit,
    moonIllum: moonIllumination((span.start + span.end) / 2),
    moonRise: rise,
    moonSet: set,
  }
}
