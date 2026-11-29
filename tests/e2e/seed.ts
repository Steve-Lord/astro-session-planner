import type { Page, Route } from '@playwright/test'
import { DEFAULT_SETTINGS } from '../../src/lib/sky/brightness'

/** A complete valid AppState (storage key 'asp:v1'): one flat London site (Bortle 6), the Seestar S50 Pro with dual-band, and DEFAULT_SETTINGS. */
export function seededState() {
  return {
    version: 1,
    sites: [
      {
        id: 'london', name: 'London', lat: 51.5, lon: -0.13, elevation: 20, timezone: 'Europe/London',
        sky: { bortle: 6 }, horizon: null, treesBare: false, isDefault: true,
      },
    ],
    gear: [
      {
        id: 'seestar-s50-pro', name: 'Seestar S50 Pro', focalLengthMm: 260, sensorWmm: 11.14, sensorHmm: 6.26,
        pixelUm: 2.9, mount: 'altaz', minAltDeg: 15, maxAltDeg: 80,
        filters: [
          { id: 'none', name: 'No filter', kind: 'none' },
          { id: 'dual-band', name: 'Dual-band (Hα/OIII)', kind: 'dual-band' },
        ],
        builtIn: true,
      },
    ],
    // The shipped defaults, so e2e plans with the same thresholds as the app.
    settings: { ...DEFAULT_SETTINGS },
    selectedSiteId: 'london',
    selectedGearId: 'seestar-s50-pro',
    selectedFilterId: 'dual-band',
    customTargets: [],
  }
}

export async function seedStorage(page: Page, state: unknown = seededState()): Promise<void> {
  await blockForecast(page)
  await page.addInitScript((json) => localStorage.setItem('asp:v1', json), JSON.stringify(state))
}

const FORECAST_URLS = 'https://api.open-meteo.com/**'
const SKY_URLS = 'https://alasky.cds.unistra.fr/**'

/** Aborts every Open-Meteo and hips2fits request, so no test reaches the network. A later routeForecast()/routeSkyImage() takes precedence. */
export async function blockForecast(page: Page): Promise<void> {
  await page.route(FORECAST_URLS, (r) => r.abort())
  await page.route(SKY_URLS, (r) => r.abort())
}

/** A valid 8x8 JPEG, base64. */
export const SKY_JPEG = '/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAACKADAAQAAAABAAAACAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgACAAIAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAAf/aAAwDAQACEQMRAD8A+Z6KKKAP/9k='

/**
 * Answers hips2fits requests with a tiny JPEG (or a 500 when `fail`), after `delayMs`.
 * Register after seedStorage's abort so it wins. Returns a live list of the request URLs it received.
 * Routed on the page and on the context: once the service worker controls the page, the image request
 * comes from the worker, which only context routes see (page routes never see it).
 */
export async function routeSkyImage(page: Page, opts: { delayMs?: number; fail?: boolean } = {}): Promise<string[]> {
  const urls: string[] = []
  const handler = async (route: Route) => {
    urls.push(route.request().url())
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs))
    const headers = { 'access-control-allow-origin': '*' }
    const answer = opts.fail
      ? route.fulfill({ status: 500, headers, body: 'error' })
      : route.fulfill({ status: 200, headers, contentType: 'image/jpeg', body: Buffer.from(SKY_JPEG, 'base64') })
    // The page may have navigated or closed while the answer was delayed.
    await answer.catch(() => {})
  }
  await page.route(SKY_URLS, handler)
  await page.context().route(SKY_URLS, handler)
  return urls
}

/** An Open-Meteo hourly cloud_cover response: `hours` hours from `startIso`, cover fixed or per hour index. */
export function forecastFixture(startIso: string, hours: number, cover: number | ((i: number) => number)): object {
  const start = Date.parse(startIso) / 1000
  const time = Array.from({ length: hours }, (_, i) => start + i * 3600)
  const cloud_cover = time.map((_, i) => (typeof cover === 'function' ? cover(i) : cover))
  return {
    utc_offset_seconds: 0,
    timezone: 'GMT',
    timezone_abbreviation: 'GMT',
    hourly_units: { time: 'unixtime', cloud_cover: '%' },
    hourly: { time, cloud_cover },
  }
}

/**
 * Answers Open-Meteo requests with `body` (or `body(url)`), after `delayMs` (or `delayMs(url)`).
 * Registered after seedStorage's abort, so it wins. Returns a live list of the request URLs it received.
 */
export async function routeForecast(
  page: Page,
  body: object | ((url: URL) => object),
  opts: { delayMs?: number | ((url: URL) => number) } = {},
): Promise<string[]> {
  const urls: string[] = []
  await page.route(FORECAST_URLS, async (route) => {
    const url = new URL(route.request().url())
    urls.push(url.href)
    const delay = typeof opts.delayMs === 'function' ? opts.delayMs(url) : (opts.delayMs ?? 0)
    if (delay > 0) await new Promise((r) => setTimeout(r, delay))
    const json = typeof body === 'function' ? body(url) : body
    // The page may have navigated or closed while the answer was delayed.
    await route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } }).catch(() => {})
  })
  return urls
}
