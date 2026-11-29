# Moonlit Ranking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Judge moonlight at every 5-minute step, so moon-washed time no longer counts as usable.
- Show each target's score out of 100.
- Let Tonight sort by score or by time.
- Explain the ranking in the app.

**Architecture:**
- One shared helper, `stepContrast`, gives a target's contrast at one step from the Moon at that step.
- `visibility()` uses it as one more usable-step condition. It returns per-step contrast and moonlit flags, so the planner's windows, hours, best window and contrast all come from one pass.
- `nightSeries()` uses the same helper, so the detail chart can shade moonlit time exactly as the planner sees it.
- The UI work (score, sort, explanations) only reads the plan.

**Tech Stack:** Svelte 5 runes, TypeScript strict, Vitest, Playwright, and the planner web worker. No new dependencies.

**Spec:** docs/superpowers/specs/2026-11-28-moonlit-ranking-design.md

## Global Constraints

- **A step is usable when** today's tests pass (altitude limits and the horizon or frame clearance) **and**, for a target with a known surface brightness, `stepContrast(...) <= settings.faintLimitMag`. Larger contrast means fainter than the sky.
- **Unknown surface brightness:** the Moon never affects usability, and the Moon factor rule is unchanged (only when contrast is unknown, the Moon is up in the best window, and it is more than 30% lit).
- **Rules that stay as they are:**
  - the filter is the one selected in the controls;
  - the best window is still the longest window;
  - the hours factor still uses total usable hours across all windows (R18);
  - the mapping from contrast to its factor is unchanged.
- **Entry contrast** is the mean of the per-step contrast over the usable steps of the best window.
- **Hidden-reason order:**
  1. no dark window, and never rises (as today);
  2. **too small**;
  3. horizon: never clears, or short gaps;
  4. moonlight.

  The moonlight cause is new: `HiddenCause` `'moonlit'`, with reason `'too-faint'`. It applies when the horizon alone would give a window of at least 30 minutes, the moonlit cut leaves none, and at least one horizon-usable step would pass the faint limit with the Moon ignored. Otherwise a contrast failure keeps cause `'too-faint'`.
- **Copy, exactly:**
  - the Tonight row score: ` · NN`, where NN is `Math.round(score * 100)`;
  - the detail heading: `Score NN / 100`;
  - the Moon row when contrast is known: `1.00 (counted in Contrast)`;
  - the hidden message for `'moonlit'`: `Hidden: washed out by the Moon whenever it's above your horizon`;
  - the sort control: `Sort:` followed by toggle buttons `score` and `time`;
  - the explanation disclosure summary: `How is this ranked?`;
  - the chart legend entry: `moonlit`.
- **Sorting by time:** by `best.start` ascending, with ties going to the higher score. Rank numbers follow the shown order. The Sky dome stays in score order.
- **New saved-state field:** `AppState.tonightSort: 'score' | 'time'`, defaulting to `'score'`. An import missing it, or with an invalid value, gives `'score'`. There is no version change.
- **Performance:** the full catalogue still plans in under 2 s (`tests/unit/regression.test.ts`, "runs the full catalog in under 2 s").
- **Regression verdicts:** any flipped verdict in `tests/unit/regression.test.ts` is resolved by a recorded change (a constant or an expectation), and its reason goes in the task report. It is never deleted silently.
- **Layout:** phone first, 390 px with no horizontal scroll. A Tonight row stays under 50 px tall at 1440 px (`tests/e2e/wide.spec.ts`).
- **Commands:** `npm test`, `npm run check` (0 errors), `npm run e2e` (builds first). e2e specs import `test`/`expect` from `tests/e2e/fixtures.ts`.

## Review Focus

1. **A night with the Moon down all the time we look**, or a new Moon. The windows, hours and best window are identical to what they would be with no moonlight test. → Task 1 unit `no Moon means no change`.
2. **A target with unknown surface brightness under a bright Moon.** It is not cut, and its Moon factor still applies. → Task 1 unit `unknown brightness is never cut by the Moon`.
3. **A target that is good before moonrise.** It keeps its pre-moonrise hours, and its best window ends at or after moonrise, not before dark. → Task 1 unit `dark hours before moonrise are kept`.
4. **The chart's moonlit shading against the planner's cut.** They agree step for step on the shared grid. → Task 2 unit `series moonlit flags match the planner`.
5. **Sorting by time across midnight.** Rows are ordered by epoch, not by clock text, so 23:00 comes before 01:00. → Task 3 e2e `time sort runs through midnight`.

