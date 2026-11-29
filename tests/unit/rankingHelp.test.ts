import { describe, expect, it } from 'vitest'
import { rankingHelp } from '../../src/lib/plan/rankingHelp'
import { MIN_RUN_MS } from '../../src/lib/plan/visibility'
import { WEIGHTS } from '../../src/lib/plan/score'
import { DEFAULT_SETTINGS } from '../../src/lib/sky/brightness'

const text = (s = DEFAULT_SETTINGS) => rankingHelp(s).paragraphs.join('\n')

describe('rankingHelp', () => {
  it('is built from the constants', () => {
    const t = text()
    expect(t).toContain(`${WEIGHTS.hoursFull} h`)
    expect(t).toContain(`${WEIGHTS.altitudeFullDeg}°`)
    expect(t).toContain(`${DEFAULT_SETTINGS.faintLimitMag}`)
    for (const w of ['multiplied', 'Moon', 'filter']) expect(t).toContain(w)
    expect(text({ ...DEFAULT_SETTINGS, faintLimitMag: 3.5 })).not.toBe(t)
    expect(text({ ...DEFAULT_SETTINGS, faintLimitMag: 3.5 })).toContain('3.5')
  })

  it('states the Moon factor range and minimum run from the constants', () => {
    const t = text()
    expect(t).toContain(`${WEIGHTS.moonSepZeroDeg + WEIGHTS.moonMin * WEIGHTS.moonSepSpanDeg}°`)
    expect(t).toContain(`${WEIGHTS.moonSepZeroDeg + WEIGHTS.moonSepSpanDeg}°`)
    expect(t).toContain(`${MIN_RUN_MS / 60000} minutes`)
    expect(t).toContain('fainter than the sky')
    expect(t).not.toContain('score 0')
  })

  it('covers all five factors and sky brightness', () => {
    const t = text()
    for (const w of ['Hours', 'Altitude', 'Fit', 'Contrast', 'Moon', 'Bortle', 'twice']) expect(t).toContain(w)
    expect(t).toContain('highest point the target reaches while it is usable')
  })
})
