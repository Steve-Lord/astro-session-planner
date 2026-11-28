# Cloud Check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the forecast total cloud cover over each Tonight row's window, an hourly cloud band on the target detail, and a status line giving the forecast's age. Weather never changes the ranking.

**Architecture:**
- A pure module `src/lib/weather/cloud.ts` does all the logic: the URL, parsing, the cache, the window average and the status text.
- A runes store `src/lib/store/weather.svelte.ts` fetches and caches the hourly `cloud_cover` from Open-Meteo for the selected site. It runs from `App.svelte`, alongside `startNight()`.
- Tonight, TargetRow, TargetDetail and Settings only read the store. The planner and its worker are untouched.

**Tech Stack:** Svelte 5 runes, TypeScript strict, Vite PWA, Vitest, Playwright. No new dependencies.

**Spec:** docs/superpowers/specs/2026-11-28-cloud-check-design.md

## Global Constraints

- **Request:**
  - `https://api.open-meteo.com/v1/forecast` with `hourly=cloud_cover`, `timeformat=unixtime`, `timezone=GMT`, `past_days=1` and `forecast_days=4`.
  - `latitude` and `longitude` are rounded to 2 decimals and written with `toFixed(2)`.
  - Nothing else about the site, gear or targets is sent.
- **Weather never changes the ranking, the order or what is hidden.** A slow, failed or missing forecast leaves Tonight as it is today, plus at most one status line.
- **No figure is ever shown without the forecast's age being visible** on the same screen.
- **An hourly value covers `[t, t + 1 h)`** (spec call 1).
- **Row figure:**
  - Text is exactly `☁ NN%`, with NN rounded to the nearest 5.
  - It is shown only when the forecast's hours fully cover `entry.best`.
  - At or above `MOSTLY_CLOUDY = 70`, the row is dimmed.
- **Status line copy, exactly:**
  - `Cloud forecast as of HH:MM`, in the site's time zone.
  - When the forecast is older than 6 h, ` (N h old)` is appended.
  - `Cloud forecast not available offline`
  - `Cloud forecast not available for this date`
  - `Cloud forecast unavailable`
- **Refreshing:** a refresh happens when the cached forecast is older than 1 h. Only one request is in flight at a time, and there are no retry loops.
- **Storage access never throws.** Use the same guard as `state.svelte.ts`.
- **Settings:** a switch labelled `Cloud forecast`, on by default.
  - When off, no request is made, the cache is not read, and no figures, band or status line are shown.
  - The cache is left in place (spec call 2).
- **Layout:** phone first, 390 px with no horizontal scroll. At ≥1000 px, a Tonight row stays under 50 px tall.
- **Tests never reach the real network.**

## Review Focus

1. **Switching site while a fetch is in flight.** The first site's forecast must not be shown for the second. → Task 2 e2e `a forecast for the previous site is never shown`.
2. **Switching the forecast off while a fetch is in flight.** The late result must not appear. → Task 2 e2e `turning the switch off hides everything, even a late answer`.
3. **A night only partly covered by the forecast** (its last evening). Covered rows show a figure, the rest show none, and the line still says "as of". → Task 1 unit `windowCloud is null when the window runs past the last hour` and Task 3 e2e `rows past the end of the forecast show no figure`.
4. **Storage full or blocked when saving the cache.** The figures still show from memory and nothing throws. → Task 1 unit `saveCached swallows a throwing storage`.
5. **Open-Meteo returning nulls or a malformed body.** This is treated like a failed request: "Cloud forecast unavailable", with no `NaN%`. → Task 1 unit `parseForecast rejects a malformed body` and `windowCloud is null across a null hour`.

---

### Task 1: Pure cloud module

**Files:**
- Create: `src/lib/weather/cloud.ts`
- Test: `tests/unit/cloud.test.ts`

