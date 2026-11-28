import type { Page } from '@playwright/test'

/** A complete valid AppState (storage key 'asp:v1'): one flat London site (Bortle 6) and the Seestar S50 Pro with dual-band. */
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
    settings: {
      clearanceDeg: 2, darkSunAlt: -18, faintLimitMag: 4.0,
      dualBandGainMag: 2.5, narrowbandGainMag: 3.5, broadbandFilterPenaltyMag: 0.3, tooSmallFill: 0.05,
    },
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

/** Aborts every Open-Meteo request, so no test reaches the network. A later routeForecast() takes precedence. */
export async function blockForecast(page: Page): Promise<void> {
  await page.route(FORECAST_URLS, (r) => r.abort())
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