---

### Task 1: Moonlight at every step in the planner

**Files:**
- Modify: `src/lib/plan/faintness.ts`. Add `stepContrast`.
- Modify: `src/lib/plan/visibility.ts`. Add the moon test and return per-step data.
- Modify: `src/lib/plan/night.ts`. Change the `evaluateTarget` order, the contrast mean and the `'moonlit'` cause.
- Modify: `src/lib/types.ts`. Add `'moonlit'` to `HiddenCause`.
- Test: `tests/unit/moonlight.test.ts` (new), and `tests/unit/regression.test.ts` and `tests/unit/visibility.test.ts` (keep green, with recorded changes only).

**Interfaces:**
- Produces:
  - `interface SkyEnv { baseSqm: number; filterKind: FilterKind; settings: Settings }`, exported from `faintness.ts`.
  - `stepContrast(t: Target, targetAlt: number, moon: { alt: number; illum: number; sepDeg: number }, env: SkyEnv): number | null`.
    - Returns `contrastMag(t, effectiveSky(moonlitSqm(env.baseSqm, moon.alt, moon.illum, targetAlt, moon.sepDeg), t.emission, env.filterKind, env.settings))`.
    - Returns null when `t.surfBr === null`.
  - `visibility(t: Target, ctx: NightContext, sky?: SkyEnv)`. It returns today's fields plus:
    - `contrast: Float32Array`: NaN where not computed, meaning the step isn't horizon-usable or the brightness is unknown;
    - `moonlit: Uint8Array`: 1 where the horizon is clear but the step fails the faint limit;
    - `horizonHasWindow: boolean`: whether the horizon test alone gives a run of at least 30 minutes.
    - When `sky` is omitted, behaviour is exactly today's.
  - `evaluateTarget` passes `{ baseSqm, filterKind, settings }` as `sky`. The entry's `contrastMag` is the mean of `contrast` over usable steps in `best`.

- [ ] **Step 1: Write the failing tests** in `tests/unit/moonlight.test.ts`. Use the London site and S50 gear from the existing unit fixtures, `buildContext` and `explainTarget`. Pick dates with a script and record each date's Moon facts in a test comment.
  - `stepContrast matches the old midpoint formula`: for given inputs it equals `contrastMag(t, effectiveSky(moonlitSqm(...)))`, and is null for `surfBr: null`.
  - `no Moon means no change`: on a night where the Moon is below the horizon for the whole dark window, `visibility(t, ctx, sky)` and `visibility(t, ctx)` give equal `windows`, `totalHours` and `best` for M33 (`NGC0598`), M42 and NGC 7000.
  - `dark hours before moonrise are kept`: on a night where the Moon (over 60% lit) rises mid-dark-window, pick M33 with no filter. Assert:
    - its first window starts exactly where it does without the moon test;
    - every `moonlit` step has Moon altitude above 0;
    - `totalHours` is smaller than without the test.
  - `moonlit-only target is hidden as moonlit`: on a full-Moon night, with no filter, a broadband target whose horizon window exists but whose every horizon-usable step fails only because of the Moon → verdict `{ kind: 'hidden', reason: 'too-faint', cause: 'moonlit' }`. Find the target with a script; M101 (`NGC5457`) is a candidate.
  - `unknown brightness is never cut by the Moon`: a target with `surfBr: null` on that full-Moon night has the same windows with and without `sky`, and its breakdown Moon factor is below 1 when it is close to the Moon.
  - `entry contrast is the mean over the best window`: for NGC 7000 with dual-band, `entry.contrastMag` equals the mean of `stepContrast` over the usable steps in `best`, recomputed in the test.
  - `too small wins over blocked`: a 0.2′ target that never clears the horizon is hidden as `'too-small'`.

- [ ] **Step 2: Run them and see them fail.**
  - Run: `npx vitest run tests/unit/moonlight.test.ts`
  - Expected: FAIL. `stepContrast` is missing, and `visibility` ignores the Moon.

- [ ] **Step 3: Implement** `stepContrast`, the `visibility` changes and the `evaluateTarget` changes, to the Interfaces and Global Constraints above.
  - Compute `stepContrast` only at steps that are already horizon-usable.
  - Use `ctx.moon[i]` with `sepDeg(p.ra, p.dec, moon.ra, moon.dec)`.

