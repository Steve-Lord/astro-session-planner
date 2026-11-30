import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { blockForecast, seededState } from './seed'

/** Seeds storage only when empty, so a reload keeps what the page saved. */
async function seedOnce(page: Page): Promise<void> {
  const state = seededState()
  // A bright, frame-filling target that transits at ~90° from London near midnight on 2026-12-21.
  ;(state.customTargets as unknown[]).push({
    id: 'zenith-test', names: ['Zenith test'], ra: 90, dec: 51.5, type: 'Neb', majArcmin: 60, minArcmin: 40,
    posAngle: null, mag: 6, surfBr: 20, emission: 'emission',
  })
  // Wider than the Seestar's 147'x83' field but inside the Ultra-Cat rig's ~222'x150'.
  ;(state.customTargets as unknown[]).push({
    id: 'wide-test', names: ['Wide test'], ra: 90, dec: 51.5, type: 'Neb', majArcmin: 170, minArcmin: 110,
    posAngle: null, mag: 5, surfBr: 22, emission: 'emission',
  })
  await blockForecast(page)
  await page.addInitScript((json) => {
    if (!localStorage.getItem('asp:v1')) localStorage.setItem('asp:v1', json)
  }, JSON.stringify(state))
}

test.describe('Gear mount switch', () => {
  test('mount switch lifts the zenith limit and persists', async ({ page }) => {
    await seedOnce(page)
    await page.goto('/?date=2026-12-21')
    const row = page.locator('ol.entries > li', { hasText: 'Zenith test' }).first()
    await expect(row).toBeVisible({ timeout: 60_000 })
    const before = await row.innerText()

    await page.getByRole('link', { name: 'Gear' }).click()
    const card = page.getByRole('region', { name: 'Seestar S50 Pro' })
    const group = card.getByRole('group', { name: 'Mount' })
    await expect(group.getByRole('button', { name: 'Alt-az' })).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toContainText('Alt-az: tracking fails above 80° and the field rotates during long sessions.')

    await group.getByRole('button', { name: 'Equatorial' }).click()
    await expect(group.getByRole('button', { name: 'Equatorial' })).toHaveAttribute('aria-pressed', 'true')
    await expect(group.getByRole('button', { name: 'Alt-az' })).toHaveAttribute('aria-pressed', 'false')
    await expect(card).toContainText('15°–90°')
    await expect(card).not.toContainText('tracking fails above 80°')

    await page.getByRole('link', { name: 'Tonight' }).click()
    await expect.poll(async () => row.innerText()).not.toBe(before)

    await page.reload()
    await page.getByRole('link', { name: 'Gear' }).click()
    await expect(page.getByRole('region', { name: 'Seestar S50 Pro' }).getByRole('button', { name: 'Equatorial' }))
      .toHaveAttribute('aria-pressed', 'true')
  })

  test('mount switch fits a phone card', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await seedOnce(page)
    await page.goto('/#gear')
    const card = page.getByRole('region', { name: 'Seestar S50 Pro' })
    await expect(card.getByRole('group', { name: 'Mount' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    for (const name of ['Alt-az', 'Equatorial']) {
      const box = await card.getByRole('button', { name }).boundingBox()
      expect(box!.height).toBeGreaterThanOrEqual(40)
    }
    await card.getByRole('button', { name: 'Alt-az' }).click()
    await expect(card).toContainText('15°–80°')
  })
})

/** Adds a rig of the Ultra-Cat 76 and an ASI2600MC Air on the Gear tab. */
async function addUltraCatRig(page: Page) {
  await page.getByRole('link', { name: 'Gear' }).click()
  await page.getByRole('button', { name: '+ Add rig' }).click()
  const form = page.getByRole('region', { name: 'New rig' })
  await form.getByRole('radio', { name: 'Camera and telescope' }).check()
  await form.getByRole('combobox', { name: 'Camera' }).selectOption({ label: 'ZWO ASI2600MC Air' })
  await form.getByRole('combobox', { name: 'Telescope' }).selectOption({ label: 'William Optics Ultra-Cat 76' })
  await form.getByRole('button', { name: 'Create rig' }).click()
  return page.getByRole('region', { name: 'ASI2600MC Air on Ultra-Cat 76' })
}

test.describe('Gear rigs', () => {
  test('add a camera rig and it drives Tonight', async ({ page }) => {
    await seedOnce(page)
    await page.goto('/?date=2026-12-21')
    const row = page.locator('ol.entries > li', { hasText: 'Zenith test' }).first()
    await expect(row).toBeVisible({ timeout: 60_000 })
    const wide = page.locator('ol.entries > li', { hasText: 'Wide test' }).first()
    await expect(wide).toContainText('MOSAIC')

    const card = await addUltraCatRig(page)
    await expect(card).toContainText('″/px')
    await expect(card).toContainText('15°–90°')
    const ids = await page.evaluate(() => (JSON.parse(localStorage.getItem('asp:v1')!).rigs as { id: string }[]).map((r) => r.id))
    expect(ids.filter((id) => id !== 'seestar-s50-pro')).toEqual([expect.stringMatching(/^rig-[0-9a-f-]{36}$/)])

    await page.getByRole('link', { name: 'Tonight' }).click()
    await expect(page.getByRole('combobox', { name: 'Gear' })).toHaveValue(/.+/)
    await expect(page.getByRole('combobox', { name: 'Gear' }).locator('option:checked')).toHaveText('ASI2600MC Air on Ultra-Cat 76')
    await expect(wide).toContainText(/fills \d+%/, { timeout: 60_000 })
    await expect(wide).not.toContainText('MOSAIC')
  })

  test('custom factor label persists', async ({ page }) => {
    await seedOnce(page)
    await page.goto('/#gear')
    const card = await addUltraCatRig(page)
    await card.getByRole('combobox', { name: 'Reducer' }).selectOption({ label: 'Custom…' })
    await card.getByLabel(/Custom factor/).fill('0.85')
    await expect(card.getByRole('combobox', { name: 'Reducer' }).locator('option:checked')).toHaveText('custom 0.85×')
    await page.reload()
    await page.getByRole('link', { name: 'Gear' }).click()
    const again = page.getByRole('region', { name: 'ASI2600MC Air on Ultra-Cat 76' })
    await expect(again.getByRole('combobox', { name: 'Reducer' }).locator('option:checked')).toHaveText('custom 0.85×')
  })

  test('deleting the selected rig falls back to the Seestar', async ({ page }) => {
    await seedOnce(page)
    await page.goto('/#gear')
    const card = await addUltraCatRig(page)
    await card.getByRole('button', { name: 'Delete' }).click()
    await expect(card).toHaveCount(0)
    await page.getByRole('link', { name: 'Tonight' }).click()
    await expect(page.getByRole('combobox', { name: 'Gear' }).locator('option:checked')).toHaveText('Seestar S50 Pro')
    await expect(page.getByRole('combobox', { name: 'Filter' })).toHaveValue(/.+/)
  })

  test('the Seestar has no Delete', async ({ page }) => {
    await seedOnce(page)
    await page.goto('/#gear')
    const card = page.getByRole('region', { name: 'Seestar S50 Pro' })
    await expect(card.getByRole('group', { name: 'Mount' })).toBeVisible()
    await expect(card.getByRole('button', { name: 'Delete' })).toHaveCount(0)
  })

  test('the last filter cannot be unticked', async ({ page }) => {
    await seedOnce(page)
    await page.goto('/#gear')
    const card = page.getByRole('region', { name: 'Seestar S50 Pro' })
    const dual = card.getByRole('checkbox', { name: /Dual-band/ })
    const none = card.getByRole('checkbox', { name: 'No filter' })
    await none.uncheck()
    await expect(dual).toBeDisabled()
    await expect(dual).toBeChecked()
  })

  test('390 px has no horizontal scroll on Gear', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await seedOnce(page)
    await page.goto('/#gear')
    await addUltraCatRig(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

/** Adds an own camera from the Gear tab. */
async function addOwnCamera(page: Page, pixelUm: string) {
  await page.getByRole('button', { name: '+ Add camera' }).click()
  const form = page.getByRole('region', { name: 'Camera details' })
  await form.getByLabel('Maker').fill('Acme')
  await form.getByLabel('Model').fill('Test Cam')
  await form.getByLabel('Pixel size (µm)').fill(pixelUm)
  await form.getByLabel('Pixels wide').fill('6000')
  await form.getByLabel('Pixels high').fill('4000')
  await form.getByRole('button', { name: 'Save' }).click()
}

async function addTestCamRig(page: Page) {
  await page.getByRole('button', { name: '+ Add rig' }).click()
  const form = page.getByRole('region', { name: 'New rig' })
  await form.getByRole('radio', { name: 'Camera and telescope' }).check()
  await form.getByRole('combobox', { name: 'Camera' }).selectOption({ label: 'Acme Test Cam' })
  await form.getByRole('combobox', { name: 'Telescope' }).selectOption({ label: 'William Optics Ultra-Cat 76' })
  await form.getByRole('button', { name: 'Create rig' }).click()
  return page.getByRole('region', { name: 'Test Cam on Ultra-Cat 76' })
}

const scaleOf = async (card: ReturnType<Page['getByRole']>) =>
  Number(/([\d.]+)″\/px/.exec(await card.innerText())![1])

test.describe('Gear own parts', () => {
  test('own camera edit updates the rig', async ({ page }) => {
    await seedOnce(page)
    await page.goto('/#gear')
    await addOwnCamera(page, '3.76')
    const card = await addTestCamRig(page)
    const before = await scaleOf(card)
    const list = page.getByRole('region', { name: 'Your cameras and telescopes' })
    await list.getByRole('listitem', { name: 'Acme Test Cam' }).getByRole('button', { name: 'Edit' }).click()
    const form = page.getByRole('region', { name: 'Camera details' })
    await expect(form.getByLabel('Model')).toHaveValue('Test Cam')
    await form.getByLabel('Pixel size (µm)').fill('2')
    await form.getByRole('button', { name: 'Save' }).click()
    await expect.poll(async () => scaleOf(card)).toBeCloseTo(before * (2 / 3.76), 1)
    expect(Math.abs((await scaleOf(card)) - before * (2 / 3.76))).toBeLessThan(0.02)
  })

  test('delete refused while used', async ({ page }) => {
    await seedOnce(page)
    await page.goto('/#gear')
    await addOwnCamera(page, '3.76')
    await addTestCamRig(page)
    const item = page.getByRole('region', { name: 'Your cameras and telescopes' }).getByRole('listitem', { name: 'Acme Test Cam' })
    await item.getByRole('button', { name: 'Delete' }).click()
    await expect(item).toContainText('Used by Test Cam on Ultra-Cat 76')
    await expect(item).toHaveCount(1)
  })

  test('built-in parts show read-only specs with the source link', async ({ page }) => {
    await seedOnce(page)
    await page.goto('/#gear')
    const card = await addUltraCatRig(page)
    await card.getByText('Specs').click()
    await expect(card.getByRole('link', { name: /Source/ }).first()).toHaveAttribute('href', /^https:/)
  })
})
