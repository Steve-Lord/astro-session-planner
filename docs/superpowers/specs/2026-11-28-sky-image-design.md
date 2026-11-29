# Sky image on the frame preview — design

This follows Plan 3, which is complete: target detail, sky dome and cloud check are all live, the last merged at 5141f48. It adds one thing to the target detail screen.

## Intent

The catalogue is mostly names and numbers. "NGC 7331" or "IC 1396" doesn't tell the owner what the object looks like. In the owner's words, they want "some reminder to map from the catalog name to an image". They accept that it won't look like their own Seestar result.

The owner chose to see the object **as the Seestar would frame it**: the existing frame preview with the real sky behind it. That one picture answers both "what is this?" and "how does it sit in my frame?". They chose this over a picture of the object filling the view. A small object will look small, which is the honest answer.

The owner said "if requested", so the image appears only when asked for.

## Goals

- **The button.** The frame preview on the target detail gets a **Show sky** button. Tapping it loads a colour survey image of the same patch of sky the preview covers.
- **The overlay.** The existing frame and mosaic panel outlines are drawn over the image, at the same scale and position as today.
- **Hiding it.** Tapping **Hide sky** removes the image. The plain preview stays the default every time a detail opens. The designer's call; the owner can ask for "remember my choice" instead.
- **Offline.** Images the owner has already opened are kept by the app's offline layer, so they show in the field without a connection.
- **The caption** credits the survey, says that north is up, and keeps today's size and fit text.
- **Every way into the detail.** The feature works when the detail is opened from Tonight, from a hidden list, and from the Sky tab.

## Non-goals

- A pan and zoom viewer, or choosing between surveys. Approach B was rejected.
- Images on Tonight rows or on the Sky dome.
- Shipping images with the app (approach C, rejected: about 12,000 targets).
- Rotating the frame to its real angle on the sky at a given time.

## Anti-goals

- **Nothing is fetched until the owner taps.** Opening a detail must not download anything.
- **Only the target's position and the image size are sent.** That means right ascension and declination, a field width, and pixel dimensions. Nothing about the site, the gear name or the owner is sent.
- **The detail must never break or slow down** because an image is slow, missing or offline. The button shows a short message instead, and the plain preview stays.
- **The image must never disagree with the outline.** The image's field must match the preview's extent exactly, so the frame drawn on top is the right size on the sky.

## Approaches considered (owner picked A)

- **A. On tap, fetch a survey cut-out sized to the preview, and draw the outlines over it** *(chosen)*. It needs no new libraries and loads only on request. Images the owner has opened are cached for offline use.
- **B. Embed the Aladin Lite viewer.** Rejected: it is heavy, needs the network for everything, is fiddly on a phone, and is more planetarium than reminder.
- **C. Ship a picture of every target.** Rejected: about 12,000 targets would make the app hundreds of MB.

## Design

### Source

The CDS hips2fits service, for example `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=CDS/P/DSS2/color&width=W&height=H&fov=F&projection=TAN&ra=RA&dec=DEC&format=jpg`.

- **What was verified on 2026-11-28:**
  - it returns a JPEG of about 12–20 KB at 300 × 200;
  - it sends `Access-Control-Allow-Origin: *`, so the response can be cached normally;
  - it needs no key.
- **Survey:** DSS2 colour. It covers the whole sky the planner can show.
- **Position:** `ra` and `dec` are the target's catalogue J2000 position in degrees, the same values the planner uses.
- **Field:** `fov` is the preview's full width on the sky, in degrees. That width is today's preview extent including its padding: the larger of the mosaic grid and the object's catalogue size, the same calculation `FramePreview.svelte` already does.
- **Pixel size:** `width` and `height` follow the preview's aspect ratio, at about twice the on-screen size for sharpness on the iPhone. The exact number is the builder's call, capped so one image stays under about 100 KB.
- **Orientation:** north up, east left, as the service returns it. The outline is drawn unrotated, as today.

### The preview with the image

- **Placement:** the image fills the preview's drawing area behind the frame and panel outlines.
- **Outline style:** outlines stay in the accent colour, thick enough to read over a bright nebula. Exact styling is the builder's call, within the theme tokens.
- **The catalogue ellipse is hidden while the image is shown.** The real object is visible, with its true angle. Today's ellipse is drawn unrotated and would disagree with it.
- **Caption:** while the image is shown, it reads `<fit text> · field W′×H′ · DSS2 colour survey, north up`.
- **When the object's size is unknown:** the preview's extent is just the frame or grid, and the image covers that.

### Button states

- **Show sky:** the plain preview, as today.
- **Loading…:** the image is being fetched. The plain preview stays visible and the button is disabled.
- **Hide sky:** the image is shown.
- **Failure:**
  - Offline and never opened before: the line "Sky image not available offline".
  - A failed load: the line "Sky image couldn't be loaded".
  - In both cases the plain preview stays and the button goes back to **Show sky**, so the owner can try again.

### Offline caching

- **How:** a Workbox runtime caching rule in `vite.config.ts` for the hips2fits URL. It is cache-first, because an image of the sky does not change.
- **Limit:** at most 300 entries, least recently used dropped first, and only successful (200) responses are cached.
- **Offline check:** when offline, the app tries the cache. An image never opened before fails into the "not available offline" message.

## Constraints

- **Stack:** Svelte 5 runes, TypeScript strict, and the existing dark-theme tokens.
- **Phone first:** 390 px wide with no horizontal scroll. The button is at least 32 px tall. On wide windows the side column stays at most 400 px, as it is today.
- **Tests never reach the real network.** Browser tests route the hips2fits URL to a small fixture JPEG, abort it to test failure, and check that no request happens before the tap. Existing tests stay green.
- **Shared maths:** the preview's extent maths lives in one place, used by both the drawing and the image request, so they can't drift apart.

## Calls made after the builder check (designer's calls; the owner can overrule)

1. **The image covers the whole drawing area,** meaning the full `358 × h` viewBox, including the padding and the slack left on one axis when the other axis limits the scale. Its field width on the sky is therefore `358 / s` arcmin, where `s` is the preview's scale.
   - Which axis hips2fits applies `fov` to must be checked against a known star field in a unit or browser test fixture before relying on it. For example, a known pair of bright stars should fall at the expected pixel positions.
   - The request is adjusted to match what is found, so the outline and the image agree.
2. **The image is loaded with `fetch` in CORS mode, then shown from a blob URL.** The blob URL is revoked when the image is hidden or the detail closes.
   - This gives real loading and failure states.
   - It lets the offline layer cache genuine 200 responses.
   - "No request before the tap" can be checked in tests by counting routed requests.
3. **Cache keys are kept stable** by rounding everything in the URL.
   - `ra` and `dec` are rounded to 4 decimals.
   - `fov` is rounded to 3 significant figures.
   - The width is a fixed number of pixels, and the height is rounded to a multiple of 8.
   - A gear change gives a different field, so it fetches a new image. That is acceptable.
4. **First visit.** An image opened before the offline layer has taken control of the page may not be kept for offline use. That is accepted. It only affects the first visit after installing or updating.
5. **Changing target or gear while the detail is open** resets the preview to plain (**Show sky**). Nothing is fetched until the next tap.
6. **Very large fields.** When the preview's field is wider than 10°, the button is replaced by the line "Field too large for a sky image". The survey's projection would no longer match the straight-edged outline. All targets have a position, so none needs hiding for that reason.

## Left to the builder

- The pixel size and quality within the 100 KB cap.
- Outline and button styling.
- How the shared extent maths is factored out of `FramePreview.svelte`.
- A README line under Privacy saying that a sky image sends only the target's position, and only when tapped.
