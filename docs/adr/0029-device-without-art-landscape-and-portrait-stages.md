# 0029 A device without art: a screen stage in landscape and portrait

Status: accepted (2026-12-08)

Supersedes: 0026 in part (the stage of a device that has no front art; everything else of 0026
stands)

## Context

ADR 0003 renders every device on a fixed stage of `px` with one uniform scale, and ADR 0026 makes
that stage the bounding rectangle of the device art. Every device so far has a
housing: a front drawing, hotspots generated from a layout SVG and a screen sub-stage at the
device's native resolution.

MonitorG1 is a generic monitor/defibrillator of our own design. It has no housing,
no front drawing and no hotspots: it is one screen of large touch controls and four vital rows,
designed on a canvas as a fluid page (`%`, `clamp()`, `vw`, wrapping) that fills any window and
moves the control column below the vitals on a phone.

- A fluid device would break the device rules UI-01 (`px` only), UI-02 (no media queries) and
  UI-04 (only `FixedStage` reads the viewport), the pixel-stable baselines, and the rule that a
  sweep speed is never derived from the window width.
- A single 16:9 stage would show the device small and letterboxed on a portrait phone, the case
  the design was drawn for.

## Decision

1. **A device without art.** A device may have no front art. It then has no `layout.config.json`,
   no `layout.svg`, no `device-front.svg`, no generated layout, no hotspots and no entry in
   `devLayoutEntries` (the layout developer page does not list it). Its whole stage is its screen,
   drawn in stage `px` by its own components; it needs no `SubStage`.
2. **Two stages.** Such a device declares two stage sizes in its manifest: a landscape stage and a
   portrait stage. MonitorG1 uses landscape 1280 x 720 and portrait 390 x 844. A device with art
   keeps its single stage of ADR 0026 unchanged.
3. **The choice is made by `FixedStage`.** `FixedStage`, still the only code that reads the
   viewport, measures the host element as it does today and chooses the portrait stage when the
   viewport is taller than it is wide (height > width), otherwise the landscape stage. It then
   scales that stage uniformly with `s = min(vw / stage.width, vh / stage.height)`, centred and
   letterboxed, exactly as for every other stage. The chosen orientation is exposed to the
   children (the stage context) so the device renders the layout of that stage; a device never
   reads the viewport itself.
4. **Both layouts are fixed.** Each stage has its own fixed layout in `px`, with coordinates from
   the device specification; there is no fluid CSS, no `%`, no media or container query, no
   `clamp()`. UI-01..UI-06 apply unchanged.
5. **Physical speeds per stage.** A device without a physical screen states a constant `pxPerMm`
   for each stage in its specification; sweep speeds follow from it and never from the window.
6. **Everything else stays.** Pointer mapping, canvas sharpness (stage scale x
   `devicePixelRatio`), the stage background, the 12-lead overlay stage of 0026 and the pixel
   identity of the four existing devices at every viewport do not change.

## Consequences

- MonitorG1 renders sharp and as large as the window allows in both orientations, and its
  baselines are taken at fixed viewports per orientation (for example 1280 x 720 and 390 x 844).
- Rotating a phone or resizing a window across the square switches the layout at once; the device
  state does not change (the machine does not depend on the stage), only the drawing.
- `FixedStage` and `DeviceManifest` gain the optional portrait stage; the existing devices pass no
  portrait stage and render exactly as before (their baselines stay byte-identical).
- `docs/architecture/ui-rendering.md` and `docs/architecture/device-sdk.md` describe the screen
  stage; the device template stays a device with art.
- Rejected alternatives:
  - a fluid device exempt from UI-01, UI-02 and UI-04 (it would change protected lint
    configuration and make baselines and sweep speeds depend on the window);
  - a single landscape stage (small and letterboxed on a portrait phone);
  - a tall portrait stage fitted to the width with a page scroll (every vital and every control has
    to be on one screen without scrolling).