**Interfaces:**
- Produces:
  - `interface CloudForecast { fetchedAt: number; lat: number; lon: number; times: number[]; cover: (number | null)[] }`
    - `times` are epoch ms of each hour's start.
    - `cover` is 0–100 or null.
    - `lat` and `lon` are already rounded.
  - `const MOSTLY_CLOUDY = 70`, `STALE_MS = 3_600_000`, `OLD_MS = 6 * 3_600_000`, `HOUR_MS = 3_600_000`
  - `roundCoord(x: number): number`, which rounds to 2 decimals.
  - `forecastUrl(lat: number, lon: number): string`, which rounds its inputs itself.
  - `parseForecast(json: unknown, fetchedAt: number, lat: number, lon: number): CloudForecast`
    - It throws `Error` when `hourly.time` and `hourly.cloud_cover` are missing, are not arrays, or differ in length.
    - It throws when a time is not a finite number.
    - Seconds are converted to ms. A non-finite cover becomes null.
  - `windowCloud(f: CloudForecast, w: TimeWindow): number | null`
    - Returns the overlap-weighted mean of the hours touching `w`.
    - Returns null when `w` starts before `times[0]`, ends after the last `times[i] + HOUR_MS`, has zero length, or touches a null hour.
  - `cloudText(pct: number): string`, which returns `☁ NN%` with NN rounded to the nearest 5.
  - `cacheKey(lat: number, lon: number): string`, which returns `asp:cloud:${lat.toFixed(2)},${lon.toFixed(2)}` from rounded coordinates.
  - `loadCached(storage: Storage | null, lat: number, lon: number): CloudForecast | null`
    - Returns null on a missing entry, bad JSON, a failed shape check or a throwing storage.
  - `saveCached(storage: Storage | null, f: CloudForecast): void`, which never throws.
  - `cloudStatus(s: { forecast: CloudForecast | null; failed: boolean; online: boolean; night: TimeWindow | null; now: number; timezone: string }): string | null`
    - With a forecast and `night` present:
      - returns the "for this date" text when the forecast does not overlap `night` at all;
      - otherwise returns `as of`, plus ` (N h old)` when `now - fetchedAt > OLD_MS`, with N rounded down to whole hours.
    - With a forecast and `night` null: returns null.
    - With no forecast:
      - `!online` → offline text;
      - `failed` → unavailable text;
      - otherwise null (still loading).

- [ ] **Step 1: Write the failing tests** in `tests/unit/cloud.test.ts`
  - **Shared fixture:** `f` has `times` at 00:00, 01:00, 02:00 and 03:00 UTC on 2026-11-22, with `cover = [10, 20, 30, 40]`.
  - `windowCloud weights partial hours`: 00:30–02:30 → `20`.
  - `windowCloud of exactly one hour`: 01:00–02:00 → `20`.
  - `windowCloud is null when the window runs past the last hour`: 03:30–04:30 → `null`, but 03:00–04:00 → `40`.
  - `windowCloud is null before the first hour`: 23:30 the day before to 00:30 → `null`.
  - `windowCloud is null across a null hour`: with `cover[1] = null`, 00:30–01:30 → `null`.
  - `cloudText rounds to 5`:
    - `12.4` → `'☁ 10%'`
    - `12.5` → `'☁ 15%'`
    - `0` → `'☁ 0%'`
    - `100` → `'☁ 100%'`
  - `forecastUrl rounds and pins the query`: `forecastUrl(51.5049, -0.1276)` contains `latitude=51.50`, `longitude=-0.13`, `hourly=cloud_cover`, `timeformat=unixtime`, `timezone=GMT`, `past_days=1` and `forecast_days=4`, and starts with `https://api.open-meteo.com/v1/forecast?`.
  - `parseForecast converts seconds and nulls`: `{hourly:{time:[1763769600], cloud_cover:[null]}}` → `times [1763769600000]`, `cover [null]`.
  - `parseForecast rejects a malformed body`: `{}`, mismatched lengths, and `time: ['x']` each throw.
  - `loadCached/saveCached round-trip`: uses an in-memory Storage stub, keyed by `cacheKey`.
  - `saveCached swallows a throwing storage`: `setItem` throws, and the call does not throw.
  - `loadCached returns null on bad JSON or a throwing storage`.
  - `cloudStatus cases`, each one asserting the exact copy from Global Constraints:
    - fresh: `Cloud forecast as of 14:20` for `timezone 'Europe/London'` and `fetchedAt` 14:20Z on 2026-11-22;
    - 8 h old: `… (8 h old)`;
    - night outside the forecast: "for this date";
    - no forecast and offline;
    - no forecast and failed;
    - no forecast, online and not failed → `null`.