- [ ] **Step 4: Run the whole unit suite and calibrate.**
  - Run: `npm test`
  - Expected: the new tests pass. If a regression verdict flips, decide the smallest recorded change (a constant in `WEIGHTS`/`DEFAULT_SETTINGS`, or an expectation) that matches what an imager would expect. Put the before and after, and the reason, in the task report. "runs the full catalog in under 2 s" must still pass.

- [ ] **Step 5: Commit** with the message `Judge moonlight at every step in the planner`, after `npm run check` and `npm run e2e` both pass.

### Task 2: Detail screen: moonlit shading, score and honest rows

**Files:**
- Modify: `src/lib/plan/series.ts`. `nightSeries(site, gear, settings, date, target, sky?: { baseSqm: number; filterKind: FilterKind })` adds `moonlit: Uint8Array` and `moonIllumAt: Float32Array`, using `stepContrast` with the same horizon test as `visibility`.
- Modify: `src/ui/AltitudeChart.svelte`. Shade moonlit runs (`rect.moonlit`), and add a `moonlit` legend entry when any step is moonlit.
- Modify: `src/ui/TargetDetail.svelte`.
  - Pass `sky` to `nightSeries`.
  - Show `Score NN / 100` for entries.
  - Add the `'moonlit'` case to `hiddenText`.
- Modify: `src/ui/format.ts`. `factorRows(entry, moonNote: string)`:
  - The Moon row reads `1.00 (counted in Contrast)` when `contrastMag !== null`.
  - The Contrast row appends `; ${moonNote}`.
  - Add `moonNote(series: NightSeries, best: TimeWindow, timezone: string): string`, which returns one of:
    - `Moon down`;
    - `Moon NN% lit, up from HH:MM` (it rises inside `best`);
    - `Moon NN% lit, up until HH:MM` (up at `best.start` and sets inside it);
    - `Moon NN% lit, up all window`.
- Test: `tests/unit/series.test.ts`, `tests/unit/detail.test.ts` (extend), `tests/e2e/detail.spec.ts` (extend)

**Interfaces:**
- Consumes: Task 1's `stepContrast`, `SkyEnv`, `visibility(..., sky)` and the `'moonlit'` cause.

- [ ] **Step 1: Write the failing tests.**
  - Unit `series moonlit flags match the planner`: on Task 1's moonrise night, for M33 with no filter, `nightSeries(..., sky).moonlit[i]` equals `visibility(t, ctx, sky).moonlit[j]` for every grid time shared by both.
  - Unit `moonNote cases`: one test each for the four strings, built from small fabricated `NightSeries` objects.
  - Unit `factorRows says Contrast includes the Moon`: for an entry with known contrast, the Moon row is `1.00 (counted in Contrast)` and the Contrast row ends with the note.
  - e2e `the detail shows the score`: `/#target=NGC7000&date=2026-11-22` contains text matching `/^Score \d{1,3} \/ 100$/`.
  - e2e `moonlit time is shaded`: on Task 1's moonrise night, M33's detail with no filter selected has at least one `rect.moonlit`, and the legend contains `moonlit`.
  - e2e `a moonlit-only target says why`: Task 1's full-Moon target shows `Hidden: washed out by the Moon whenever it's above your horizon`.

- [ ] **Step 2: Run them and see them fail.**
  - Run: `npx vitest run tests/unit/series.test.ts tests/unit/detail.test.ts`, then `npm run build && npx playwright test tests/e2e/detail.spec.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement** the series, chart, detail and format changes.

- [ ] **Step 4: Run everything and see it pass.**
  - Run: `npm test && npm run check && npm run e2e`
  - Expected: all pass.

- [ ] **Step 5: Commit** with the message `Show moonlit time, the score and what each factor includes on the detail`.

### Task 3: Score on Tonight rows and the sort switch

**Files:**
- Modify: `src/lib/store/state.ts`. Add `tonightSort: 'score' | 'time'`, with its default and `parseState`.
- Modify: `src/ui/TargetRow.svelte`.
  - Append ` · <span class="score">NN</span>` to `.meta`.
  - Add a `data-best-start={entry.best.start}` attribute on the `li`.
