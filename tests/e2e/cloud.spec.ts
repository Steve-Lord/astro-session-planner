import { test, expect, type Page } from '@playwright/test'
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

  // Needs the row ☁ figures from Task 3.
  test.fixme('turning the switch off hides everything, even a late answer', async ({ page }) => {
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

  // Needs the row ☁ figures from Task 3.
  test.fixme('a forecast for the previous site is never shown', async ({ page }) => {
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
})
