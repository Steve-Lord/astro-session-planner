# Equipment sets — design

## Intent

Today the planner knows one piece of gear: the built-in Seestar S50 Pro, which can't be changed apart from its mount. The owner wants the app to be **more generally useful**: a planner for any common imaging rig, not just theirs.

Their example is a rig they might consider one day: a **ZWO ASI2600MC-Air** camera on a **William Optics WIFD Ultra-Cat 76 APO** refractor.

No web service reliably supplies camera and telescope specifications. So the app carries **its own table of equipment data**, which the owner can add to.

## Goals

1. **Separate camera and telescope lists, combined into rigs** (the owner chose approach A).
   - A rig is one camera, one telescope and an optional reducer or flattener factor.
   - From these the app works out the field of view and the image scale in arcseconds per pixel.
2. **Smart telescopes stay single, all-in-one entries.** These are the Seestar S50 and S30, the Dwarf 3, the Vaonis Vespera models and the Unistellar models.
3. **Starter lists ship with the app,** the way the target catalogue does, so they work offline.
   - About 30 popular astronomy cameras: ZWO, QHY, Player One, ToupTek and similar.
   - About 40 popular imaging telescopes: William Optics, Askar, Sky-Watcher, Sharpstar, RedCat, Celestron RASA and similar.
   - The main smart telescopes.
   - Every entry has the source of its figures.
4. **The owner can add their own camera or telescope,** and edit or delete it. Built-in entries are read-only.
5. **Rigs can be added, edited and deleted** on the Gear tab.
   - The Night controls' gear picker lists every rig.
   - The picked rig drives the ranking, the frame fit, the detail preview and the sky image, as the Seestar does today.
6. **Mounts.** The owner's rule is that a smart telescope is alt-az and any other rig is equatorial.
   - So a smart telescope starts alt-az, 15°–80°, and a camera and telescope rig starts equatorial, 15°–90°.
   - The existing Mount switch and the minimum altitude stay editable per rig.
7. **Filters per rig,** chosen from what the camera type allows.
   - **Colour camera:** No filter, Light-pollution (broadband), and Dual-band (Hα/OIII).
   - **Mono camera:** L/RGB (broadband), and Narrowband (Hα, OIII, SII).
   - These map onto the filter kinds the ranking already understands: `none`, `broadband-lp`, `dual-band` and `narrowband`, with their existing gains.
8. **Image scale is shown with a sampling hint** on each rig and on the target detail, for example `1.9″/px`.
   - The hint is for information only and never changes the score.

## Non-goals

- Looking specifications up from a web service.
- Guide scopes, guide cameras, filter wheels, focusers and the rest of the imaging train. Only what sets the field and the scale is modelled.
- Rotating the frame to a chosen camera angle.
- Using image scale, aperture or focal ratio in the score.
- Exposure or integration-time estimates per rig.
- Sharing rigs between devices, other than through the existing backup file.

## Anti-goals

- **Nothing the owner has today may break.**
  - The Seestar S50 Pro stays built in, with the same id. Saved selections, the owner's Mount choice and old backups keep working.
  - Saved state and backups without the new fields load as they do today.
- **No figure may be invented.** Each built-in entry's figures come from the maker's published specifications or a named retailer listing, recorded with a source and the date it was checked. If a figure can't be confirmed, the entry is left out.
- **The planner must not slow down or change shape.** It keeps receiving one resolved `Gear` (focal length, sensor size, pixel size, mount, limits and filters). The rig and parts layer sits in front of it.
- **The chart, the fit and the preview must never disagree** about a rig's field. They all use the one resolved `Gear`.

## Approaches considered

- **A. Separate camera and telescope lists combined into rigs, plus all-in-one smart telescopes** *(chosen by the owner)*.
  - It matches how people think about gear: one camera works with every telescope.
  - Comparing "this camera on that scope" is just a second rig.
- **B. Whole rigs only, typed in by hand.** Rejected: the same camera has to be retyped for every telescope, and there's no starter list.
- **Fetching specifications from a web service.** Rejected: no reliable source exists, and the app must work offline.

## Design

### Data

- **Camera:**
  - id and name (maker and model);
  - colour or mono;
  - resolution in pixels (width × height);
  - pixel size in µm;
  - sensor size in mm, as published, or else the resolution times the pixel size;
  - source and date checked;
  - built-in or the owner's.
- **Telescope:**
  - id and name;
  - aperture in mm;
  - native focal length in mm;
  - optional named matching reducers or flatteners with their factors, for example a 0.8× reducer;
  - source and date checked;
  - built-in or the owner's.
- **Smart telescope:** id, name, focal length, sensor size, pixel size, colour or mono, and the filters it actually carries, with a source.
  - Example: the Seestar S50 has no filter, dual-band and a light-pollution filter. Only what's confirmed goes in.
- **Rig:**
  - either a smart telescope id, or a camera id with a telescope id and a factor;
  - the factor is one of the telescope's named options or a custom number from 0.3 to 1.5;
  - plus a name, mount, minimum altitude and the chosen filters.
  - The default name is "<camera> on <telescope>", and it can be edited.
- **Resolution:** a rig resolves into today's `Gear`. The effective focal length is the native focal length times the factor; the sensor size and pixel size come from the camera. The planner and every screen keep reading `Gear`.
- **Built-in lists** live in the app as data files, in the same way as the target catalogue.
- **Saved data:**
  - The owner's own cameras and telescopes, and their rigs, are kept in the saved app state and included in backups.
  - The new fields are defaulted, with no change of schema version, following the pattern of `cloudForecast` and `tonightSort`.
  - The existing Seestar S50 Pro becomes the built-in smart-telescope rig with the same id.

