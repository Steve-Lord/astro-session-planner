# Moonlight through the night, visible scores and ranking explanations — design

## Intent

The owner looked at the Rosette's detail and couldn't tell how targets are ordered, what the Settings thresholds do, or why "Moon 1.00" appeared with a 72% Moon 36° away. Their questions, as they asked them:

- How are the targets ordered? What do the thresholds in Settings mean?
- Is the sky brightness just the Bortle scale, or does it include the Moon's phase and height?
- Some targets are up and useful before the Moon rises. Will that be taken into account?
- The list has no visible score. Knowing that one target is twice as viable as another would be useful.
- Targets should be sortable by time as well as by score, as a step towards sequencing a night.

How it works today:

- **Moonlight is sampled once,** at the middle of each target's best window, using the Krisciunas & Schaefer moonlight model (`moonlitSqm`). It is included in the Contrast factor only.
- **The Moon factor is 1** whenever the target's surface brightness is known. This avoids counting moonlight twice, but it reads as "the Moon doesn't matter".
- **The "usable" stretch ignores the Moon.** It depends only on the horizon, the frame, and the minimum and maximum altitude.
- **The score is never shown** on Tonight, and the list is always sorted by score.

## Goals

1. **Moonlight is judged at every 5-minute step** (the owner chose option 1). A step where the target clears the horizon but the moonlit sky makes it too faint no longer counts as usable. The windows, total hours, best window, chart shading and ranking all reflect this.
   - A target that is well placed before moonrise keeps those hours.
2. **Contrast is judged over the usable steps** of the best window, not at one midpoint sample.
3. **Each Tonight row shows its score out of 100,** for example `· 62`. Because the score is a product of factors, 62 against 31 means twice as good. The detail screen shows the same number above the factors.
4. **A sort switch on Tonight:** `Sort: score | time`. "Time" orders the rows by the start of each target's best window, which is now the moon-free stretch, as a running order for the night. The choice is remembered.
5. **The app explains itself:**
   - a "How is this ranked?" section on Tonight;
   - a one-line hint under each Settings field;
   - target detail rows that say what they include.
6. **The detail chart shows the time lost to moonlight** as its own shading: steps that clear the horizon but are washed out by the Moon. The owner can see a window cut short by moonrise.

## Non-goals

- Weighting moonlit time partially (option 2). The owner chose the hard cut.
- Twilight brightening, directional light domes, haze, or cloud in the score. Cloud stays a separate cross-check.
- Building a full night sequence that handles gaps and slews. Sorting by time is the first step towards it, not the scheduler.
- Changing how the Sky dome picks its targets. It still plots the top 30 by score, whatever Tonight's sort.

## Anti-goals

- **The chart and the ranking must never disagree.** The usable shading, the hours, the best window and the score all come from the same per-step pass.
- **The known-target checks must not regress silently.** The regression set in `tests/unit/regression.test.ts` keeps its verdicts:
  - NGC 7000, IC 1805 and NGC 281 recommended with dual-band under a half Moon;
  - M101 and NGC 2403 too faint under a bright Moon and fine on a new Moon;
  - M31, M33 and M42 in the top 20 on a new Moon;
  - and so on.
  
  Any threshold that has to move to keep them is a recorded decision, not a quiet tweak.
- **The full catalogue must still plan in under 2 s** (the existing regression check).
- **Explanations must match the code.** The help text describes the real factors, numbers and defaults, written from the constants rather than restated by hand where practical.

## Approaches considered

- **Per-step moonlight inside the planner's existing 5-minute pass** *(chosen; the only sensible way)*. `visibility()` already marks each step usable or not, and moonlight becomes one more condition.
  - The Moon's position per step is already in the night context (`ctx.moon`), shared by every target.
  - Per target, the moonlit sky is computed only at steps that already clear the horizon, and only for targets with a known surface brightness.
- **A separate pass after visibility.** Rejected: the chart's usable stretch and the ranking could then disagree.
- **Moonlight at the worst point of the window.** Rejected: it would treat a target that is excellent before moonrise as moonlit all night, the opposite of what the owner wants.
- **Weighting moonlit time partially** (option 2). The owner chose the hard cut, because it is easier to see and to trust.

## Design

### Usable steps

A step is usable when it is usable today (horizon, frame, altitude limits) **and**, for a target with a known surface brightness, its contrast at that step is no worse than the faint limit.

- **Contrast at a step:** the target's surface brightness minus the effective sky. The effective sky is `effectiveSky(moonlitSqm(baseSqm, moonAlt, moonIllum, targetAlt, sep), emission, filter, settings)`, using that step's Moon and target positions.
- **Targets with unknown surface brightness:** the Moon does not affect usability. Their Moon factor stays as today: the closest separation in the best window while the Moon is up.
- **Windows:** windows, the 30-minute minimum run, total hours and the best window are computed from these steps exactly as today.

