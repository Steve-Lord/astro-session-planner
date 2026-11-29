import { test, expect } from './fixtures'
import { seedStorage } from './seed'

test.describe('Tonight score and sort', () => {
  test('rows show their score', async ({ page }) => {
    await seedStorage(page)
    await page.goto('/?date=2026-11-22')
    const rows = page.locator('ol.entries > li')
    await expect(rows.first()).toBeVisible({ timeout: 60_000 })
    const scores: number[] = []
    for (let i = 0; i < 5; i++) {
      const meta = ((await rows.nth(i).locator('.meta').textContent()) ?? '').replace(/\s+/g, ' ').trim()
      const m = / · (\d{1,3})$/.exec(meta)
      expect(m, meta).not.toBeNull()
      scores.push(Number(m![1]))
    }
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThanOrEqual(scores[i - 1])
  })

  test('time sort runs through midnight', async ({ page }) => {
    await seedStorage(page)
    await page.goto('/?date=2026-11-22')
    const rows = page.locator('ol.entries > li')
    await expect(rows.first()).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('button', { name: 'score' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'time' }).click()
    await expect(page.getByRole('button', { name: 'time' })).toHaveAttribute('aria-pressed', 'true')
    const starts = (await rows.evaluateAll((els) => els.slice(0, 30).map((e) => Number(e.getAttribute('data-best-start')))))
    expect(starts.length).toBe(30)
    for (let i = 1; i < starts.length; i++) expect(starts[i]).toBeGreaterThanOrEqual(starts[i - 1])
    for (let i = 0; i < 3; i++) await expect(rows.nth(i).locator('.rank')).toHaveText(`${i + 1}.`)
    // seedStorage re-seeds on every load, so carry what the app saved into the reload.
    const saved = (await page.evaluate(() => localStorage.getItem('asp:v1')))!
    expect(JSON.parse(saved).tonightSort).toBe('time')
    await page.addInitScript((json) => localStorage.setItem('asp:v1', json), saved)
    await page.reload()
    await expect(rows.first()).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('button', { name: 'time' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('the Sky dome ignores the sort', async ({ page }) => {
    await seedStorage(page)
    await page.goto('/?date=2026-11-22#sky')
    const first = page.locator('g.target').first()
    await expect(first).toBeAttached({ timeout: 60_000 })
    const before = await first.getAttribute('data-id')
    await page.evaluate(() => { location.hash = '#tonight' })
    await page.getByRole('button', { name: 'time' }).click()
    await page.evaluate(() => { location.hash = '#sky' })
    await expect(page.locator('g.target').first()).toBeAttached()
    expect(await page.locator('g.target').first().getAttribute('data-id')).toBe(before)
  })
})
