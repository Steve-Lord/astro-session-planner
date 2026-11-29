import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { explainTarget, sepDeg } from '../../src/lib/plan/night'
import { buildContext, visibility, type NightContext } from '../../src/lib/plan/visibility'
import { contrastMag, stepContrast, type SkyEnv } from '../../src/lib/plan/faintness'
import { precessToDate } from '../../src/lib/astro/positions'
import { flatProfile } from '../../src/lib/horizon/profile'
import { SEESTAR_S50_PRO } from '../../src/lib/gear/fit'
import { baselineSqm, DEFAULT_SETTINGS, effectiveSky, moonlitSqm } from '../../src/lib/sky/brightness'
import type { FilterKind, Site, Target } from '../../src/lib/types'

const raw = JSON.parse(readFileSync('public/catalog.json', 'utf8')) as Partial<Target>[]
const catalog = raw.map((t) => ({
  majArcmin: null, minArcmin: null, posAngle: null, mag: null, surfBr: null, ...t,
})) as Target[]
const byId = (id: string) => catalog.find((t) => t.id === id)!

const london: Site = {
  id: 'london', name: 'London', lat: 51.5, lon: -0.13, elevation: 0,
  timezone: 'Europe/London', sky: { bortle: 6 }, horizon: flatProfile(), treesBare: false, isDefault: true,
}
const gear = SEESTAR_S50_PRO
const settings = DEFAULT_SETTINGS
const baseSqm = baselineSqm(london.sky)
const skyFor = (filterKind: FilterKind): SkyEnv => ({ baseSqm, filterKind, settings })
const ctxFor = (date: string): NightContext => buildContext(london, gear, settings, date).ctx!
const explain = (t: Target, date: string, filterId: string) =>
  explainTarget({ site: london, gear, filterId, settings, date }, t)

// Moon facts (London, astronomical dark, from the project's moonAltAz / moonIllumination):
// - 2026-12-09: new Moon (~1% lit); the Moon is below the horizon for the whole dark window.
// - 2026-11-28: Moon 75% lit, below the horizon at dark start (17:57 UTC), rises ~20:22 UTC.
//   M101 (no filter) keeps 17:57–21:42 and loses ~46 steps to moonlight. M33 was the brief's
//   candidate, but no >60% mid-night moonrise in Nov–Dec 2026 cuts it (it is low by then).
// - 2026-11-24: full Moon (~100% lit), above the horizon for the whole dark window.
const MOON_DOWN = '2026-12-09'
const MOONRISE = '2026-11-28'
const FULL = '2026-11-24'

describe('stepContrast', () => {
  it('matches the old midpoint formula', () => {
    const t = byId('NGC5457')
    const moon = { alt: 30, illum: 0.8, sepDeg: 45 }
    for (const fk of ['none', 'dual-band', 'narrowband'] as const) {
      const want = contrastMag(t, effectiveSky(moonlitSqm(baseSqm, 30, 0.8, 50, 45), t.emission, fk, settings))
      expect(stepContrast(t, 50, moon, skyFor(fk))).toBe(want)
    }
    // Moon down: the baseline sky.
    expect(stepContrast(t, 50, { alt: -5, illum: 0.8, sepDeg: 45 }, skyFor('none')))
      .toBe(contrastMag(t, effectiveSky(baseSqm, t.emission, 'none', settings)))
  })
  it('is null for unknown surface brightness', () => {
    expect(stepContrast({ ...byId('NGC5457'), surfBr: null }, 50, { alt: 30, illum: 1, sepDeg: 20 }, skyFor('none')))
      .toBeNull()
  })
})

describe('moonlight in visibility', () => {
  it('no Moon means no change', () => {
    const ctx = ctxFor(MOON_DOWN)
    expect(ctx.moon.every((m) => m.alt <= 0)).toBe(true)
    for (const id of ['NGC0598', 'NGC1976', 'NGC7000']) {
      const t = byId(id)
      const a = visibility(t, ctx, skyFor('none'))
      const b = visibility(t, ctx)
      expect(a.windows, id).toEqual(b.windows)
      expect(a.totalHours, id).toBe(b.totalHours)
      expect(a.best, id).toEqual(b.best)
    }
  })

  it('dark hours before moonrise are kept', () => {
    const ctx = ctxFor(MOONRISE)
    expect(ctx.moon[0].alt).toBeLessThan(0)
    expect(ctx.moon.some((m) => m.alt > 0)).toBe(true)
    expect(ctx.moon[Math.floor(ctx.moon.length / 2)].illum).toBeGreaterThan(0.6)
    const t = byId('NGC5457')
    const lit = visibility(t, ctx, skyFor('none'))
    const plain = visibility(t, ctx)
    expect(lit.windows.length).toBeGreaterThan(0)
    expect(lit.windows[0].start).toBe(plain.windows[0].start)
    let moonlitSteps = 0
    for (let i = 0; i < ctx.times.length; i++) {
      if (lit.moonlit[i] === 1) {
        moonlitSteps++
        expect(ctx.moon[i].alt).toBeGreaterThan(0)
        expect(lit.usable[i]).toBe(0)
      }
    }
    expect(moonlitSteps).toBeGreaterThan(0)
    expect(lit.totalHours).toBeLessThan(plain.totalHours)
    expect(lit.horizonHasWindow).toBe(true)
  })

  it('contrast is NaN where a step is not horizon-usable, and set where it is', () => {
    const ctx = ctxFor(MOONRISE)
    const v = visibility(byId('NGC5457'), ctx, skyFor('none'))
    for (let i = 0; i < ctx.times.length; i++) {
      const horizonOk = v.clear[i] === 1
      expect(Number.isNaN(v.contrast[i])).toBe(!horizonOk)
    }
  })
})

