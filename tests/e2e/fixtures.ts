import { test as base } from '@playwright/test'

/** Hosts no test may reach. Blocked on the context, so every page and the service worker are covered. */
export const BLOCKED_HOSTS = ['https://api.open-meteo.com/**', 'https://alasky.cds.unistra.fr/**']

/** Use this `test` in every spec. Page-level routes (routeForecast, routeSkyImage) take precedence over these aborts. */
export const test = base.extend({
  context: async ({ context }, use) => {
    for (const host of BLOCKED_HOSTS) await context.route(host, (r) => r.abort())
    await use(context)
  },
})
export { expect } from '@playwright/test'