- [ ] **Step 2: Run and see it fail**
  - Run: `npx vitest run tests/unit/cloud.test.ts`
  - Expected: FAIL. The module isn't found.

- [ ] **Step 3: Implement `src/lib/weather/cloud.ts`** to the Interfaces above. `cloudStatus` formats the time with `formatLocal` from `src/lib/astro/time`.

- [ ] **Step 4: Run and see it pass**
  - Run: `npx vitest run tests/unit/cloud.test.ts && npx svelte-check --fail-on-warnings`
  - Expected: all pass, 0 errors.

- [ ] **Step 5: Commit** with the message `Add the cloud forecast module`.

### Task 2: Weather store, the switch, and test isolation

**Files:**
- Create: `src/lib/store/weather.svelte.ts`
- Modify:
  - `src/lib/store/state.ts`: add `cloudForecast: boolean` to `AppState`. It defaults to `true`. `parseState` sets it to `raw.cloudForecast !== false`.
  - `src/App.svelte`: start and stop the store in the same `onMount` as `startNight()`.
  - `src/ui/Settings.svelte`: add a `Cloud forecast` card with a checkbox bound to `appState.cloudForecast`, and the hint "Sends the site's position, rounded to about 1 km, to Open-Meteo for an hourly cloud forecast."
  - `README.md`: the Privacy paragraph now says weather is live, what is sent, and that the Settings switch turns it off.
  - `tests/e2e/seed.ts`: `seedStorage` also registers `page.route('https://api.open-meteo.com/**', (r) => r.abort())` as a default, so no test reaches the network.
  - `tests/e2e/seed.ts` also exports:
    - `forecastFixture(startIso: string, hours: number, cover: number | ((i: number) => number)): object`, in the Open-Meteo response shape;
    - `routeForecast(page, body, opts?: { delayMs?: number }): Promise<string[]>`. It registers a later route (Playwright prefers the most recent) and returns a live array of the request URLs it served.
- Test: `tests/unit/state.test.ts`, `tests/e2e/cloud.spec.ts` (new)

**Interfaces:**
- Consumes: Task 1's `forecastUrl`, `parseForecast`, `loadCached`, `saveCached`, `roundCoord`, `STALE_MS` and `CloudForecast`.
- Produces:
  - `export const weather: { forecast: CloudForecast | null; failed: boolean; online: boolean }`, a `$state` object.
    - `forecast` is only ever the forecast for the currently selected site's rounded lat/lon, and only while `appState.cloudForecast` is true. Otherwise it is null.
  - `export function startWeather(): () => void`. This is an `$effect.root`.
    - It re-evaluates on: the selected site's lat/lon, `appState.cloudForecast`, `visibilitychange`, `online` and `offline`.
    - Whenever any of those change, it first loads the cache for the current location into `weather.forecast`, then fetches when `online && visible && (no forecast || now - fetchedAt > STALE_MS)`.
    - Each fetch captures the rounded lat/lon and the switch state at its start. When it resolves, the result is dropped unless those still match.
    - A failure sets `failed = true` (cleared on the next success or site change). A body `parseForecast` rejects counts as a failure.
    - At most one request is in flight per location.
    - `online` mirrors `navigator.onLine`.
- Ruling carried from planning: the spec says "while Tonight is open". Tonight is the home tab and stays mounted, so the store runs app-wide while the page is visible. Cost if wrong: a fetch is made while the user sits on Sites or Settings.