describe('moonlit flags need the Moon', () => {
  it('a target too faint all night on a new Moon has no moonlit steps', () => {
    // The Heart (IC 1805) unfiltered at Bortle 6 is too faint even with no Moon (regression set).
    const t = byId('IC1805')
    expect(explain(t, MOON_DOWN, 'none')).toMatchObject({ kind: 'hidden', reason: 'too-faint', cause: 'too-faint' })
    const v = visibility(t, ctxFor(MOON_DOWN), skyFor('none'))
    expect(v.horizonHasWindow).toBe(true)
    expect(v.usable.every((x) => x === 0)).toBe(true)
    expect(v.moonlit.every((x) => x === 0)).toBe(true)
  })

  it('moonlit steps only while the Moon is up', () => {
    const t = byId('IC1805')
    const ctx = ctxFor(MOONRISE)
    const v = visibility(t, ctx, skyFor('none'))
    let lit = 0
    for (let i = 0; i < ctx.times.length; i++) {
      if (v.moonlit[i] === 1) { lit++; expect(ctx.moon[i].alt, `step ${i}`).toBeGreaterThan(0) }
    }
    expect(lit).toBeGreaterThan(0)
  })
})

describe('moonlight in evaluateTarget', () => {
  it('moonlit-only target is hidden as moonlit', () => {
    // M101 at full Moon, no filter: it clears the horizon for hours and is fine on a new Moon
    // (regression (a)), but every horizon-usable step is washed out by the Moon.
    const t = byId('NGC5457')
    const ctx = ctxFor(FULL)
    const v = visibility(t, ctx, skyFor('none'))
    expect(v.horizonHasWindow).toBe(true)
    expect(v.best).toBeNull()
    expect(contrastMag(t, effectiveSky(baseSqm, t.emission, 'none', settings))!).toBeLessThanOrEqual(settings.faintLimitMag)
    const r = explain(t, FULL, 'none')
    expect(r).toMatchObject({ kind: 'hidden', reason: 'too-faint', cause: 'moonlit' })
    if (r.kind === 'hidden') expect(r.contrastMag!).toBeGreaterThan(settings.faintLimitMag)
  })

  it('a target too faint even with no Moon keeps cause too-faint', () => {
    const t = { ...byId('NGC5457'), id: 'faint', surfBr: 30 }
    expect(explain(t, FULL, 'none')).toMatchObject({ kind: 'hidden', reason: 'too-faint', cause: 'too-faint' })
  })

  it('unknown brightness is never cut by the Moon', () => {
    const ctx = ctxFor(FULL)
    // Place a size-known, brightness-unknown target 15° from the mid-night Moon.
    const m = ctx.moon[Math.floor(ctx.moon.length / 2)]
    const t: Target = {
      id: 'near-moon', names: ['near-moon'], ra: m.ra, dec: m.dec + 15, type: 'OCl',
      majArcmin: 30, minArcmin: 30, posAngle: null, mag: 6, surfBr: null, emission: 'broadband',
    }
    const a = visibility(t, ctx, skyFor('none'))
    const b = visibility(t, ctx)
    expect(a.windows).toEqual(b.windows)
    expect(a.moonlit.every((x) => x === 0)).toBe(true)
    const r = explain(t, FULL, 'none')
    expect(r.kind).toBe('entry')
    if (r.kind === 'entry') {
      expect(r.entry.contrastMag).toBeNull()
      expect(r.entry.breakdown.moon).toBeLessThan(1)
    }
  })

  it('entry contrast is the mean over the best window', () => {
    // 2026-11-28 dual-band: the Moon rises during NGC 7000's window, so per-step contrast varies.
    const t = byId('NGC7000')
    const ctx = ctxFor(MOONRISE)
    const r = explain(t, MOONRISE, 'dual-band')
    expect(r.kind).toBe('entry')
    if (r.kind !== 'entry') return
    const v = visibility(t, ctx, skyFor('dual-band'))
    const p = precessToDate(t.ra, t.dec, (ctx.dark.start + ctx.dark.end) / 2)
    let sum = 0
    let n = 0
    const seen = new Set<number>()
    for (let i = 0; i < ctx.times.length; i++) {
      if (v.usable[i] !== 1 || ctx.times[i] < r.entry.best.start || ctx.times[i] >= r.entry.best.end) continue
      const m = ctx.moon[i]
      const c = stepContrast(t, v.alts[i], { alt: m.alt, illum: m.illum, sepDeg: sepDeg(p.ra, p.dec, m.ra, m.dec) },
        skyFor('dual-band'))!
      seen.add(Math.round(c * 100))
      sum += c
      n++
    }
    expect(n).toBeGreaterThan(0)
    expect(seen.size).toBeGreaterThan(1)   // the mean is over genuinely different steps
    expect(r.entry.contrastMag!).toBeCloseTo(sum / n, 5)
  })

  it('too small wins over blocked', () => {
    const wall = flatProfile()
    wall.altitudes.fill(89)
    const t: Target = {
      id: 'tiny', names: ['tiny'], ra: 310, dec: 44, type: 'PN',
      majArcmin: 0.2, minArcmin: 0.2, posAngle: null, mag: 10, surfBr: 18, emission: 'emission',
    }
    const r = explainTarget({ site: { ...london, horizon: wall }, gear, filterId: 'none', settings, date: MOON_DOWN }, t)
    expect(r).toMatchObject({ kind: 'hidden', reason: 'too-small', cause: 'too-small' })
  })
})
