import type { Gear, Settings, Site, Target, TimeWindow } from '../types'
import { darkWindow } from '../astro/time'
import {
  altAz, lstDeg, moonAltAz, moonIllumination, moonRaDec, precessToDate, sunAltAz,
} from '../astro/positions'
import { frameClears } from '../horizon/profile'
import { fovArcmin } from '../gear/fit'
import { stepContrast, type SkyEnv } from './faintness'

const STEP_MS = 5 * 60000
export const MIN_RUN_MS = 30 * 60000

export interface MoonSample { alt: number; az: number; ra: number; dec: number; illum: number }

export interface NightContext {
  site: Site
  gear: Gear
  settings: Settings
  dark: TimeWindow
  times: number[]
  lst: number[]
  sun: number[]
  moon: MoonSample[]
}

/**
 * The dark window the planner uses: Sun below -18° (or -12° when settings ask for it), falling back
 * to -12° on nights with no astronomical darkness.
 */
export function pickDarkWindow(
  site: Site, date: string, settings: Settings,
): { dark: TimeWindow | null; darkSunAltUsed: -18 | -12; noAstroDark: boolean } {
  const astro = darkWindow(site, date, -18)
  const noAstroDark = astro === null
  let darkSunAltUsed: -18 | -12 = settings.darkSunAlt
  let dark: TimeWindow | null
  if (darkSunAltUsed === -18) {
    dark = astro
    if (!dark) {
      darkSunAltUsed = -12
      dark = darkWindow(site, date, -12)
    }
  } else {
    dark = darkWindow(site, date, -12)
  }
  return { dark, darkSunAltUsed, noAstroDark }
}

export function buildContext(
  site: Site, gear: Gear, settings: Settings, date: string,
): { ctx: NightContext | null; darkSunAltUsed: -18 | -12; noAstroDark: boolean } {
  const { dark, darkSunAltUsed, noAstroDark } = pickDarkWindow(site, date, settings)
  if (!dark) return { ctx: null, darkSunAltUsed, noAstroDark }

  const times: number[] = []
  const lst: number[] = []
  const sun: number[] = []
  const moon: MoonSample[] = []
  for (let t = dark.start; t <= dark.end; t += STEP_MS) {
    times.push(t)
    lst.push(lstDeg(t, site.lon))
    sun.push(sunAltAz(t, site).alt)
    const m = moonAltAz(t, site)
    const eq = moonRaDec(t)
    moon.push({ alt: m.alt, az: m.az, ra: eq.ra, dec: eq.dec, illum: moonIllumination(t) })
  }
  return { ctx: { site, gear, settings, dark, times, lst, sun, moon }, darkSunAltUsed, noAstroDark }
}

const D2R = Math.PI / 180

/** Great-circle separation in degrees between two RA/Dec positions (degrees). */
export function sepDeg(ra1: number, dec1: number, ra2: number, dec2: number): number {
  const c = Math.sin(dec1 * D2R) * Math.sin(dec2 * D2R) +
    Math.cos(dec1 * D2R) * Math.cos(dec2 * D2R) * Math.cos((ra1 - ra2) * D2R)
  return Math.acos(c > 1 ? 1 : c < -1 ? -1 : c) / D2R
}

/**
 * Per-step usability for one target. A step is usable when it is within the altitude limits and
 * the frame clears the horizon, and — when `sky` is given and the surface brightness is known —
 * its moonlit contrast (stepContrast) is within Settings.faintLimitMag. Without `sky` the Moon is
 * ignored (today's behaviour).
 * - `contrast`: per-step contrast, NaN where the step is not horizon-usable or brightness is unknown.
 * - `clear`: 1 where the horizon test alone passes (altitude limits and frame clearance).
 * - `moonlit`: 1 where the horizon is clear, the step fails the faint limit and the Moon is above 0°.
 * - `horizonHasWindow`: whether the horizon test alone gives a run of at least 30 minutes.
 */
export function visibility(t: Target, ctx: NightContext, sky?: SkyEnv): {
  windows: TimeWindow[]; totalHours: number; best: TimeWindow | null; peakAlt: number
  alts: Float32Array; usable: Uint8Array; clear: Uint8Array; contrast: Float32Array; moonlit: Uint8Array
  horizonHasWindow: boolean
} {
  const { site, gear, settings, dark, times, lst, moon } = ctx
  const n = times.length
  const alts = new Float32Array(n)
  const usable = new Uint8Array(n)
  const contrast = new Float32Array(n).fill(NaN)
  const clearAt = new Uint8Array(n)
  const moonlit = new Uint8Array(n)
  const halfDiag = fovArcmin(gear).halfDiagDeg
  const p = precessToDate(t.ra, t.dec, (dark.start + dark.end) / 2)
  const moonTest = sky !== undefined && t.surfBr !== null

  const windows: TimeWindow[] = []
  let peakAlt = 0
  let runStart = -1
  let runPeak = 0
  let horizonRun = -1
  let horizonHasWindow = false
  const runLongEnough = (startIdx: number, lastIdx: number) =>
    Math.min(times[lastIdx] + STEP_MS, dark.end) - times[startIdx] >= MIN_RUN_MS
  const close = (lastIdx: number) => {
    const start = times[runStart]
    const end = Math.min(times[lastIdx] + STEP_MS, dark.end)
    if (end - start >= MIN_RUN_MS) {
      windows.push({ start, end })
      if (runPeak > peakAlt) peakAlt = runPeak
    }
    runStart = -1
  }
  for (let i = 0; i < n; i++) {
    const r = altAz(p.ra, p.dec, site.lat, lst[i])
    alts[i] = r.alt
    const clear = r.alt >= gear.minAltDeg && r.alt <= gear.maxAltDeg &&
      frameClears(site.horizon, site.treesBare, r.alt, r.az, halfDiag, settings.clearanceDeg)
    let ok = clear
    if (clear) {
      clearAt[i] = 1
      if (horizonRun < 0) horizonRun = i
      if (moonTest) {
        const m = moon[i]
        const c = stepContrast(t, r.alt, { alt: m.alt, illum: m.illum, sepDeg: sepDeg(p.ra, p.dec, m.ra, m.dec) }, sky)!
        contrast[i] = c
        if (c > sky.settings.faintLimitMag) {
          ok = false
          if (m.alt > 0) moonlit[i] = 1
        }
      }
    } else if (horizonRun >= 0) {
      if (runLongEnough(horizonRun, i - 1)) horizonHasWindow = true
      horizonRun = -1
    }
    if (ok) {
      usable[i] = 1
      if (runStart < 0) { runStart = i; runPeak = r.alt } else if (r.alt > runPeak) runPeak = r.alt
    } else if (runStart >= 0) {
      close(i - 1)
    }
  }
  if (runStart >= 0) close(n - 1)
  if (horizonRun >= 0 && runLongEnough(horizonRun, n - 1)) horizonHasWindow = true

  let total = 0
  let best: TimeWindow | null = null
  for (const w of windows) {
    total += w.end - w.start
    if (!best || w.end - w.start > best.end - best.start) best = w
  }
  return {
    windows, totalHours: total / 3600000, best, peakAlt, alts, usable, clear: clearAt, contrast, moonlit,
    horizonHasWindow,
  }
}

export function neverRises(t: Target, lat: number, minAlt: number): boolean {
  return 90 - Math.abs(lat - t.dec) < minAlt
}
