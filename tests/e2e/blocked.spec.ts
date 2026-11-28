import { test, expect } from './fixtures'

const HOSTS = [
  'https://alasky.cds.unistra.fr/hips-image-services/hips2fits?ra=1&dec=2',
  'https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2',
]

test.describe('Network blocking default', () => {
  test('hand-seeded pages and context.newPage() pages cannot reach the sky or forecast hosts', async ({ page, context }) => {
    await page.addInitScript(() => localStorage.setItem('asp:v1', '{not json'))
    await page.goto('./')
    const other = await context.newPage()
    await other.goto('./')
    for (const p of [page, other]) {
      for (const url of HOSTS) {
        const failed = await p.evaluate((u) => fetch(u, { mode: 'cors' }).then(() => false, () => true), url)
        expect(failed, url).toBe(true)
      }
    }
  })
})
