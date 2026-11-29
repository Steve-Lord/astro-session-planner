import type { FilterKind, Gear, HiddenCause, HiddenReason, NightPlan, PlanEntry, Settings, Site, Target, TargetVerdict } from '../types'
import { buildContext, neverRises, sepDeg, visibility, type NightContext } from './visibility'
import { moonIllumination, moonRiseSet, precessToDate } from '../astro/positions'
import { nightBounds } from '../astro/time'
import { frameFit } from '../gear/fit'
import { baselineSqm, effectiveSky } from '../sky/brightness'
import { contrastMag, isTooFaint } from './faintness'
import { scoreEntry } from './score'

export interface PlanInput {
  site: Site; gear: Gear; filterId: string; settings: Settings; date: string; catalog: Target[]
}

export { sepDeg }

const hiddenVerdict = (
  reason: HiddenReason, cause: HiddenCause, fill: number | null = null, contrast: number | null = null,
): TargetVerdict => ({ kind: 'hidden', reason, cause, fill, contrastMag: contrast })

/**
 * Evaluate one target against a night: a scored entry, or why it is hidden.
 * Hidden-reason order: never rises; too small; horizon (never clears / short gaps); moonlight or
 * faintness. Moonlight is judged at every step (visibility with `sky`): a step that clears the
 * horizon but is too faint under that step's moonlit sky is not usable.
 */
export function evaluateTarget(
  t: Target, ctx: NightContext, env: { filterKind: FilterKind; baseSqm: number; mid: number },
): TargetVerdict {
  const { site, gear, settings, times, moon } = ctx
  const { filterKind, baseSqm, mid } = env
  if (neverRises(t, site.lat, gear.minAltDeg)) return hiddenVerdict('blocked', 'never-rises')
  const fit = frameFit(t, gear, settings.tooSmallFill)
  if (fit.label === 'too-small') return hiddenVerdict('too-small', 'too-small', fit.fill)
  const v = visibility(t, ctx, { baseSqm, filterKind, settings })
  if (!v.horizonHasWindow) {
    const anyClear = v.usable.some((u) => u === 1) || v.moonlit.some((u) => u === 1)
    return hiddenVerdict('blocked', anyClear ? 'short-gaps' : 'never-clears')
  }
  if (!v.best) {
    // The horizon gives a window but no step run survives the faint limit. Report the best
    // (smallest) per-step contrast; 'moonlit' when the target would pass with the Moon ignored.
    let minC = Infinity
    for (let i = 0; i < v.contrast.length; i++) if (v.contrast[i] < minC) minC = v.contrast[i]
    const moonless = contrastMag(t, effectiveSky(baseSqm, t.emission, filterKind, settings))
    const cause: HiddenCause = moonless !== null && !isTooFaint(moonless, settings) ? 'moonlit' : 'too-faint'
    return hiddenVerdict('too-faint', cause, null, Number.isFinite(minC) ? minC : moonless)
  }

  // Best window: mean per-step contrast over its usable steps, minimum Moon separation while the
  // Moon is up, and the midpoint sample (its illumination drives the unknown-contrast Moon factor).
  const p = precessToDate(t.ra, t.dec, mid)
  const bestMid = (v.best.start + v.best.end) / 2
  let minSep: number | null = null
  let midIdx = -1
  let cSum = 0
  let cN = 0
  for (let i = 0; i < times.length; i++) {
    const ti = times[i]
    if (ti < v.best.start || ti >= v.best.end) continue
    if (midIdx < 0 || Math.abs(ti - bestMid) < Math.abs(times[midIdx] - bestMid)) midIdx = i
    if (v.usable[i] === 1 && !Number.isNaN(v.contrast[i])) { cSum += v.contrast[i]; cN++ }
    if (moon[i].alt > 0) {
      const sep = sepDeg(p.ra, p.dec, moon[i].ra, moon[i].dec)
      if (minSep === null || sep < minSep) minSep = sep
    }
  }
  const contrast = cN > 0 ? cSum / cN : null

  const e = {
    target: t, windows: v.windows, totalHours: v.totalHours, best: v.best, peakAlt: v.peakAlt,
    fit, contrastMag: contrast, minMoonSepDeg: minSep,
  }
  return { kind: 'entry', entry: { ...e, ...scoreEntry(e, settings, moon[midIdx].illum) } }
}

/** Explain one target for a night with exactly the numbers planNight uses. */
export function explainTarget(input: Omit<PlanInput, 'catalog'>, target: Target): TargetVerdict {
  const { site, gear, filterId, settings, date } = input
  const { ctx } = buildContext(site, gear, settings, date)
  if (!ctx) return hiddenVerdict('blocked', 'no-dark')
  const filterKind: FilterKind = gear.filters.find((f) => f.id === filterId)?.kind ?? 'none'
  return evaluateTarget(target, ctx, {
    filterKind, baseSqm: baselineSqm(site.sky), mid: (ctx.dark.start + ctx.dark.end) / 2,
  })
}

export function planNight(input: PlanInput): NightPlan {
  const { site, gear, filterId, settings, date, catalog } = input
  const bounds = nightBounds(date, site.timezone)
  const { ctx, darkSunAltUsed, noAstroDark } = buildContext(site, gear, settings, date)
  const hidden: Record<HiddenReason, Target[]> = { blocked: [], 'too-small': [], 'too-faint': [] }
  const rs = moonRiseSet(site, bounds)

  if (!ctx) {
    hidden.blocked.push(...catalog)
    return {
      siteId: site.id, date, darkWindow: null, darkSunAltUsed, noAstroDark,
      moon: { illumination: moonIllumination((bounds.start + bounds.end) / 2), rise: rs.rise, set: rs.set },
      entries: [], hidden,
    }
  }

  const filterKind: FilterKind = gear.filters.find((f) => f.id === filterId)?.kind ?? 'none'
  const baseSqm = baselineSqm(site.sky)
  const mid = (ctx.dark.start + ctx.dark.end) / 2
  const entries: PlanEntry[] = []

  const env = { filterKind, baseSqm, mid }
  for (const t of catalog) {
    const v = evaluateTarget(t, ctx, env)
    if (v.kind === 'entry') entries.push(v.entry)
    else hidden[v.reason].push(t)
  }
  entries.sort((a, b) => b.score - a.score || a.target.id.localeCompare(b.target.id))

  return {
    siteId: site.id, date, darkWindow: ctx.dark, darkSunAltUsed, noAstroDark,
    moon: { illumination: moonIllumination(mid), rise: rs.rise, set: rs.set },
    entries, hidden,
  }
}