### Gear tab

Each rig gets a card:

```
┌ ASI2600MC-Air on Ultra-Cat 76 ─────────────────┐
│ Camera     ZWO ASI2600MC-Air ▾                 │
│ Telescope  William Optics Ultra-Cat 76 ▾       │
│ Reducer    none ▾                              │
│ Filters    ☑ No filter ☐ Light-pollution ☑ Dual-band │
│ Mount      Alt-az | Equatorial                 │
│ 3.2° × 2.1° · 1.9″/px  ·  15°–90°   [Delete]   │
└────────────────────────────────────────────────┘
[+ Add rig]   [+ Add camera]   [+ Add telescope]
```

- **Pickers.** Camera and telescope pickers list built-in entries first, grouped by maker, then the owner's own.
- **Adding a rig** lets the owner pick either a smart telescope or a camera and telescope.
- **Add camera** and **Add telescope** open short forms using the fields above. The camera form needs either the resolution or the sensor size. Values are checked as positive and sensible, for example a pixel size from 1 to 20 µm and a focal length from 50 to 4000 mm.
- **Deleting.**
  - Deleting the owner's own camera or telescope is refused while a rig uses it, and the message names that rig.
  - Deleting the selected rig selects the Seestar.
  - The built-in Seestar rig can't be deleted.
- **List of the owner's own parts.** A small section lists the owner's cameras and telescopes so they can be edited or deleted. Built-in entries can be viewed, not edited.

### Sampling hint

- **The hint:** for typical garden seeing of about 2–3″, roughly 0.8–2.5″/px reads as "well sampled". Below that it reads "oversampled", and above it "undersampled".
- **Where it's shown:** next to the image scale on each rig card and on the target detail.

## Constraints

- **Stack and theme:** Svelte 5 runes, TypeScript strict, and the existing theme tokens.
- **Phone first:** 390 px with no horizontal scroll. The wide layout at ≥1000 px follows the existing rules.
- **Offline:** the starter lists are bundled, so no network is needed.
- **Tests:**
  - Resolving a rig is covered by unit tests, including the factor, a camera given only its resolution, and the Seestar resolving to exactly today's `Gear`.
  - Old saved state and backups load unchanged.
  - The built-in data is checked by a test: every entry is complete, has a source, and has sensible values.
  - Browser tests cover adding, editing and deleting a rig and an own camera, and that picking a rig changes the Tonight fit.
  - The existing tests stay green.

## Calls made after the builder check (designer's calls; the owner can overrule)

1. **Rigs and parts are what's saved; `Gear` is derived.**
   - Saved state and backups hold the owner's cameras, telescopes and rigs. `appState.gear` becomes a derived list of resolved `Gear`, one per rig, which every screen keeps reading.
   - Editing an own camera or telescope therefore updates every rig that uses it straight away. This is what keeps the chart, the fit and the preview in agreement.
   - **Migration:** an old saved `gear[]` entry for the Seestar S50 Pro becomes the Seestar rig, keeping its mount and altitude limits. Any other old `gear[]` entry, which today's UI can't create but a hand-made backup could hold, becomes an own smart-telescope part plus a rig with the same id.
2. **Built-in smart-telescope rigs are saved records seeded from the built-in part.**
   - Their mount, minimum altitude and ticked filters can be edited; their optics can't.
   - The Seestar S50 Pro rig always exists, keeps the id `seestar-s50-pro`, can't be deleted, and resolves to exactly today's `Gear` (from stored values, not recomputed from pixels).
3. **Filters.**
   - The ticked filters are the choices offered in the Night controls' filter picker. At least one must stay ticked.
   - Fixed ids and kinds:
     - Colour: `none` No filter (`none`), `lp` Light-pollution (`broadband-lp`), `dual-band` Dual-band Hα/OIII (`dual-band`).
     - Mono: `lrgb` L/RGB (`none`), `narrowband` Narrowband Hα/OIII/SII (`narrowband`). That's one entry, because the ranking has one narrowband gain.
   - Smart telescopes offer only the filters they actually carry, which is an exception to the camera-type menu.
4. **Ids.** Rigs and own parts get a generated id that never changes when the item is renamed or edited, and is kept on backup import. Built-in parts use fixed, readable ids.
5. **Sensor size.** A published sensor size wins. Without one, the size is the resolution times the pixel size. The form needs one or the other, and doesn't cross-check them.
6. **Reducer factor.** A rig stores the factor as a number. A telescope's named options are only labels, and a factor matching none of them shows as "custom 0.85×". Owners can't add reducers to built-in telescopes; they can to their own.
7. **Bad or dangling data.**
   - A backup with an invalid camera, telescope or rig is rejected with a message naming the problem, as the import does today.
   - A saved rig whose built-in part no longer exists in a later version is shown on the Gear tab as "part no longer available". It can't be picked, and the selection falls back to the Seestar.
8. **Image scale** is the effective scale, pixel size over effective focal length, with no binning assumed.
9. **Sources** are a URL string plus an ISO date checked, for example `2026-11-29`. The data test checks both are present.

## Left to the builder

- The exact entries in the starter lists, within the sizes and makers above, verified against the makers' pages.
- The exact sampling thresholds, within the ranges above.
- The layout of the forms and the pickers.
- How the data files are organised.
