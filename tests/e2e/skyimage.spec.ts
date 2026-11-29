import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { routeSkyImage, seedStorage, seededState } from './seed'

const NGC7000 = '/#target=NGC7000&date=2026-11-22'
const M31 = '/#target=NGC0224&date=2026-11-22'

async function open(page: Page, path = NGC7000, state: unknown = seededState()) {
  await seedStorage(page, state)
  await page.goto(path)
  await expect(page.getByRole('img', { name: 'Frame preview' })).toBeVisible({ timeout: 60_000 })
}

const svg = (page: Page) => page.getByRole('img', { name: 'Frame preview' })
const showSky = (page: Page) => page.getByRole('button', { name: 'Show sky' })

test.describe('Sky image', () => {
  test('nothing is fetched until the tap', async ({ page }) => {
    await seedStorage(page)
    const urls = await routeSkyImage(page)
    await page.goto(NGC7000)
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(1000)
    expect(urls).toEqual([])
    await expect(showSky(page)).toBeVisible()
  })

  test('Show sky loads the image under the outlines', async ({ page }) => {
    await seedStorage(page)
    const urls = await routeSkyImage(page)
    await page.goto(NGC7000)
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    await showSky(page).click()
    await expect(svg(page).locator('image')).toHaveCount(1)
    await expect(svg(page).locator('ellipse.object')).toHaveCount(0)
    await expect(page.locator('.frame-preview .caption')).toContainText('DSS2 colour survey, north up')
    await expect(page.getByRole('button', { name: 'Hide sky' })).toBeVisible()
    expect(urls).toHaveLength(1)
    for (const part of ['ra=', 'dec=', 'fov=', 'width=720']) expect(urls[0]).toContain(part)
  })

  test('Hide sky removes the image', async ({ page }) => {
    await seedStorage(page)
    await routeSkyImage(page)
    await page.goto(NGC7000)
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    await showSky(page).click()
    await page.getByRole('button', { name: 'Hide sky' }).click()
    await expect(svg(page).locator('image')).toHaveCount(0)
    await expect(svg(page).locator('ellipse.object')).toHaveCount(1)
    await expect(showSky(page)).toBeVisible()
  })

  test('a failed load keeps the plain preview', async ({ page }) => {
    await seedStorage(page)
    await routeSkyImage(page, { fail: true })
    await page.goto(NGC7000)
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    await showSky(page).click()
    await expect(page.getByText("Sky image couldn't be loaded")).toBeVisible()
    await expect(showSky(page)).toBeVisible()
    await expect(svg(page).locator('image')).toHaveCount(0)
  })

  test('a stalled load times out and the button returns', async ({ page }) => {
    await page.addInitScript(() => { (window as unknown as { __SKY_TIMEOUT_MS: number }).__SKY_TIMEOUT_MS = 1500 })
    await seedStorage(page)
    await routeSkyImage(page, { delayMs: 15_000 })
    await page.goto(NGC7000)
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    await showSky(page).click()
    await expect(page.getByRole('button', { name: 'Loading…' })).toBeDisabled()
    await expect(page.getByText("Sky image couldn't be loaded")).toBeVisible({ timeout: 8000 })
    await expect(showSky(page)).toBeEnabled()
    await expect(svg(page).locator('image')).toHaveCount(0)
  })

  test('offline and never opened', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }))
    await open(page)
    await showSky(page).click()
    await expect(page.getByText('Sky image not available offline')).toBeVisible()
    await expect(showSky(page)).toBeVisible()
  })

  test('a double tap sends one request', async ({ page }) => {
    await seedStorage(page)
    const urls = await routeSkyImage(page, { delayMs: 800 })
    await page.goto(NGC7000)
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    await showSky(page).dblclick()
    const loading = page.getByRole('button', { name: 'Loading…' })
    await expect(loading).toBeVisible()
    await expect(loading).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Hide sky' })).toBeVisible()
    expect(urls).toHaveLength(1)
  })

  test('a late image never lands on another target', async ({ page }) => {
    await seedStorage(page)
    await routeSkyImage(page, { delayMs: 1500 })
    await page.goto(NGC7000)
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    await showSky(page).click()
    await page.evaluate(() => { location.hash = '#target=NGC0224&date=2026-11-22' })
    await page.waitForTimeout(2000)
    await expect(page.getByRole('heading', { name: /NGC 224/ })).toBeVisible()
    await expect(svg(page).locator('image')).toHaveCount(0)
    await expect(showSky(page)).toBeVisible()
  })

  test('the image fills the preview and the panels sit on top', async ({ page }) => {
    await seedStorage(page)
    await routeSkyImage(page)
    await page.goto(M31)
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    const panelsBefore = await svg(page).locator('rect.panel').count()
    expect(panelsBefore).toBeGreaterThan(1)
    await showSky(page).click()
    const image = svg(page).locator('image')
    await expect(image).toHaveCount(1)
    const ib = (await image.boundingBox())!
    const sb = (await svg(page).boundingBox())!
    for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(ib[k] - sb[k])).toBeLessThanOrEqual(1)
    expect(await svg(page).locator('rect.panel').count()).toBe(panelsBefore)
    const order = await svg(page).evaluate((el) => {
      const img = el.querySelector('image')!
      return [...el.querySelectorAll('rect.panel')].map(
        (r) => !!(img.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING),
      )
    })
    expect(order.length).toBe(panelsBefore)
    expect(order.every(Boolean)).toBe(true)
  })

  test('outlines turn accent and clear while the sky shows', async ({ page }) => {
    await seedStorage(page)
    await routeSkyImage(page)
    await page.goto(M31)
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    const panel = svg(page).locator('rect.panel').first()
    const style = () => panel.evaluate((el) => {
      const c = getComputedStyle(el)
      const probe = document.createElement('span')
      probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--accent-text')
      document.body.appendChild(probe)
      const accent = getComputedStyle(probe).color
      probe.remove()
      return { fill: c.fill, stroke: c.stroke, strokeWidth: c.strokeWidth, accent }
    })
    const before = await style()
    expect(before.fill).not.toBe('none')
    await showSky(page).click()
    await expect(svg(page).locator('image')).toHaveCount(1)
    const shown = await style()
    expect(shown.fill).toBe('none')
    expect(shown.stroke).toBe(shown.accent)
    expect(parseFloat(shown.strokeWidth)).toBeCloseTo(1.6, 1)
    await page.getByRole('button', { name: 'Hide sky' }).click()
    expect((await style()).fill).toBe(before.fill)
  })

  test('huge fields get no button', async ({ page }) => {
    const state = seededState()
    ;(state.customTargets as unknown[]).push({
      id: 'huge-test', names: ['Huge test'], ra: 310, dec: 44, type: 'Neb', majArcmin: 900, minArcmin: 900,
      posAngle: null, mag: 4, surfBr: 22, emission: 'emission',
    })
    await open(page, '/#target=huge-test&date=2026-11-22', state)
    await expect(page.getByText('Field too large for a sky image')).toBeVisible()
    await expect(showSky(page)).toHaveCount(0)
  })

  test('works from the Sky tab', async ({ page }) => {
    await seedStorage(page)
    await routeSkyImage(page)
    await page.goto('/#target=NGC7000&date=2026-11-22&from=sky')
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    await showSky(page).click()
    await expect(svg(page).locator('image')).toHaveCount(1)
  })

  test('phone: no horizontal scroll with the image shown', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await seedStorage(page)
    await routeSkyImage(page)
    await page.goto(NGC7000)
    await expect(svg(page)).toBeVisible({ timeout: 60_000 })
    await showSky(page).click()
    const hide = page.getByRole('button', { name: 'Hide sky' })
    await expect(hide).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    expect((await hide.boundingBox())!.height).toBeGreaterThanOrEqual(32)
  })
})