### Hidden reasons

- **Too faint:** a target that would have a usable window without the Moon cut, but has none with it, is hidden as **too faint**. This covers both "too faint all night" and "only too faint because of the Moon".
- **Never clears:** a target that never clears the horizon at all keeps today's reasons.
- **The detail screen's hidden message** for a moonlit-only target says so, for example "Hidden: washed out by the Moon whenever it's above your horizon".

### Contrast and the Moon factor

- **Contrast factor:** uses the mean contrast over the usable steps of the best window. The detail screen shows that figure.
- **Moon factor:** unchanged in rule. It applies only when contrast is unknown and the Moon is above 30% lit.
- **Detail rows:**
  - When the Moon factor does not apply, the Moon row reads `1.00 (counted in Contrast)`.
  - The Contrast row adds what it includes, for example `0.74 (2.1 mag fainter than sky; Moon 72% lit, up from 21:10)`, or `(…; Moon down)`.

### Score shown

- **Score shown:** `Math.round(score × 100)`, at the end of each Tonight row's meta line, for example `· 62`.
- **Detail screen:** shows `Score 62 / 100` above the factor rows.
- **Hidden targets:** have no score.

### Sort switch

- **The control:** `Sort: score | time`, two toggle buttons above the list.
- **The order:**
  - "Score" is today's order.
  - "Time" orders by `best.start`, earliest first. Ties go to the higher score.
  - Rank numbers follow the shown order.
- **Remembered:** the choice is persisted with the app state, defaults to score, and survives reloads.
- **Unchanged:** paging ("Show more") works the same, and the Sky dome is unaffected.

### Moonlit shading on the detail chart

- **The shading:** steps that clear the horizon but fail the moonlight test get a distinct shading, called "moonlit" in the legend, alongside the existing "usable".
- **Shared data:** the detail chart's series must use the same per-step test as the planner, so the shading matches the ranking.

### Explanations

- **Tonight:** a `How is this ranked?` disclosure above the list. It explains the five factors, that the score is their product (so 60 is twice 30), how sky brightness is built (Bortle or SQM, moonlight per step with phase, height and separation, then the filter), and that moonlit time doesn't count as usable.
- **Settings:** each threshold gets a one-line hint saying what it does and its default.
  - Horizon clearance.
  - Faint limit.
  - Dual-band and narrowband gain.
  - Broadband filter penalty.
  - Too-small fill fraction.
  - Dark window Sun altitude.

## Constraints

- **Stack and theme:** Svelte 5 runes, TypeScript strict, and the existing theme tokens.
- **Phone first:** 390 px with no horizontal scroll. A Tonight row stays under 50 px tall at ≥1000 px wide (existing wide test).
- **Performance:** the planner still runs in its worker, and the full catalogue plans in under 2 s in the existing regression test.
- **Saved state:** old saved state and backups without the new sort field load with score sorting.
- **Tests:** the existing tests stay green, apart from deliberate, recorded changes to regression expectations.

## Calls made after the builder check (designer's calls; the owner can overrule)

1. **The faint limit is today's `Settings.faintLimitMag`,** with today's sign convention. A step fails when `contrast > faintLimitMag`, where larger contrast means fainter than the sky.
   - The plan includes a calibration step against the regression set.
   - If a verdict flips, the fix is a recorded change to a constant or an expectation, chosen to match what an imager would expect. Every such change is listed for the owner at the end. A flip is not a hard stop.
2. **The filter is the one selected in the controls,** as today. There is no per-target filter recommendation, so there is no circular dependency.
3. **The best window and the hours factor keep today's rules.**
   - The best window is chosen by the existing criterion in `visibility()`, now applied to the moon-trimmed windows.
   - The hours factor still uses total usable hours across all windows (ruling R18).
4. **The contrast-to-factor mapping is unchanged.** Moonlit targets can now show a better contrast figure, because their bad steps are excluded. But they lose hours, so the product still falls, and "twice the score" still means twice the product.
5. **Hidden reasons are checked in this order:** too small first (it's true every night), then the horizon, then moonlight.
6. **Saved state gets a defaulted field, with no schema version change,** following the pattern used for `cloudForecast`. Missing or invalid means score.
7. **On a 390 px phone the score may wrap with the rest of the meta line,** as the meta line already does. At ≥1000 px the existing rule that a row stays under 50 px holds.

## Left to the builder

- How `visibility()` takes the moonlight test: a per-target predicate, or contrast inputs passed in. It must stay shared by the planner and the detail series.
- The exact wording of the help text, within the content listed above.
- The colour of the moonlit shading, within the theme.
- Whether the Moon-up-from time in the Contrast row is the first moonrise within the window or the Moon state at the window's start.
