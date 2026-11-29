import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { cacheKey } from '../../src/lib/weather/cloud'
import { blockForecast, forecastFixture, routeForecast, seededState, seedStorage } from './seed'

// Covers the night of 2026-11-22 at both sites, with margin either side.
const fixture = (cover: number | ((i: number) => number)) => forecastFixture('2026-11-21T00:00:00Z', 96, cover)

/** Seeds storage only when empty, so a reload keeps the switch the page saved. */
async function seedOnce(page: Page): Promise<void> {
  await blockForecast(page)
  await page.addInitScript((json) => {
    if (!localStorage.getItem('asp:v1')) localStorage.setItem('asp:v1', json)
  }, JSON.stringify(seededState()))
}

const rows = (page: Page) => page.locator('ol.entries > li')

test.describe('Cloud forecast', () => {
  test('asks Open-Meteo once with rounded coordinates', async ({ page }) => {
    await seedStorage(page)
    const urls = await routeForecast(page, fixture(40))
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await expect.poll(() => urls.length).toBe(1)
    expect(urls[0]).toContain('latitude=51.50&longitude=-0.13')

    await page.reload()
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(1000)
    expect(urls).toHaveLength(1) // the cached forecast is under 1 h old
  })

  test('the switch turns the forecast off and sends nothing', async ({ page }) => {
    await seedOnce(page)
    const urls = await routeForecast(page, fixture(40))
    await page.goto('/?date=2026-11-22#settings')
    await expect.poll(() => urls.length).toBe(1)
    const cached = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('asp:cloud:')).length)
    await expect.poll(cached).toBe(1)
    const box = page.getByRole('checkbox', { name: 'Cloud forecast' })
    await expect(box).toBeChecked()
    await box.uncheck()
    await expect(box).not.toBeChecked()
    // The fresh cache would suppress a refetch anyway; clear it so "nothing sent" is down to the switch.
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('asp:cloud:')) localStorage.removeItem(k)
    })
    const before = urls.length

    await page.goto('/?date=2026-11-22#tonight')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(1000)
    expect(urls).toHaveLength(before)
    await expect(page.locator('main', { hasText: /Cloud forecast/ })).toHaveCount(0)
  })

  test('turning the switch off hides everything, even a late answer', async ({ page }) => {
    await seedOnce(page)
    const urls = await routeForecast(page, fixture(40), { delayMs: 1500 })
    await page.goto('/?date=2026-11-22')
    await expect.poll(() => urls.length).toBe(1)
    await page.getByRole('link', { name: 'Settings' }).click()
    await page.getByRole('checkbox', { name: 'Cloud forecast' }).uncheck()
    await page.waitForTimeout(2000)
    await page.getByRole('link', { name: 'Tonight' }).click()
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('ol.entries')).not.toContainText('☁')
  })

  test('a forecast for the previous site is never shown', async ({ page }) => {
    const state = seededState()
    state.sites.push({
      id: 'madrid', name: 'Madrid', lat: 40.0, lon: -3.7, elevation: 650, timezone: 'Europe/Madrid',
      sky: { bortle: 6 }, horizon: null, treesBare: false, isDefault: false,
    })
    await seedStorage(page, state)
    const isLondon = (u: URL) => u.searchParams.get('latitude') === '51.50'
    const urls = await routeForecast(page, (u) => fixture(isLondon(u) ? 10 : 90), {
      delayMs: (u) => (isLondon(u) ? 1500 : 0),
    })
    await page.goto('/?date=2026-11-22')
    await expect.poll(() => urls.length).toBe(1)
    await page.getByLabel('Site').filter({ visible: true }).selectOption('madrid')
    await page.waitForTimeout(2000)
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    const n = await rows(page).count()
    await expect(rows(page).filter({ hasText: '☁ 90%' })).toHaveCount(n)
    await expect(page.locator('ol.entries')).not.toContainText('☁ 10%')
  })

  const status = (page: Page) => page.locator('p.cloud-status')

  test('each row shows the cloud over its own window', async ({ page }) => {
    await seedStorage(page)
    await routeForecast(page, fixture((i) => (i * 7) % 100))
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    for (let i = 0; i < 5; i++) await expect(rows(page).nth(i)).toContainText(/☁ \d{1,3}%/)
    await expect(status(page)).toHaveText(/^Cloud forecast as of \d\d:\d\d$/)
  })

  test('a cloudy night dims rows but keeps the order', async ({ page }) => {
    await seedOnce(page)
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    const names = () => rows(page).evaluateAll((els) => els.slice(0, 10).map((e) => e.querySelector('strong')!.textContent))
    const before = await names()
    expect(before).toHaveLength(10)

    await routeForecast(page, fixture(90))
    await page.reload()
    await expect(rows(page).first()).toContainText('☁ 90%')
    expect(await names()).toEqual(before)
    await expect(rows(page).first()).toHaveClass(/cloudy/)
  })

  test('a failed request leaves the list as it was', async ({ page }) => {
    await seedStorage(page)
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await expect(status(page)).toHaveText('Cloud forecast unavailable')
    await expect(page.locator('ol.entries')).not.toContainText('☁')
  })

  test('offline with nothing cached', async ({ page }) => {
    await seedStorage(page)
    await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }))
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await expect(status(page)).toHaveText('Cloud forecast not available offline')
  })

  test('with the switch off, even offline, there is no status line', async ({ page }) => {
    await seedStorage(page, { ...seededState(), cloudForecast: false })
    await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }))
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await expect(status(page)).toHaveCount(0)
  })

  test('offline with an old cached forecast shows its age', async ({ page }) => {
    await seedStorage(page)
    const body = forecastFixture('2026-11-21T00:00:00Z', 96, 40) as { hourly: { time: number[]; cloud_cover: number[] } }
    const cached = {
      fetchedAt: Date.now() - 8 * 3_600_000, lat: 51.5, lon: -0.13,
      times: body.hourly.time.map((t) => t * 1000), cover: body.hourly.cloud_cover,
    }
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [cacheKey(51.5, -0.13), JSON.stringify(cached)])
    await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }))
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toContainText('☁ 40%', { timeout: 60_000 })
    await expect(status(page)).toHaveText(/^Cloud forecast as of \d\d:\d\d \(8 h old\)$/)
  })

  test('a date outside the forecast', async ({ page }) => {
    await seedStorage(page)
    await routeForecast(page, fixture(40))
    await page.goto('/?date=2026-12-20')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await expect(status(page)).toHaveText('Cloud forecast not available for this date')
    await expect(page.locator('ol.entries')).not.toContainText('☁')
  })

  test('rows past the end of the forecast show no figure', async ({ page }) => {
    await seedStorage(page)
    await routeForecast(page, forecastFixture('2026-11-21T00:00:00Z', 50, 40)) // ends 2026-11-23T02:00Z, mid-night
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await expect(status(page)).toContainText('Cloud forecast as of')
    await expect(rows(page).filter({ hasText: '☁' }).first()).toBeVisible()
    await expect(rows(page).filter({ hasNotText: '☁' }).first()).toBeVisible()
  })

  test('the status line does not say "as of" when no row has a figure', async ({ page }) => {
    await seedStorage(page)
    // Ends 2026-11-22T19:00Z, just after the dark window starts: overlaps the night, covers no best window.
    await routeForecast(page, forecastFixture('2026-11-21T00:00:00Z', 43, 40))
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await expect(status(page)).toHaveText('Cloud forecast not available for this date')
    await expect(page.locator('ol.entries')).not.toContainText('☁')
  })

  test('a hung request times out and counts as a failure', async ({ page }) => {
    await seedStorage(page)
    await page.addInitScript(() => {
      const real = AbortSignal.timeout.bind(AbortSignal)
      AbortSignal.timeout = () => real(300)
    })
    await page.route('https://api.open-meteo.com/**', () => {}) // never answers
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
    await expect(status(page)).toHaveText('Cloud forecast unavailable')
  })

  test('a newer in-memory forecast is not replaced by an older stored one', async ({ page }) => {
    await seedStorage(page)
    const body = forecastFixture('2026-11-21T00:00:00Z', 96, 40) as { hourly: { time: number[]; cloud_cover: number[] } }
    const old = {
      fetchedAt: Date.now() - 2 * 3_600_000, lat: 51.5, lon: -0.13,
      times: body.hourly.time.map((t) => t * 1000), cover: body.hourly.cloud_cover,
    }
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [cacheKey(51.5, -0.13), JSON.stringify(old)])
    // Writing the forecast to storage fails (quota), so only memory holds the new one.
    await page.addInitScript(() => {
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k.startsWith('asp:cloud:')) throw new DOMException('full', 'QuotaExceededError')
        return set.call(this, k, v)
      }
    })
    await routeForecast(page, fixture(60))
    await page.goto('/?date=2026-11-22')
    await expect(rows(page).first()).toContainText('☁ 60%', { timeout: 60_000 })
    const vis = (state: string) => page.evaluate((s) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
    // Hidden pages do not fetch, so the effect re-reads storage and must keep the newer in-memory forecast.
    await vis('hidden')
    await page.waitForTimeout(500)
    await expect(rows(page).first()).toContainText('☁ 60%')
  })

  test.describe('phone', () => {
    test.use({ viewport: { width: 390, height: 844 } })
    test('no horizontal scroll at 390 px with figures', async ({ page }) => {
      await seedStorage(page)
      await routeForecast(page, fixture(40))
      await page.goto('/?date=2026-11-22')
      await expect(rows(page).first()).toContainText('☁')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    })

    test('a row with a figure is no taller than without a forecast', async ({ page, browser }) => {
      await seedStorage(page)
      await page.goto('/?date=2026-11-22')
      await expect(rows(page).first()).toBeVisible({ timeout: 60_000 })
      const without = (await rows(page).first().boundingBox())!.height

      const withPage = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
      await seedStorage(withPage)
      await routeForecast(withPage, fixture(40))
      await withPage.goto('/?date=2026-11-22')
      await expect(rows(withPage).first()).toContainText('☁')
      const withFigure = (await rows(withPage).first().boundingBox())!.height
      await withPage.context().close()
      expect(withFigure).toBeLessThanOrEqual(without)
    })
  })
})