- Modify: `src/ui/Tonight.svelte`.
  - Add the sort control above the list.
  - Add a derived sorted list (score: plan order; time: by `best.start`, then score).
  - Rank numbers follow the shown order, and paging is unchanged.
- Test: `tests/unit/state.test.ts`, `tests/e2e/tonight.spec.ts` or a new `tests/e2e/sort.spec.ts`

**Interfaces:**
- Consumes: `PlanEntry.score` and `best` (unchanged shape).
- Produces: `AppState.tonightSort`.

- [ ] **Step 1: Write the failing tests.**
  - Unit `tonightSort defaults to score and survives a round trip`: `defaultState().tonightSort === 'score'`. Importing without the field gives `'score'`, `'time'` round-trips, and `'bogus'` gives `'score'`.
  - e2e `rows show their score`: the first 5 rows each match `/ · \d{1,3}$/` on their meta text, and the numbers don't increase down the list.
  - e2e `time sort runs through midnight`:
    - on `/?date=2026-11-22`, click `time`;
    - the `data-best-start` values of the first 30 rows are non-decreasing;
    - rank numbers read `1.`, `2.`, `3.`, …;
    - after a reload, `time` is still selected.
  - e2e `the Sky dome ignores the sort`: the first labelled dome target is the same before and after switching to `time`.

- [ ] **Step 2: Run them and see them fail.**
  - Run: `npx vitest run tests/unit/state.test.ts`, then `npm run build && npx playwright test tests/e2e/sort.spec.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement** the state field, the row score and the sort control.

- [ ] **Step 4: Run everything and see it pass.**
  - Run: `npm test && npm run check && npm run e2e`
  - Expected: all pass, including `wide.spec.ts`.

- [ ] **Step 5: Commit** with the message `Show the score on Tonight and sort by score or time`.

### Task 4: Explaining the ranking

**Files:**
- Create: `src/lib/plan/rankingHelp.ts`. Add `rankingHelp(settings: Settings): { title: string; paragraphs: string[] }`. Its numbers are built from `WEIGHTS` and `settings`, never typed in by hand.
- Create: `src/ui/RankingHelp.svelte`. A `<details>` with `<summary>How is this ranked?</summary>`, rendering `rankingHelp(appState.settings)`.
- Modify: `src/ui/Tonight.svelte`. Place `RankingHelp` above the list.
- Modify: `src/ui/Settings.svelte`. Add a hint line (`<span class="hint">`) under each threshold. Each hint says what the threshold does and includes its default from `DEFAULT_SETTINGS`.
- Test: `tests/unit/rankingHelp.test.ts` (new), `tests/e2e/settings.spec.ts` or `tests/e2e/smoke.spec.ts` (extend)

**Interfaces:**
- Consumes: `WEIGHTS` (`score.ts`), `DEFAULT_SETTINGS` (`brightness.ts`), and Task 1's behaviour, which it describes.

- [ ] **Step 1: Write the failing tests.**
  - Unit `rankingHelp is built from the constants`. The joined paragraphs contain:
    - `${WEIGHTS.hoursFull} h`;
    - `${WEIGHTS.altitudeFullDeg}°`;
    - `${settings.faintLimitMag}`;
    - the words `multiplied`, `Moon` and `filter`.
    
    Changing `settings.faintLimitMag` to 3.5 changes the text.
  - Unit `rankingHelp covers all five factors and sky brightness`: it mentions `Hours`, `Altitude`, `Fit`, `Contrast`, `Moon`, `Bortle` and `twice`.
  - e2e `Tonight explains the ranking`: `summary` with the text `How is this ranked?` is visible. Clicking it reveals text containing `multiplied`.
  - e2e `Settings explains each threshold`: each of the seven threshold controls has a visible hint (7 `.hint` lines in the Thresholds card).

- [ ] **Step 2: Run them and see them fail.**
  - Run: `npx vitest run tests/unit/rankingHelp.test.ts`, then `npm run build && npx playwright test tests/e2e/smoke.spec.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement** `rankingHelp`, `RankingHelp.svelte` and the Settings hints. The content follows the spec's Explanations section.

- [ ] **Step 4: Run everything and see it pass.**
  - Run: `npm test && npm run check && npm run e2e`
  - Expected: all pass.

- [ ] **Step 5: Commit** with the message `Explain the ranking and each Settings threshold in the app`.
