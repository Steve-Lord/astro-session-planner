# Equipment Sets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the owner plan with any common rig: built-in and own cameras, telescopes and smart telescopes, combined into rigs that drive the planner.

**Architecture:**
- Saved state holds rigs plus the owner's own parts. Built-in parts are bundled TypeScript data.
- A pure resolver turns each rig into today's `Gear`, so the planner, the fit and the preview are unchanged.
- A small runes store exposes the resolved list and the selected `Gear` to every screen, replacing direct reads of `appState.gear`.
- Old saved state and backups, which have `gear[]` and no `rigs`, migrate on load.

**Tech Stack:** Svelte 5 runes, TypeScript strict, Vite, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-equipment-sets-design.md`

## Global Constraints

- **Stack and theme:** Svelte 5 runes, TypeScript strict, and the existing theme tokens only. No new dependencies.
- **Phone first:** 390 px with no horizontal scroll. At ≥1000 px the existing wide rules hold, and a Tonight row stays under 50 px tall.
- **The Seestar:**
  - The S50 Pro rig always exists, with id `seestar-s50-pro`, and can't be deleted.
  - It resolves to exactly `SEESTAR_S50_PRO` (deep-equal) on alt-az, and to `withMount(SEESTAR_S50_PRO, 'eq')` on equatorial.
- **Default mounts and limits:**
  - A camera and telescope rig defaults to `mount: 'eq'`, `minAltDeg: 15`.
  - A smart-telescope rig defaults to `mount: 'altaz'`, `minAltDeg: 15`.
  - `maxAltDeg` always comes from `MOUNT_MAX_ALT[mount]`.
- **Filter ids, names and kinds (exact):**
  - **Colour:** `none` "No filter" (`none`), `lp` "Light-pollution" (`broadband-lp`), `dual-band` "Dual-band (Hα/OIII)" (`dual-band`).
  - **Mono:** `lrgb` "L/RGB" (`none`), `narrowband` "Narrowband (Hα/OIII/SII)" (`narrowband`).
  - **Smart telescopes** offer only their own listed filters.
  - At least one filter stays ticked.
- **Factor:** a number from 0.3 to 1.5. Effective focal length is the native focal length times the factor.
- **Sensor size:** the published mm values win. Otherwise it is `pixels × pixelUm / 1000`.
- **Image scale:** `206.265 × pixelUm / effectiveFocalMm` ″/px, with no binning.
- **Sampling hint:**
  - below 0.8″/px reads "oversampled";
  - from 0.8 to 2.5″/px inclusive, "well sampled";
  - above 2.5″/px, "undersampled".
- **Form ranges:**
  - pixel size 1–20 µm;
  - focal length 50–4000 mm;
  - aperture 20–1000 mm;
  - resolution 100–20000 px per side;
  - sensor side 1–100 mm.
- **Ids:**
  - Own rigs and parts get `rig-${crypto.randomUUID()}`, `cam-…` or `scope-…`. They never change on edit, and are kept on import.
  - Built-in parts use fixed, readable kebab-case ids.
- **Saved data:**
  - No schema version change (stays `version: 1`).
  - The new fields are defaulted when missing.
  - `exportState` writes `rigs`, `cameras`, `telescopes` and `smartScopes`, and no `gear`.
- **Sources:** each built-in part has a `source` (an `https://` URL) and a `checked` date (`YYYY-MM-DD`). No invented figures: an entry that can't be confirmed is left out.
- **Tests:** nothing touches the real network, and the existing tests stay green. Any changed expectation is listed in the task report.

## Review Focus

