import type { TimeWindow } from '../types'
import { formatLocal } from '../astro/time'

export interface CloudForecast {
  fetchedAt: number
  lat: number
  lon: number
  /** Epoch ms of each hour's start. */
  times: number[]
  /** Cloud cover 0-100, or null where Open-Meteo gave no value. */
  cover: (number | null)[]
}

export const MOSTLY_CLOUDY = 70
export const HOUR_MS = 3_600_000
export const STALE_MS = 3_600_000
export const OLD_MS = 6 * 3_600_000

export function roundCoord(x: number): number {
  return Math.round(x * 100) / 100
}

export function forecastUrl(lat: number, lon: number): string {
  const q = new URLSearchParams({
    latitude: roundCoord(lat).toFixed(2),
    longitude: roundCoord(lon).toFixed(2),
    hourly: 'cloud_cover',
    timeformat: 'unixtime',
    timezone: 'GMT',
    past_days: '1',
    forecast_days: '4',
  })
  return `https://api.open-meteo.com/v1/forecast?${q}`
}

export function parseForecast(json: unknown, fetchedAt: number, lat: number, lon: number): CloudForecast {
  const hourly = (json as { hourly?: { time?: unknown; cloud_cover?: unknown } } | null)?.hourly
  const time = hourly?.time
  const cc = hourly?.cloud_cover
  if (!Array.isArray(time) || !Array.isArray(cc) || time.length !== cc.length) {
    throw new Error('Malformed Open-Meteo cloud response')
  }
  const times = time.map((t) => {
    if (typeof t !== 'number' || !Number.isFinite(t)) throw new Error('Bad time in Open-Meteo response')
    return t * 1000
  })
  const cover = cc.map((c) => (typeof c === 'number' && Number.isFinite(c) ? c : null))
  return { fetchedAt, lat: roundCoord(lat), lon: roundCoord(lon), times, cover }
}

/** Overlap-weighted mean cloud cover over `w`; null unless the forecast fully covers it with real values. */
export function windowCloud(f: CloudForecast, w: TimeWindow): number | null {
  const n = f.times.length
  if (n === 0 || w.end <= w.start) return null
  if (w.start < f.times[0] || w.end > f.times[n - 1] + HOUR_MS) return null
  let sum = 0
  let total = 0
  for (let i = 0; i < n; i++) {
    const overlap = Math.min(w.end, f.times[i] + HOUR_MS) - Math.max(w.start, f.times[i])
    if (overlap <= 0) continue
    const c = f.cover[i]
    if (c === null) return null
    sum += c * overlap
    total += overlap
  }
  return total > 0 ? sum / total : null
}

/** Cloud percentage rounded to the nearest 5, as shown everywhere. */
export function roundCloud(pct: number): number {
  return Math.round(pct / 5) * 5
}

export function cloudText(pct: number): string {
  return `☁ ${roundCloud(pct)}%`
}

export function cacheKey(lat: number, lon: number): string {
  return `asp:cloud:${roundCoord(lat).toFixed(2)},${roundCoord(lon).toFixed(2)}`
}

function isForecast(x: unknown): x is CloudForecast {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  return Number.isFinite(o.fetchedAt) && Number.isFinite(o.lat) && Number.isFinite(o.lon)
    && Array.isArray(o.times) && Array.isArray(o.cover) && o.times.length === o.cover.length
}

export function loadCached(storage: Storage | null, lat: number, lon: number): CloudForecast | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(cacheKey(lat, lon))
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    return isForecast(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function saveCached(storage: Storage | null, f: CloudForecast): void {
  if (!storage) return
  try {
    storage.setItem(cacheKey(f.lat, f.lon), JSON.stringify(f))
  } catch {
    // Quota or blocked storage: the cache is only an optimisation.
  }
}

export function cloudStatus(s: {
  forecast: CloudForecast | null
  failed: boolean
  online: boolean
  night: TimeWindow | null
  now: number
  timezone: string
}): string | null {
  const { forecast: f } = s
  if (!f) {
    if (!s.online) return 'Cloud forecast not available offline'
    if (s.failed) return 'Cloud forecast unavailable'
    return null
  }
  if (!s.night) return null
  const n = f.times.length
  const overlaps = n > 0 && s.night.end > f.times[0] && s.night.start < f.times[n - 1] + HOUR_MS
  if (!overlaps) return 'Cloud forecast not available for this date'
  let text = `Cloud forecast as of ${formatLocal(f.fetchedAt, s.timezone)}`
  const age = s.now - f.fetchedAt
  if (age > OLD_MS) text += ` (${Math.floor(age / HOUR_MS)} h old)`
  return text
}
