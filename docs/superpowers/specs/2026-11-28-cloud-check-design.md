# Cloud check — design

This is Plan 3, part 3 of 3: the last part, after the target detail (merged at 0b1732f) and the sky dome (merged at f850dad).

It amends the main design (docs/superpowers/specs/2026-11-22-astro-session-planner-design.md):
- goal 8, "Weather cross-check";
- §7.7, the Tonight sketch's "Cloud" and "Next nights" lines;
- §7.8, "Weather".

It cuts both of those down to what is below.

## Intent

The owner uses Astrospheric for the full forecast: cloud layers, seeing, transparency and the next few nights. This app should not copy it.

What the owner wants here, in their own words, is "a quick cloud check for tonight's target windows". When they read the Tonight list, they want to see straight away whether each target's own window looks cloudy, without switching apps and matching times by hand.

## Goals

- **Each Tonight row carries a cloud figure for that row's window**, for example `☁ 15%`. The owner chose this over a single strip for the night (they would have to line it up themselves) and over a per-row mini strip (too cramped at 390 px).
  - The window is the one the row already shows, `entry.best`.
  - The figure is the average of the forecast's hourly total cloud cover over that window, weighted by how much of each hour falls inside it.
- **A row whose window is mostly cloudy is dimmed slightly.** Its rank and position do not change.
- **The target detail screen** gets an hourly cloud band under the altitude chart, so the owner can see whether a window clears late or clouds over early.
- **A line above the list shows how old the forecast is**, for example "Cloud forecast as of 14:20", in the site's time zone. When there is no figure, the same line explains why (below).

## Non-goals

These were dropped from the main design because Astrospheric already covers them:
- low, mid and high cloud layers;
- humidity and dew point;
- wind and the 250 hPa jet-stream "seeing proxy";
- the "next nights" strip;
- any seeing source, including 7Timer.

Also out of scope:
- Cloud on the Sky dome. It could come later.
- Cloud changing the ranking, the order, or what is hidden. Weather never changes the ranking (main design §7.8).

## Anti-goals

- **Weather must never slow down or break the list.** A slow, failed or missing forecast leaves Tonight exactly as it is today, with no figures and one short explanatory line.
- **No silently stale data.** A figure is never shown without the age of the forecast it came from being visible.
- **No more location than needed is sent.** The request carries only the site's latitude and longitude rounded to 2 decimals, about 1 km, as the README already promises. Nothing else about the site, gear or targets is sent.

## Approaches considered (owner picked A)

- **A. A separate weather store, kept apart from the planner** *(chosen)*. A small store fetches and caches the hourly cloud for the selected site. Rows and the detail screen read from it. Weather cannot block, slow or change the ranking, and the store knows when it fetched, so it can show the forecast's age honestly.
- **B. Fetch inside the planner and attach cloud to the plan.** Rejected: every forecast refresh would recompute the plan, and a slow or failed request would sit in the path of the ranking.
- **C. Let the offline cache (Workbox runtime caching) store Open-Meteo responses.** Rejected: it can't easily tell the app when it fetched. Offline, it would serve an old forecast with no age shown.

## Design

### Source

- **Open-Meteo forecast API.** It needs no key, sends `Access-Control-Allow-Origin: *`, and this was verified in the main design.
- **What is requested:** hourly `cloud_cover` only, for the site's lat/lon rounded to 2 decimals.
  - Times are requested as Unix seconds in UTC, so there is no time zone parsing.
  - The range covers yesterday through the next few days (`past_days=1` plus a short `forecast_days`), so a night that began yesterday evening is still covered after midnight.
- **Fetched with plain `fetch`** from the main thread. There are no new dependencies.

### When it fetches

- Automatically while Tonight is open, the page is visible and the browser is online. This is the designer's call and the owner can overrule it, for example in favour of a tap to fetch.
- When the selected site changes.
- When the cached forecast for this site is more than an hour old. That is checked on opening, on returning to the page, and on coming back online.
- At most one request at a time per site. A failed request is not retried in a tight loop: it waits for the next trigger.

### Cache

- Stored in the browser's local storage, keyed by the rounded lat/lon. It holds the fetch time and the hourly series.
- Only the latest forecast per rounded location is kept.
- Reading or writing storage must not throw, matching the existing guard in `state.svelte.ts`.
- Offline, the cached forecast is still used and its age is shown.

### Row figure

- A row gets a figure only when the forecast's hours fully cover `entry.best`. Otherwise it shows nothing.
- Shown as `☁ NN%`, rounded to the nearest 5%, at the end of the meta line, in the dim text colour.
- At or above the "mostly cloudy" threshold, the whole row is dimmed. The threshold is the builder's call, about 70%, and it lives in one constant.

### Status line

The line sits above the list. It reads one of:
- "Cloud forecast as of HH:MM". If the forecast is older than 6 hours, it adds how old it is.
- "Cloud forecast not available offline", when nothing is cached.
- "Cloud forecast not available for this date", when the chosen night is outside the forecast range (a past night, or one more than a few days ahead).
- "Cloud forecast unavailable", when a fetch failed and nothing usable is cached.

### Detail screen

- A thin band under the altitude chart's time axis, one cell per forecast hour.
- Each cell is shaded by cloud cover: darker means cloudier. The exact colours are the builder's call, within the theme tokens.
- It is labelled "Cloud", and has a text alternative giving the window's average.
- It uses the same x-axis as the chart. It is not drawn when there is no forecast.

### Settings

- One switch: "Cloud forecast" (on by default). The designer added this so the owner can stop the app sending any location.
- When it is off, no request is made, the cache is not read, and no figures or lines are shown.

## Constraints

- Svelte 5 runes, TypeScript strict, and the existing dark-theme tokens.
- Phone first: 390 px with no horizontal scroll. The row figure must not push a phone row onto an extra line beyond what the meta line already wraps to.
- Tests never touch the real network. Unit tests feed the averaging and coverage logic fixed hourly arrays. Browser tests route the Open-Meteo URL to a fixture, and also test a failed request and offline.
- The existing offline behaviour and all existing tests stay green.

## Calls made after the builder check (designer's calls; the owner can overrule)

1. **Which hour a value covers.** Each hourly value counts for the hour that starts at its timestamp. Either reading would move a figure by a few percent at most.
2. **Switch turned off.** The cached forecast is left in place but not read, so turning the switch back on shows the old forecast with its age until a new one arrives.
3. **Rows outside the forecast.** A row whose window the forecast doesn't fully cover shows no figure. The status line keeps its normal "as of" text as long as at least one row is covered.
4. **Where the switch lives.** In the existing Settings screen.

## Left to the builder

- How the store is shaped, and how Tonight and TargetDetail read it.
- The forecast range (`forecast_days`), within "covers tonight and the next few nights".
- The exact dimming threshold, the band colours and the dimming style.
- The README's privacy paragraph, updated to say weather is now live and how to turn it off.