1. **An old saved state with a Seestar on equatorial** (today's real owner data) must load with the mount, the limits and the selected filter unchanged. Task 2 pins this.
2. **Editing an own camera's pixel size** must change the resolved `Gear` of every rig that uses it, with no stale copy. Task 2 pins this through the store test, and Task 5 through e2e.
3. **Deleting the selected rig, or a rig whose part has disappeared,** must leave a valid selection: the Seestar, and its filter falls back as `parseState` does today. Tasks 2 and 4 pin this.
4. **A mono rig selected with a colour-only filter id saved** (for example `dual-band` after the rig's camera was changed to mono) must fall back to the rig's first filter, not plan with a filter the rig lacks. Task 2 pins this.
5. **A custom factor of 0.85** must show as "custom 0.85×", and the field of view must shrink by 1/0.85. Task 1 covers the maths, Task 4 the label.

---

### Task 1: Part types, filter menus and rig resolution

**Files:**
- Modify: `src/lib/types.ts`
- Create: `src/lib/gear/rig.ts`
- Modify: `src/lib/gear/fit.ts` (add `SEESTAR_S50_PRO_SPEC`; keep `SEESTAR_S50_PRO` exported and unchanged)
- Test: `tests/unit/rig.test.ts`

**Interfaces:**
- Produces, in `src/lib/types.ts`:
  ```ts
  export type SensorColour = 'colour' | 'mono';
  export interface PartSource { source: string; checked: string }   // https URL, YYYY-MM-DD
  export interface CameraSpec extends PartSource { id: string; maker: string; model: string; colour: SensorColour;
    pixelUm: number; pixelsW?: number; pixelsH?: number; sensorWmm?: number; sensorHmm?: number; builtIn: boolean }
  export interface Reducer { name: string; factor: number }
  export interface TelescopeSpec extends PartSource { id: string; maker: string; model: string; apertureMm: number;
    focalLengthMm: number; reducers: Reducer[]; builtIn: boolean }
  export interface SmartScopeSpec extends PartSource { id: string; maker: string; model: string; focalLengthMm: number;
    sensorWmm: number; sensorHmm: number; pixelUm: number; colour: SensorColour; filters: Filter[]; builtIn: boolean }
  export type RigParts = { kind: 'smart'; smartId: string }
    | { kind: 'camera'; cameraId: string; telescopeId: string; factor: number };
  export interface Rig { id: string; name: string; parts: RigParts; mount: 'altaz' | 'eq'; minAltDeg: number;
    filterIds: string[]; builtIn: boolean }
  export interface PartLists { cameras: CameraSpec[]; telescopes: TelescopeSpec[]; smartScopes: SmartScopeSpec[] }
  ```
- Produces, in `src/lib/gear/rig.ts`:
  - `COLOUR_FILTERS: Filter[]` and `MONO_FILTERS: Filter[]`, with the exact ids, names and kinds from Global Constraints.
  - `availableFilters(rig: Rig, parts: PartLists): Filter[]`. This is the menu: the smart telescope's own filters, or the colour or mono menu.
  - `sensorMm(c: CameraSpec): { w: number; h: number } | null`. Published values win; it returns null when neither form is complete.
  - `resolveRig(rig: Rig, parts: PartLists): Gear | null`. It returns null when a part id is missing or the sensor is unknown.
    - It sets `id`, `name` and `builtIn` from the rig, and `maxAltDeg` from `MOUNT_MAX_ALT[rig.mount]`.
    - `filters` is `availableFilters` restricted to `rig.filterIds`, in menu order.
  - `imageScaleArcsec(g: Gear): number`.
  - `samplingHint(arcsecPerPx: number): 'oversampled' | 'well sampled' | 'undersampled'`.
  - `factorLabel(factor: number, t: TelescopeSpec): string` returns `"none"` for 1, the reducer's name when one matches to 3 decimals, and otherwise `"custom 0.85×"` (2 decimals, trailing zeros dropped).
  - `defaultRigName(c: CameraSpec, t: TelescopeSpec): string` returns `"<c.model> on <t.model>"`.
  - `partName(p: { maker: string; model: string }): string` returns `"<maker> <model>"`.
  - `SEESTAR_RIG: Rig`, with id `seestar-s50-pro`, name `Seestar S50 Pro`, smart parts `seestar-s50-pro`, `altaz`, 15, `['none','dual-band']`, and builtIn.
- Produces, in `src/lib/gear/fit.ts`: `SEESTAR_S50_PRO_SPEC: SmartScopeSpec`, built from today's `SEESTAR_S50_PRO` values, with `colour: 'colour'`, the same two filters, and the maker's page as its source.

- [ ] **Step 1: Write the failing tests** in `tests/unit/rig.test.ts`:
  - `resolves the Seestar rig to exactly today's Gear`: `resolveRig(SEESTAR_RIG, {cameras:[],telescopes:[],smartScopes:[SEESTAR_S50_PRO_SPEC]})` toEqual `SEESTAR_S50_PRO`. With `mount:'eq'` it toEqual `withMount(SEESTAR_S50_PRO,'eq')`.
  - `camera rig uses pixels × size when no published size`: a camera with 6248×4176 px at 3.76 µm and no mm values, on a telescope of 400 mm with factor 1. The result has `sensorWmm` ≈ 23.49 (toBeCloseTo, 2), `sensorHmm` ≈ 15.70, `focalLengthMm` 400 and `maxAltDeg` 90 on `eq`.
  - `published sensor size wins`: the same camera with `sensorWmm: 23.5, sensorHmm: 15.7` gives exactly 23.5 and 15.7.
  - `factor scales focal length and shrinks the field`: factor 0.85 gives `focalLengthMm` 340. `fovArcmin` long at 0.85 equals the factor-1 value / 0.85 within 1%.
  - `missing part resolves to null`: an unknown `telescopeId` gives null. A camera with only `pixelsW` and no mm values gives null.
  - `filters follow the camera colour and the ticked ids`:
    - colour with `['dual-band','none']` → ids `['none','dual-band']`;
    - mono with `['narrowband']` → `[{id:'narrowband',name:'Narrowband (Hα/OIII/SII)',kind:'narrowband'}]`;
    - mono with `['dual-band']` → `[]`.
  - `image scale and sampling`: the Seestar gives 2.30 (toBeCloseTo, 2) and `'well sampled'`. `samplingHint(0.79)` is `'oversampled'`, `samplingHint(0.8)` and `samplingHint(2.5)` are `'well sampled'`, and `samplingHint(2.51)` is `'undersampled'`.
  - `factor labels`: for a telescope with reducer `{name:'0.8× reducer',factor:0.8}`:
    - 1 → `'none'`;
    - 0.8 → `'0.8× reducer'`;
    - 0.85 → `'custom 0.85×'`;
    - 0.7 → `'custom 0.7×'`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/rig.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the types, `rig.ts` and `SEESTAR_S50_PRO_SPEC` as listed in Interfaces.
- [ ] **Step 4: Run** `npx vitest run tests/unit/rig.test.ts && npm run check`. Expected: PASS, 0 errors.
- [ ] **Step 5: Commit** with the message "Add part types and rig resolution".

### Task 2: Saved state for rigs, migration and the resolved-gear store

**Files:**
- Modify: `src/lib/store/state.ts` (AppState, defaultState, parseState, validation)
- Create: `src/lib/store/gear.svelte.ts`
- Create: `src/lib/gear/parts.ts` (built-in lists, merged with own parts). In this task the built-in lists hold only `SEESTAR_S50_PRO_SPEC`; Task 3 fills them.
- Modify every reader of `appState.gear`:
  - `src/lib/store/night.svelte.ts`;
  - `src/ui/NightControls.svelte`, `Tonight.svelte`, `SkyView.svelte` and `GearView.svelte`. GearView's Mount switch writes `rig.mount`; its card stays as today until Task 4.
- Test: `tests/unit/state.test.ts` (update), `tests/unit/gearStore.test.ts` (new)

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:
  - **AppState:** loses `gear` and gains `rigs: Rig[]`, `cameras: CameraSpec[]`, `telescopes: TelescopeSpec[]` and `smartScopes: SmartScopeSpec[]`. The last three hold own parts only, with `builtIn: false`.
  - **In `parts.ts`:**
    - `BUILTIN_CAMERAS: CameraSpec[]`, `BUILTIN_TELESCOPES: TelescopeSpec[]`, `BUILTIN_SMART: SmartScopeSpec[]`;
    - `allParts(s: Pick<AppState,'cameras'|'telescopes'|'smartScopes'>): PartLists`, which lists built-in entries first.
  - **In `state.ts`:**
    - `resolveAll(s: AppState): Gear[]` returns the rigs that resolve, in rig order;
    - `selectedGear(s: AppState): Gear` returns the selected resolved rig, or else the Seestar.
  - **In `gear.svelte.ts`:** `gearState`, a `$derived`-backed object `{ readonly list: Gear[]; readonly selected: Gear }` that every screen reads. Also `findGear(id: string): Gear | undefined`.
- **Migration in `parseState`:**
  - When `raw.rigs` is an array, it is validated and used, and any `raw.gear` is ignored.
  - Otherwise each old `raw.gear` entry is validated as today (`checkGear`) and converted:
    - The `seestar-s50-pro` entry becomes `SEESTAR_RIG`, keeping its `mount` and `minAltDeg`. Its `filterIds` are the entry's filter ids that are in the Seestar menu; if none are, `['none','dual-band']`.
    - Any other entry becomes an own `SmartScopeSpec`, id `${g.id}-part`, maker `''`, model `g.name`, and its filters, with source `''`. It also becomes a rig with the same id, `parts {kind:'smart', smartId:`${g.id}-part`}` and all its filter ids.
    - Own smart parts with an empty source are allowed. The source rule applies only to built-in parts.
  - The Seestar rig is added at the front if it is missing.
  - The selection resolves against `resolveAll`; the filter fallback is unchanged.
- **Validation:** malformed rigs or parts throw with a path, for example `rigs[0].parts.factor must be between 0.3 and 1.5` or `cameras[0].pixelUm must be a positive number`. That matches today's import behaviour.

- [ ] **Step 1: Write the failing tests.**
  - **In `state.test.ts`, replace** the `s.gear` assertions with `resolveAll(s)` or `s.rigs`. List each changed test in the report.
  - **Add to `state.test.ts`:**
    - `old saved Seestar on eq migrates`: `importState` of `{...old defaultState with gear:[withMount(SEESTAR_S50_PRO,'eq')], selectedFilterId:'none'}` gives `resolveAll(s)[0]` toEqual `withMount(SEESTAR_S50_PRO,'eq')` and `s.selectedFilterId === 'none'`.
    - `old extra gear entry becomes an own smart rig`: an old `gear` holding the Seestar plus `{...SEESTAR_S50_PRO, id:'g2', name:'Mine', focalLengthMm:400}` gives `resolveAll(s).map(g=>g.id)` = `['seestar-s50-pro','g2']`, and g2 has `focalLengthMm` 400.
    - `export writes rigs and no gear`: `JSON.parse(exportState(defaultState()))` has `rigs` and no `gear` key, and round-trips through `importState` to an equal state.
    - `rejects a bad factor`: a camera rig with factor 2 throws `rigs[1].parts.factor`.
    - `dangling part falls back to the Seestar`: a rig whose `telescopeId` is `'gone'` and which is selected gives `s.selectedGearId === 'seestar-s50-pro'` and `resolveAll(s)` excludes it.
    - `mono rig with a colour filter saved falls back`: a mono camera rig with filterIds `['lrgb','narrowband']`, selected with `selectedFilterId:'dual-band'`, gives `'lrgb'`.
  - **In `gearStore.test.ts`:** using `flushSync`, mutate `appState.cameras[0].pixelUm` from 3.76 to 2.0 for an own camera used by the selected rig. `gearState.selected.pixelUm` becomes 2.0.
- [ ] **Step 2: Run** `npx vitest run tests/unit/state.test.ts tests/unit/gearStore.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the AppState change, `parts.ts`, the migration and validation, and `gear.svelte.ts`. Then switch every reader listed under Files to `gearState`.
  - **NightControls:** `onGear` keeps its filter fallback, reading the resolved list.
  - **night.svelte.ts:** the plan key must include the resolved gear's numbers, so an edit to an own part replans. Keep the `$state.snapshot` it passes to the worker.
- [ ] **Step 4: Run** `npm test && npm run check && npm run e2e`. Expected: all pass. The e2e seed still uses old-shape `gear`, which proves the migration end to end, so don't change `tests/e2e/seed.ts`.
- [ ] **Step 5: Commit** with the message "Save rigs and parts, and resolve gear from them".

### Task 3: Built-in starter lists with sources

**Files:**
- Create: `src/lib/gear/data/cameras.ts`, `telescopes.ts` and `smartScopes.ts`, each exporting a typed array.
- Modify: `src/lib/gear/parts.ts`, so `BUILTIN_*` come from these files, with the Seestar S50 Pro spec first in `BUILTIN_SMART`.
- Test: `tests/unit/partsData.test.ts`

**Interfaces:**
- Consumes: the Task 1 types and the Task 2 `BUILTIN_*` names.
- Produces: the three data arrays. Ids are kebab-case `maker-model`, for example `zwo-asi2600mc-air` and `william-optics-ultracat-76`.

**Content:**
- **Cameras:** about 30 current astro cameras, across ZWO (including the ASI2600MC-Air and ASI2600MM Pro, ASI533MC Pro, ASI585MC, ASI294MC Pro, ASI183MC/MM, ASI1600MM Pro and ASI6200MM Pro), QHY, Player One and ToupTek. Colour and mono are both represented.
- **Telescopes:** about 40 imaging scopes, including the William Optics WIFD Ultra-Cat 76 with its matching reducer or flattener if one is published, and models from Askar, Sky-Watcher (Evostar, Esprit), Sharpstar, RedCat 51 and 71, and the Celestron RASA 8 and 11.
- **Smart telescopes:** Seestar S50 Pro (existing), Seestar S50, Seestar S30, Dwarf 3, Vaonis Vespera II, Vespera Pro, Unistellar eVscope 2 and Unistellar Odyssey. Filters are only those each one is confirmed to carry, using the Global Constraints ids where the kind matches.

Every figure must be checked against the maker's spec page, or a named retailer's page when the maker gives none, using web search or fetch. Record the URL and the date. **Drop an entry rather than guess.** The report lists every dropped entry and why.

- [ ] **Step 1: Write the failing test** `partsData.test.ts`. For every built-in entry:
  - `source` matches `/^https:\/\//` and `checked` matches `/^\d{4}-\d{2}-\d{2}$/`;
  - ids are unique across the three lists and kebab-case;
  - values are within the Global Constraints form ranges, and every reducer factor is within 0.3–1.5;
  - each camera has `sensorMm(c) !== null`;
  - any camera with both pixels and mm agrees within 3%;
  - smart-telescope filters are non-empty, and every kind is a valid `FilterKind`.

  Also: `BUILTIN_CAMERAS.length >= 25`, `BUILTIN_TELESCOPES.length >= 30`, `BUILTIN_SMART.length >= 6`, and the ids `zwo-asi2600mc-air` and `william-optics-ultracat-76` exist.
- [ ] **Step 2: Run** `npx vitest run tests/unit/partsData.test.ts`. Expected: FAIL.
- [ ] **Step 3: Gather and enter the data** as above.
- [ ] **Step 4: Run** `npm test && npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** with the message "Add starter camera, telescope and smart telescope lists".

### Task 4: Gear tab, rig cards and adding or deleting rigs

**Files:**
- Modify: `src/ui/GearView.svelte`
- Create: `src/ui/RigCard.svelte`, `src/ui/AddRig.svelte`
- Test: `tests/e2e/gear.spec.ts` (new)

**Interfaces:**
- Consumes: `gearState`, `allParts`, `availableFilters`, `resolveRig`, `factorLabel`, `defaultRigName`, `partName`, `imageScaleArcsec`, `samplingHint` and `fovArcmin`.
- Produces:
  - **Rig cards.** One per rig, as an `aria-label` = rig name section. It shows:
    - **Smart telescope:** the part name. **Camera rig:** a camera `<select>` (label "Camera"), a telescope `<select>` (label "Telescope"), and a reducer `<select>` (label "Reducer") with "none", each named reducer and "Custom…". Custom opens a number input from 0.3 to 1.5.
    - Filter checkboxes from `availableFilters`. The last ticked one is disabled.
    - The Mount segmented control, as today.
    - Minimum altitude (number, 0–60).
    - A summary line: `<long>′ × <short>′ (<deg>° × <deg>°) · <scale 2 dp>″/px (<hint>) · <min>°–<max>°`.
    - A name text input, for own rigs only.
    - A Delete button, which isn't shown on the Seestar rig.
  - **Pickers** list built-in entries first, then own entries, grouped with `<optgroup label={maker}>`. Own entries go under `<optgroup label="Yours">`.
  - **Unresolved rigs** (a missing part) show their name and "part no longer available", plus Delete.
  - **Changing camera** keeps the ticked filter ids still on the new menu. If none remain, it ticks the first menu filter.
  - **Add rig** (`<button>` "+ Add rig") opens AddRig, with the choice "Smart telescope" or "Camera and telescope" and the pickers.
    - Create sets the default name, mount and minimum altitude, and all menu filters ticked except `lp`.
    - It selects the new rig.
  - **Delete** removes the rig. If it was selected, `selectedGearId` becomes `seestar-s50-pro` and the filter falls back (reuse the same fallback function as NightControls, moved to `src/lib/store/gear.svelte.ts` as `ensureFilter()`).
  - **Wording:** "Gear is read-only in this version, apart from the mount" is removed.
- [ ] **Step 1: Write the failing e2e tests** in `gear.spec.ts`, using the fixtures and `seedStorage`:
  - `add a camera rig and it drives Tonight`:
    1. Add rig, choose Camera and telescope, pick "ZWO ASI2600MC-Air" and "William Optics WIFD Ultra-Cat 76".
    2. Its card shows `″/px` and `15°–90°`.
    3. The Night controls' Gear select has it selected.
    4. Tonight's rows change: some known target's fit label differs from the Seestar's. Pick a target whose fit changes and assert on its row text.
  - `custom factor label`: set Reducer to Custom with 0.85, and the select shows `custom 0.85×` after reload.
  - `delete the selected rig falls back to the Seestar`: after delete, the Gear select shows "Seestar S50 Pro" and the filter select has a value.
  - `the Seestar has no Delete` and `the last filter can't be unticked`.
  - `390 px has no horizontal scroll on Gear`: `document.documentElement.scrollWidth <= 390`.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/gear.spec.ts` (after `npm run build`, or via `npm run e2e -- gear`). Expected: FAIL.
- [ ] **Step 3: Implement** the cards and AddRig as listed.
- [ ] **Step 4: Run** `npm test && npm run check && npm run e2e`. Expected: all pass.
- [ ] **Step 5: Commit** with the message "Add rig cards and adding or deleting rigs on the Gear tab".

### Task 5: Own cameras and telescopes

**Files:**
- Create: `src/ui/PartForm.svelte`, `src/ui/OwnParts.svelte`
- Modify: `src/ui/GearView.svelte`, which places "+ Add camera", "+ Add telescope" and the "Your cameras and telescopes" section below the rigs.
- Create: `src/lib/gear/partForm.ts`, with pure validation.
- Test: `tests/unit/partForm.test.ts`, plus additions to `tests/e2e/gear.spec.ts`

**Interfaces:**
- Consumes: the Task 1 types, `allParts` and `appState.cameras` / `telescopes`.
- Produces:
  - **`validateCamera(input: Record<string,string>): { ok: true; value: Omit<CameraSpec,'id'|'builtIn'|'source'|'checked'> } | { ok: false; error: string }`.**
    - Maker and model are required.
    - Pixel size 1–20.
    - It needs either both pixel counts (100–20000) or both mm sides (1–100). Its error text is `"Give either the resolution or the sensor size"`.
  - **`validateTelescope(...)`**, the same shape: aperture 20–1000, focal length 50–4000, and reducers from 0 to 4 rows of name plus factor 0.3–1.5.
  - **Own parts** are saved with `source: ''`, `checked: ''` and `builtIn: false`.
  - **OwnParts** lists them with Edit and Delete. Edit reuses PartForm with values prefilled.
  - **Delete is refused while a rig uses the part.** The message reads `Used by <rig name>` (names joined with ", ").
  - **Built-in parts** can be viewed read-only from a "Specs" disclosure on each rig card, with the source link. No editing.
- [ ] **Step 1: Write the failing tests.**
  - **Unit:** the range edges (pixel 1 and 20 ok, 0.9 and 20.1 rejected), the resolution-or-size rule, and the reducer factor 1.6 rejected.
  - **e2e `own camera edit updates the rig`:**
    1. Add camera "Test Cam" at 3.76 µm, 6000×4000.
    2. Make a rig with it on any built-in telescope; read its `″/px`.
    3. Edit the camera to 2.0 µm. The rig card's `″/px` drops by the ratio, within 0.02.
  - **e2e `delete refused while used`:** the delete shows "Used by Test Cam on …" and the camera stays.
- [ ] **Step 2: Run** the new tests. Expected: FAIL.
- [ ] **Step 3: Implement** `partForm.ts`, PartForm, OwnParts and the Specs disclosure.
- [ ] **Step 4: Run** `npm test && npm run check && npm run e2e`. Expected: all pass.
- [ ] **Step 5: Commit** with the message "Add own cameras and telescopes".

### Task 6: Image scale on the detail, wording and docs

**Files:**
- Modify: `src/ui/FramePreview.svelte`. The caption appends ` · <scale>″/px (<hint>)` in both plain and sky modes.
- Modify: `src/lib/plan/rankingHelp.ts`, changing "your Seestar's frame" to "your rig's frame".
- Modify: `README.md`, so the gear and detail paragraphs describe rigs, own parts, the default mounts and image scale.
- Test: update `tests/unit/rankingHelp.test.ts` if it asserts the old text; add `tests/e2e/detail.spec.ts` `caption shows image scale`, which expects `2.30″/px (well sampled)` (the same 2-dp format as the Task 4 rig card).
- [ ] **Step 1: Write the failing test** for the caption text `2.30″/px (well sampled)` on the Seestar detail.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement** the caption, the wording and the README.
- [ ] **Step 4: Run** `npm test && npm run check && npm run e2e`. Expected: all pass. Existing caption assertions that use exact matches may need the suffix; list them in the report.
- [ ] **Step 5: Commit** with the message "Show image scale on the detail and describe rigs".
