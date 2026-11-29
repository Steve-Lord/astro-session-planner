import type { Locator, Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { seedStorage } from './seed'

const scoreButton = (page: Page) => page.getByRole('button', { name: 'score', exact: true })
const timeButton = (page: Page) => page.getByRole('button', { name: 'time', exact: true })

/** Clicks "Show more" until every entry is rendered. */
async function showAll(page: Page): Promise<void> {
  const more = page.getByRole('button', { name: /^Show more/ })
  while (await more.count()) await more.click()
}

/** Target ids of every rendered row, in order (from each row's detail link). */
const rowIds = (rows: Locator) => rows.evaluateAll((els) => els.map((e) => {
  const href = e.querySelector('a.main')?.getAttribute('href') ?? ''
  return decodeURIComponent(/target=([^&]+)/.exec(href)?.[1] ?? '')
}))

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
      const score = rows.nth(i).locator('.score')
      await expect(score).toHaveAttribute('aria-label', `score ${m![1]} of 100`)
      await expect(score).toHaveAttribute('title', `score ${m![1]} of 100`)
    }
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThanOrEqual(scores[i - 1])
  })

  test('time sort runs through the night', async ({ page }) => {
    await seedStorage(page)
    await page.goto('/?date=2026-11-22')
    const rows = page.locator('ol.entries > li')
    await expect(rows.first()).toBeVisible({ timeout: 60_000 })
    await expect(scoreButton(page)).toHaveAttribute('aria-pressed', 'true')
    await timeButton(page).click()
    await expect(timeButton(page)).toHaveAttribute('aria-pressed', 'true')
    await showAll(page)
    const starts = await rows.evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-best-start'))))
    expect(starts.length).toBeGreaterThan(50)
    for (let i = 1; i < starts.length; i++) expect(starts[i], `row ${i}`).toBeGreaterThanOrEqual(starts[i - 1])
    expect(starts.some((s) => s > starts[0])).toBe(true)
    for (let i = 0; i < 3; i++) await expect(rows.nth(i).locator('.rank')).toHaveText(`${i + 1}.`)
    // seedStorage re-seeds on every load, so carry what the app saved into the reload.
    const saved = (await page.evaluate(() => localStorage.getItem('asp:v1')))!
    expect(JSON.parse(saved).tonightSort).toBe('time')
    await page.addInitScript((json) => localStorage.setItem('asp:v1', json), saved)
    await page.reload()
    await expect(rows.first()).toBeVisible({ timeout: 60_000 })
    await expect(timeButton(page)).toHaveAttribute('aria-pressed', 'true')
  })

  test('the Sky dome ignores the sort', async ({ page }) => {
    await seedStorage(page)
    await page.goto('/?date=2026-11-22')
    const rows = page.locator('ol.entries > li')
    await expect(rows.first()).toBeVisible({ timeout: 60_000 })
    await showAll(page)
    const byScore = await rowIds(rows)
    await timeButton(page).click()
    await expect(timeButton(page)).toHaveAttribute('aria-pressed', 'true')
    await showAll(page)
    const byTime = await rowIds(rows)

    await page.evaluate(() => { location.hash = '#sky' })
    const dots = page.locator('g.target')
    await expect(dots.first()).toBeAttached({ timeout: 60_000 })
    const dome = await dots.evaluateAll((els) => els.map((e) => e.getAttribute('data-id') ?? ''))
    expect(dome.length).toBeGreaterThan(1)
    const inOrder = (order: string[]) => [...dome].sort((a, b) => order.indexOf(a) - order.indexOf(b))
    for (const id of dome) expect(byTime, id).toContain(id)
    // The dome follows score order, and time order would have reordered it.
    expect(dome).toEqual(inOrder(byScore))
    expect(dome).not.toEqual(inOrder(byTime))
  })
})