- [ ] **Step 1: Write the failing tests**
  - Unit test `cloudForecast defaults on and survives a round trip`:
    - `defaultState().cloudForecast === true`;
    - importing a backup without the field gives `true`;
    - importing one with `false` gives `false`.
  - In `tests/e2e/cloud.spec.ts`:
    - `asks Open-Meteo once with rounded coordinates`:
      - seeded London (51.5, −0.13), `routeForecast` with a fixture;
      - go to `/?date=2026-11-22`, and wait for `ol.entries > li`;
      - expect exactly 1 URL, containing `latitude=51.50&longitude=-0.13`;
      - reload; still no new request, because the cache is under 1 h old.
    - `the switch turns the forecast off and sends nothing`:
      - turn off `Cloud forecast` in `#settings`, then reload `#tonight`;
      - the URL list has no new entry, and no text matching `/Cloud forecast/` is in `main` on Tonight.
    - `turning the switch off hides everything, even a late answer`:
      - `routeForecast` with `delayMs: 1500`;
      - turn the switch off before the answer arrives, wait 2 s;
      - no `☁` text appears on Tonight.
    - `a forecast for the previous site is never shown`:
      - seed two sites (London and a second site at 40.0, −3.7, Europe/Madrid);
      - delay London's answer by 1500 ms; give Madrid's coordinates a fixture with cover 90 everywhere and London's cover 10;
      - switch to the second site before London answers;
      - after 2 s, every row figure reads `☁ 90%`.

- [ ] **Step 2: Run and see them fail**
  - Run: `npx vitest run tests/unit/state.test.ts && npx playwright test tests/e2e/cloud.spec.ts`
  - Expected: FAIL. The field is missing, and no request is made.
  - The row-figure assertions in the last two tests can only pass after Task 3. Mark those two `test.fixme` in this task, and Task 3 removes the `fixme`.

- [ ] **Step 3: Implement** the store, the state field, the App wiring, the Settings card, the README and the seed helpers, to the Interfaces above.

- [ ] **Step 4: Run and see them pass**
  - Run: `npm test && npx svelte-check --fail-on-warnings && npm run e2e`
  - Expected: everything passes, including all existing e2e tests. They now get an aborted forecast by default.

- [ ] **Step 5: Commit** with the message `Fetch and cache the cloud forecast, with a switch in Settings`.

### Task 3: Row figures and the status line on Tonight

**Files:**
- Modify:
  - `src/ui/TargetRow.svelte`:
    - new prop `cloud: number | null`;
    - when non-null, ` · <span class="cloud">{cloudText(cloud)}</span>` goes at the end of `.meta`;
    - the `li` gets `class:cloudy={cloud !== null && cloud >= MOSTLY_CLOUDY}`, styled `opacity: 0.55`.
  - `src/ui/Tonight.svelte`:
    - passes `cloud={weather.forecast ? windowCloud(weather.forecast, e.best) : null}`;
    - renders `<p class="cloud-status" role="status">` with `cloudStatus({... night: night.plan.darkWindow, now: Date.now(), timezone: site.timezone })` directly under `.summary`, when non-null and `appState.cloudForecast` is on.
- Test: `tests/e2e/cloud.spec.ts`

**Interfaces:**
- Consumes: Task 1's `windowCloud`, `cloudText`, `cloudStatus` and `MOSTLY_CLOUDY`, and Task 2's `weather`.

