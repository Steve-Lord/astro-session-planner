import { describe, expect, it } from 'vitest'
import {
  cacheKey, cloudStatus, cloudText, roundCloud, forecastUrl, loadCached, parseForecast, saveCached, windowCloud,
  type CloudForecast,
} from '../../src/lib/weather/cloud'

const H = 3_600_000
const t0 = Date.UTC(2026, 10, 22, 0, 0)
const f: CloudForecast = {
  fetchedAt: Date.UTC(2026, 10, 22, 14, 20), lat: 51.5, lon: -0.13,
  times: [0, 1, 2, 3].map((i) => t0 + i * H), cover: [10, 20, 30, 40],
}
const at = (h: number) => t0 + h * H

function memStorage(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() { return m.size },
  } as Storage
}

describe('windowCloud', () => {
  it('weights partial hours', () => {
    expect(windowCloud(f, { start: at(0.5), end: at(2.5) })).toBeCloseTo(20)
  })
  it('of exactly one hour', () => {
    expect(windowCloud(f, { start: at(1), end: at(2) })).toBe(20)
  })
  it('is null when the window runs past the last hour', () => {
    expect(windowCloud(f, { start: at(3.5), end: at(4.5) })).toBeNull()
    expect(windowCloud(f, { start: at(3), end: at(4) })).toBe(40)
  })
  it('is null before the first hour', () => {
    expect(windowCloud(f, { start: at(-0.5), end: at(0.5) })).toBeNull()
  })
  it('is null across a null hour', () => {
    const g = { ...f, cover: [10, null, 30, 40] }
    expect(windowCloud(g, { start: at(0.5), end: at(1.5) })).toBeNull()
  })
  it('is null for a zero-length window', () => {
    expect(windowCloud(f, { start: at(1), end: at(1) })).toBeNull()
  })
})

describe('roundCloud', () => {
  it('rounds to the nearest 5', () => {
    expect(roundCloud(42)).toBe(40)
    expect(roundCloud(43)).toBe(45)
    expect(roundCloud(0)).toBe(0)
  })
})

describe('cloudText', () => {
  it('rounds to 5', () => {
    expect(cloudText(12.4)).toBe('☁ 10%')
    expect(cloudText(12.5)).toBe('☁ 15%')
    expect(cloudText(0)).toBe('☁ 0%')
    expect(cloudText(100)).toBe('☁ 100%')
  })
})

describe('forecastUrl', () => {
  it('rounds and pins the query', () => {
    const u = forecastUrl(51.5049, -0.1276)
    expect(u.startsWith('https://api.open-meteo.com/v1/forecast?')).toBe(true)
    for (const p of ['latitude=51.50', 'longitude=-0.13', 'hourly=cloud_cover', 'timeformat=unixtime',
      'timezone=GMT', 'past_days=1', 'forecast_days=4']) expect(u).toContain(p)
  })
})

describe('parseForecast', () => {
  it('converts seconds and nulls', () => {
    const p = parseForecast({ hourly: { time: [1763769600], cloud_cover: [null] } }, 5, 51.5, -0.13)
    expect(p.times).toEqual([1763769600000])
    expect(p.cover).toEqual([null])
    expect(p.fetchedAt).toBe(5)
  })
  it('rejects a malformed body', () => {
    expect(() => parseForecast({}, 0, 0, 0)).toThrow()
    expect(() => parseForecast({ hourly: { time: [1, 2], cloud_cover: [1] } }, 0, 0, 0)).toThrow()
    expect(() => parseForecast({ hourly: { time: ['x'], cloud_cover: [1] } }, 0, 0, 0)).toThrow()
  })
})

describe('cache', () => {
  it('round-trips via cacheKey', () => {
    const s = memStorage()
    saveCached(s, f)
    expect(s.getItem(cacheKey(51.5, -0.13))).not.toBeNull()
    expect(loadCached(s, 51.5, -0.13)).toEqual(f)
    expect(loadCached(s, 10, 10)).toBeNull()
  })
  it('saveCached swallows a throwing storage', () => {
    const s = { setItem() { throw new Error('quota') } } as unknown as Storage
    expect(() => saveCached(s, f)).not.toThrow()
    expect(() => saveCached(null, f)).not.toThrow()
  })
  it('loadCached returns null on bad JSON, bad shape or a throwing storage', () => {
    const s = memStorage()
    s.setItem(cacheKey(51.5, -0.13), '{nope')
    expect(loadCached(s, 51.5, -0.13)).toBeNull()
    s.setItem(cacheKey(51.5, -0.13), JSON.stringify({ ...f, cover: [1] }))
    expect(loadCached(s, 51.5, -0.13)).toBeNull()
    const bad = { getItem() { throw new Error('blocked') } } as unknown as Storage
    expect(loadCached(bad, 51.5, -0.13)).toBeNull()
    expect(loadCached(null, 51.5, -0.13)).toBeNull()
  })
})

describe('cloudStatus', () => {
  const night = { start: at(1), end: at(3) }
  const base = { failed: false, online: true, night, timezone: 'Europe/London' }
  it('fresh', () => {
    expect(cloudStatus({ ...base, forecast: f, now: f.fetchedAt + 60_000 })).toBe('Cloud forecast as of 14:20')
  })
  it('8 h old', () => {
    expect(cloudStatus({ ...base, forecast: f, now: f.fetchedAt + 8 * H + 1000 })).toBe('Cloud forecast as of 14:20 (8 h old)')
  })
  it('night outside the forecast', () => {
    const n = { start: at(30), end: at(40) }
    expect(cloudStatus({ ...base, night: n, forecast: f, now: f.fetchedAt })).toBe('Cloud forecast not available for this date')
  })
  it('null night with a forecast', () => {
    expect(cloudStatus({ ...base, night: null, forecast: f, now: f.fetchedAt })).toBeNull()
  })
  it('no forecast', () => {
    expect(cloudStatus({ ...base, forecast: null, online: false, now: 0 })).toBe('Cloud forecast not available offline')
    expect(cloudStatus({ ...base, forecast: null, failed: true, now: 0 })).toBe('Cloud forecast unavailable')
    expect(cloudStatus({ ...base, forecast: null, now: 0 })).toBeNull()
  })
})
