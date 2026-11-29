import { test, expect } from './fixtures'
import { seedStorage } from './seed'

// London, 22 Nov 2026: 21:00 GMT is inside the night that starts that evening.
const EVENING = Date.parse('2026-11-22T21:00:00Z')

test.describe('Now line on the altitude chart', () => {
  test('a green line marks the time the detail was opened', async ({ page }) => {
    await page.clock.setFixedTime(EVENING)
    await seedStorage(page)
    await page.goto('/#target=NGC7000&date=2026-11-22')
    const chart = page.getByRole('img', { name: 'Altitude through the night' })
    await expect(chart).toBeVisible({ timeout: 60_000 })
    const line = chart.locator('line.now')
    await expect(line).toHaveCount(1)
    await expect(page.locator('.legend')).toContainText('now')
    // The line sits where the 21:00 reading is.
    expect(await line.getAttribute('x1')).toBe(await line.getAttribute('x2'))
  })

  test('no line on another night', async ({ page }) => {
    await page.clock.setFixedTime(EVENING)
    await seedStorage(page)
    await page.goto('/#target=NGC7000&date=2026-11-25')
    const chart = page.getByRole('img', { name: 'Altitude through the night' })
    await expect(chart).toBeVisible({ timeout: 60_000 })
    await expect(chart.locator('line.now')).toHaveCount(0)
    await expect(page.locator('.legend')).not.toContainText('now')
  })
})

test.describe('Back to tonight', () => {
  test('a Back to tonight button returns a picked date to tonight', async ({ page }) => {
    await page.clock.setFixedTime(Date.parse('2026-11-25T20:00:00Z'))
    await seedStorage(page)
    await page.goto('/?date=2026-11-22')
    await expect(page.locator('ol.entries > li').first()).toBeVisible({ timeout: 60_000 })
    const date = page.locator('input[type="date"]').filter({ visible: true })
    await expect(date).toHaveValue('2026-11-22')
    await page.getByRole('button', { name: 'Back to tonight' }).filter({ visible: true }).click()
    await expect(date).toHaveValue('2026-11-25')
    await expect(page.getByRole('button', { name: 'Back to tonight' }).filter({ visible: true })).toHaveCount(0)
    // A reload stays on tonight rather than the old ?date=.
    await page.reload()
    await expect(page.locator('input[type="date"]').filter({ visible: true })).toHaveValue('2026-11-25', { timeout: 60_000 })
  })

  test('no Back to tonight button when already on tonight', async ({ page }) => {
    await page.clock.setFixedTime(Date.parse('2026-11-25T20:00:00Z'))
    await seedStorage(page)
    await page.goto('/')
    await expect(page.locator('input[type="date"]').filter({ visible: true })).toHaveValue('2026-11-25', { timeout: 60_000 })
    await expect(page.getByRole('button', { name: 'Back to tonight' }).filter({ visible: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'Next day' }).click()
    await expect(page.getByRole('button', { name: 'Back to tonight' }).filter({ visible: true })).toBeVisible()
  })
})
