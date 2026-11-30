import type { PlanEntry, TimeWindow } from '../lib/types'
import type { NightSeries } from '../lib/plan/series'
import { formatLocal } from '../lib/astro/time'
import type { Gear } from '../lib/types'
import { imageScaleArcsec, samplingHint } from '../lib/gear/rig'

/** Image scale with its sampling hint, e.g. `2.30″/px (well sampled)`. */
export function imageScaleText(gear: Gear): string {
  const scale = imageScaleArcsec(gear)
  return `${scale.toFixed(2)}″/px (${samplingHint(scale)})`
}

export function fitText(fit: PlanEntry['fit']): string {
  if (fit.label === 'good' || fit.label === 'tight') return `fills ${Math.round((fit.fill ?? 0) * 100)}%`
  if (fit.label === 'mosaic' && fit.panels) return `MOSAIC ${fit.panels[0]}×${fit.panels[1]}`
  if (fit.label === 'size-unknown') return 'size unknown'
  return ''
}

export function windowText(entry: PlanEntry, timezone: string): string {
  return `${formatLocal(entry.best.start, timezone)}–${formatLocal(entry.best.end, timezone)}`
}

export function hoursText(entry: PlanEntry): string { return `(${entry.totalHours.toFixed(1)} h)` }
export function peakText(entry: PlanEntry): string { return `peak ${Math.round(entry.peakAlt)}°` }

const LABELS: Record<keyof PlanEntry['breakdown'], string> = {
  hours: 'Hours', altitude: 'Altitude', fit: 'Fit', contrast: 'Contrast', moon: 'Moon',
}

/** Labelled score factors with the values behind them. */
export function factorRows(entry: PlanEntry, moonNote: string): [string, string][] {
  const b = entry.breakdown
  const c = entry.contrastMag
  const sep = entry.minMoonSepDeg
  const rows: [keyof PlanEntry['breakdown'], string][] = [
    ['hours', `${b.hours.toFixed(2)} (${entry.totalHours.toFixed(1)} h usable)`],
    ['altitude', `${b.altitude.toFixed(2)} (peak ${Math.round(entry.peakAlt)}°)`],
    ['fit', `${b.fit.toFixed(2)} (${entry.fit.label})`],
    ['contrast', c === null ? `${b.contrast.toFixed(2)} (unknown brightness); ${moonNote}` : `${b.contrast.toFixed(2)} (${Math.abs(c).toFixed(1)} mag ${c >= 0 ? 'fainter' : 'brighter'} than sky); ${moonNote}`],
    ['moon', c !== null ? `${b.moon.toFixed(2)} (counted in Contrast)` : `${b.moon.toFixed(2)} (${sep === null ? 'Moon down' : `closest ${Math.round(sep)}°`})`],
  ]
  return rows.map(([k, v]) => [LABELS[k], v])
}

/** What the Moon does during the best window, for the Contrast row. */
export function moonNote(series: NightSeries, best: TimeWindow, timezone: string): string {
  const idx: number[] = []
  series.times.forEach((t, i) => { if (t >= best.start && t < best.end) idx.push(i) })
  const up = idx.filter((i) => series.moonAlt[i] > 0)
  if (up.length === 0) return 'Moon down'
  const pct = Math.round(series.moonIllumAt[up[0]] * 100)
  const first = idx[0]
  if (series.moonAlt[first] <= 0) return `Moon ${pct}% lit, up from ${formatLocal(series.times[up[0]], timezone)}`
  const down = idx.find((i) => series.moonAlt[i] <= 0)
  if (down !== undefined) return `Moon ${pct}% lit, up until ${formatLocal(series.times[down], timezone)}`
  return `Moon ${pct}% lit, up all window`
}