- [ ] **Step 1: Write the failing tests** in `tests/e2e/cloud.spec.ts`. Remove the two `fixme`s from Task 2, and add:
  - `each row shows the cloud over its own window`:
    - fixture from `2026-11-21T00:00Z`, 120 hours, cover `(i) => (i * 7) % 100`;
    - the first 5 rows each contain `/☁ \d{1,3}%/`;
    - the status line matches `/^Cloud forecast as of \d\d:\d\d$/`.
  - `a cloudy night dims rows but keeps the order`:
    - record the first 10 row names with the default aborted forecast;
    - reload with cover 90 everywhere;
    - same 10 names in the same order, and the first row has class `cloudy`.
  - `a failed request leaves the list as it was`:
    - default abort;
    - status `Cloud forecast unavailable`, and no `☁` anywhere.
  - `offline with nothing cached`:
    - init script defining `navigator.onLine` as `false`;
    - status `Cloud forecast not available offline`.
  - `offline with an old cached forecast shows its age`:
    - seed `asp:cloud:51.50,-0.13` with a fixture's parsed form and `fetchedAt = Date.now() - 8 h`;
    - offline;
    - row figures present, and the status ends `(8 h old)`.
  - `a date outside the forecast`: `?date=2026-12-20` with the 2026-11-21 fixture → status `Cloud forecast not available for this date`, and no `☁`.
  - `rows past the end of the forecast show no figure`:
    - the fixture ends at 2026-11-22T21:00Z;
    - at least one row has `☁` and at least one doesn't;
    - the status still starts `Cloud forecast as of`.
  - Phone: `no horizontal scroll at 390 px with figures` (`scrollWidth <= 390`).
  - The existing `tests/e2e/wide.spec.ts` row-height test keeps passing.

- [ ] **Step 2: Run and see them fail**
  - Run: `npx playwright test tests/e2e/cloud.spec.ts`
  - Expected: FAIL. There is no `☁` and no status line.

- [ ] **Step 3: Implement** the TargetRow and Tonight changes above.

- [ ] **Step 4: Run and see them pass**
  - Run: `npx svelte-check --fail-on-warnings && npm run e2e`
  - Expected: all pass.

- [ ] **Step 5: Commit** with the message `Show the cloud over each target's window on Tonight`.

### Task 4: Cloud band on the target detail

**Files:**
- Create: `src/ui/CloudBand.svelte`
  - Props: `{ forecast: CloudForecast; span: TimeWindow; best: TimeWindow | null }`.
  - An `<svg viewBox="0 0 {VB_W} 14" role="img" aria-label="Cloud">` with one `rect` per forecast hour overlapping `span`, x-placed with `xOf`/`spanBand` from `chartAxis.ts` so it lines up with the chart.
  - Fill opacity is proportional to cover (0 is transparent), in a theme grey. A null hour gets no rect.
  - A `<title>`, and a caption line below: `Cloud over the window: NN%` from `windowCloud(forecast, best)`, or `Cloud: no forecast for this window` when that is null or `best` is null.
- Modify: `src/ui/TargetDetail.svelte`. Render `<CloudBand>` directly after `<AltitudeChart>` when `appState.cloudForecast && weather.forecast` and the forecast overlaps `series.span`. Also add the `cloudStatus` line (same arguments as Tonight, with `night = series.span`) under the band, so the forecast's age is visible on this screen.
- Test: `tests/e2e/detail.spec.ts` (add tests)

**Interfaces:**
- Consumes: Task 1's `windowCloud`, `cloudText` and `cloudStatus`, Task 2's `weather`, and `series.span` from `nightSeries`.

- [ ] **Step 1: Write the failing tests** in `tests/e2e/detail.spec.ts`:
  - `the detail shows an hourly cloud band with the forecast's age`:
    - `routeForecast` with the 120 h fixture;
    - `/#target=NGC7000&date=2026-11-22`;
    - `getByRole('img', { name: 'Cloud' })` is visible and contains more than 8 `rect`;
    - text `/Cloud over the window: \d{1,3}%/` is visible;
    - text `/Cloud forecast as of/` is visible.
    - The band's left edge is within 2 px of the altitude chart's plot left edge, and both share the same width.
  - `no band without a forecast`: default abort → no `img` named `Cloud`.

- [ ] **Step 2: Run and see them fail**
  - Run: `npx playwright test tests/e2e/detail.spec.ts`
  - Expected: FAIL. There is no Cloud image.

- [ ] **Step 3: Implement** `CloudBand.svelte` and wire it into `TargetDetail.svelte`.

- [ ] **Step 4: Run and see them pass**
  - Run: `npm test && npx svelte-check --fail-on-warnings && npm run e2e`
  - Expected: all pass.

- [ ] **Step 5: Commit** with the message `Add the hourly cloud band to the target detail`.
