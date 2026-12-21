# UI rendering and scaling

How the web app draws its two kinds of UI, and the requirements of the app pages that no device
specification holds: the landing page, the participant's picker, the training setup and the run
screen of the control panel.

|               | Device host (simulated devices)                                  | Control panel and landing                                            |
| ------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------- |
| Goal          | Looks exactly like a device, identical on every screen           | Usable app on phone, tablet, desktop                                 |
| Layout        | Fixed stage per device (its art rectangle), uniform scale        | Responsive, mobile first                                             |
| Units         | `px` only                                                        | Design tokens (`rem` for type, `px` tokens for spacing), CSS Modules |
| Media queries | Forbidden                                                        | 3 breakpoints, defined as tokens                                     |
| Enforcement   | stylelint override for `devices/**` and `packages/device-sdk/**` | stylelint standard config                                            |

## How to read this document

- **Order.** [Device pages](#device-pages) come first: the fixed stage and what a simulated device
  is drawn with. The app pages follow: the rules and the components they share, then one part per
  page (landing page, participant's picker, training setup, run screen).
- **Requirement IDs.** A heading names the requirement IDs its section defines; `MX-10..MX-19` is a
  range. The first line under a heading gives the ADR where there is one. A number that is missing
  in a range belongs to a requirement that no longer holds. [`docs/README.md`](../README.md)
  explains the kinds of IDs.

- **Baselines.** [Baselines and layout guards](#baselines-and-layout-guards-mx-100mx-107) lists the
  pictured states of the run screen with their sizes.
- **Widths.** `--split`, `--wide` and the 500 px and 700 px container widths are defined in
  [Breakpoints and motion](#breakpoints-and-motion).
- **Texts.** UI texts are quoted from the English catalogue (`packages/i18n/locales/en`).

## Contents

- [Device pages](#device-pages)
  - [Fixed stage](#fixed-stage)
    - [A device without art: the screen stage and its two stages](#a-device-without-art-the-screen-stage-and-its-two-stages)
  - [Device image and hotspots](#device-image-and-hotspots)
  - [Device screen sub-stage](#device-screen-sub-stage)
  - [Canvas sharpness](#canvas-sharpness)
  - [Physical speeds](#physical-speeds)
  - [Sweep waveforms](#sweep-waveforms)
  - [Determinism for tests](#determinism-for-tests)
  - [Device page menu (DM-01..DM-17)](#device-page-menu-dm-01dm-17)
    - [A free bar under the portrait stage (DM-20..DM-25)](#a-free-bar-under-the-portrait-stage-dm-20dm-25)
- [App pages: shared rules](#app-pages-shared-rules)
  - [Routes](#routes)
  - [Tokens and base components](#tokens-and-base-components)
  - [Theme](#theme)
  - [Breakpoints and motion](#breakpoints-and-motion)
  - [Targets and bar heights](#targets-and-bar-heights)
  - [Modals (CR-05)](#modals-cr-05)
  - [Storage](#storage)
  - [Accessibility and contrast](#accessibility-and-contrast)
- [Shared components](#shared-components)
  - [Paper components (LK-01..LK-12)](#paper-components-lk-01lk-12)
  - [Run-screen building blocks (MX-01..MX-09)](#run-screen-building-blocks-mx-01mx-09)
  - [App header (LS-01, LS-08)](#app-header-ls-01-ls-08)
  - [InfoTip (PO-05)](#infotip-po-05)
  - [Notice pages (RS-03)](#notice-pages-rs-03)
- [Landing page](#landing-page)
  - [First screen (LL-01..LL-19, LL-40..LL-44)](#first-screen-ll-01ll-19-ll-40ll-44)
  - [Social links (LL-45, LL-49..LL-54)](#social-links-ll-45-ll-49ll-54)
  - ["How it works" (LL-20..LL-34)](#how-it-works-ll-20ll-34)
  - [The landing pictures (LL-24..LL-32, LN-20..LN-27)](#the-landing-pictures-ll-24ll-32-ln-20ln-27)
  - [The landing entry stays small (LB-01..LB-08)](#the-landing-entry-stays-small-lb-01lb-08)
- [The participant's picker (MP-20..MP-37, SX-81..SX-84)](#the-participants-picker-mp-20mp-37-sx-81sx-84)
  - [The pictures on the cards (MP-28..MP-37)](#the-pictures-on-the-cards-mp-28mp-37)
- [Training setup (SX-53..SX-85)](#training-setup-sx-53sx-85)
  - [Scenario in the setup (SX-61..SX-68)](#scenario-in-the-setup-sx-61sx-68)
    - [Phases and transitions (SI-40..SI-45)](#phases-and-transitions-si-40si-45)
    - [Scenario import in the setup (SI-60..SI-74)](#scenario-import-in-the-setup-si-60si-74)
  - [More (SX-76..SX-80, SX-40..SX-47)](#more-sx-76sx-80-sx-40sx-47)
- [Run screen](#run-screen)
  - [Layout (MX-90..MX-93)](#layout-mx-90mx-93)
  - [Header (MX-71..MX-73)](#header-mx-71mx-73)
  - [Monitor panel (MX-74..MX-79)](#monitor-panel-mx-74mx-79)
    - [The content of the panel "Monitor" (PV-03..PV-09)](#the-content-of-the-panel-monitor-pv-03pv-09)
    - [Sensors, cable and electrodes (CR-19..CR-21, DV-01..DV-08, EL-01..EL-09)](#sensors-cable-and-electrodes-cr-19cr-21-dv-01dv-08-el-01el-09)
  - [Phase strip and the bar under it (MX-10..MX-19)](#phase-strip-and-the-bar-under-it-mx-10mx-19)
  - [Tasks panel (MX-20..MX-27)](#tasks-panel-mx-20mx-27)
    - [Scenario content (SV-01..SV-04)](#scenario-content-sv-01sv-04)
    - [Run log](#run-log)
  - [Patient: the rhythm column (MX-28..MX-37)](#patient-the-rhythm-column-mx-28mx-37)
    - [Change rhythm (MX-30, MX-31)](#change-rhythm-mx-30-mx-31)
    - [After the next shock (SO-08, CR-15, MX-32)](#after-the-next-shock-so-08-cr-15-mx-32)
    - [Myocardial ischemia (IC-02..IC-07)](#myocardial-ischemia-ic-02ic-07)
    - [Pacing row and dialog (PS-01, PS-02)](#pacing-row-and-dialog-ps-01-ps-02)
  - [Vital signs: the mixing desk (MX-38..MX-52)](#vital-signs-the-mixing-desk-mx-38mx-52)
    - ["Prepare and send" (MX-53..MX-60)](#prepare-and-send-mx-53mx-60)
    - [Sensors, pads and the advanced dialogs of the channels (MX-61..MX-70)](#sensors-pads-and-the-advanced-dialogs-of-the-channels-mx-61mx-70)
    - [Sensor card and faders at the current value (MX-115..MX-120)](#sensor-card-and-faders-at-the-current-value-mx-115mx-120)
    - [Spacing of the phone row (MX-121..MX-129)](#spacing-of-the-phone-row-mx-121mx-129)
  - [Dock (MX-80, MX-81, MX-88)](#dock-mx-80-mx-81-mx-88)
    - [Run time](#run-time)
  - [Event dialog (CR-24, CR-25, MX-82)](#event-dialog-cr-24-cr-25-mx-82)
  - [End of the run, toasts and the lost connection (MX-83..MX-85, MX-87, MX-130)](#end-of-the-run-toasts-and-the-lost-connection-mx-83mx-85-mx-87-mx-130)
  - [More menu (MX-86)](#more-menu-mx-86)
  - [The frame (MX-94, MX-95)](#the-frame-mx-94-mx-95)
    - [Settings editor](#settings-editor)
    - [Debriefing (CR-26, CR-27, DB-01..DB-05)](#debriefing-cr-26-cr-27-db-01db-05)
  - [Models without therapy (NT-01..NT-14)](#models-without-therapy-nt-01nt-14)
  - [Baselines and layout guards (MX-100..MX-107)](#baselines-and-layout-guards-mx-100mx-107)
- [Optional analytics in the app (AN-01..AN-12, AE-01..AE-06, AR-01..AR-05)](#optional-analytics-in-the-app-an-01an-12-ae-01ae-06-ar-01ar-05)

## Device pages

### Fixed stage

`FixedStage` draws a device on a stage of fixed size and scales the whole stage into the viewport.
It is the only code that reads the viewport.

- **Stage size.** The box is 1920x1080 px by default. The stage of a device is the bounding
  rectangle of its own art: full height 1080 px and the width of its layout view box mapped by
  `layout.config.json`, origin 0, 0. `manifest.stage` is derived from the generated
  `deviceLayout.stage` (ADR 0026).
- **Scale.** `FixedStage` measures the viewport once per resize (`ResizeObserver` on the host
  element) and applies `transform: scale(s)` with
  `s = min(viewportWidth / stageWidth, viewportHeight / 1080)`, centred with letterboxing. The empty
  side bars of a 16:9 box therefore never count against the scale: at a 1920x1080 viewport the scale
  is 1 and nothing changes, on a narrower display the device grows (MonitorD3 on 4:3:
  `s = 768 / 1080` at 1024x768, the full height).
- **Offset.** The centring offset is the `left` and `top` of the stage box; only the scale is a
  `transform`. At scale 1 the offset of a narrow stage is fractional (MonitorD3: 309.4 px). A
  fractional `translate()` would resample every pixel of the stage, while a fractional box position
  is snapped to whole pixels.
- **Context.** The scale is exposed to children (context) for canvas sharpness and pointer mapping.
  Pointer coordinates are converted to stage px by dividing by `s`.
- **Background.** Outside the stage the host paints the neutral dark `--openresus-stage-background`.
- **12-lead overlay.** The shared 12-lead sheet has its own overlay stage of 1920x1080 px
  (`twelve-lead.md`), which sets the background to `transparent`.
- **Focus.** The stage root of a device takes the keyboard focus and draws no focus ring: it is not
  a control and its box is the art, not the page.

| Device     | Stage width (px) | Offset at 1920x1080 (px) | Offset before rounding | Art starts inside the stage box (px) |
| ---------- | ---------------- | ------------------------ | ---------------------- | ------------------------------------ |
| MonitorL15 | 1744.17          | 88                       | 87.92                  | 0.08                                 |
| MonitorC3  | 1521.35          | 199                      | 199.33                 | 0.33                                 |
| MonitorB8  | 1153.85          | 383                      | 383.08                 | 0.08                                 |
| MonitorD3  | 1301.20          | 309                      | 309.40                 | 0.4                                  |

**Whole-pixel placement.** At a 1920x1080 viewport a device page has the same pixels as a device
drawn inside a 1920x1080 stage. Three things keep it so:

1. The stage box has no clip of its own. The host clips to the viewport, so the large art image (the
   art clips itself to the view box) is rasterised with one clip; a clip at the narrower stage edge
   makes the browser rasterise it with another phase.
2. The centring offset is rounded to a whole pixel (`roundStageOffset`, the offsets of the table).
   The browser places a transformed box on a whole pixel and positions what is inside it from there,
   so a fractional offset would not be kept.
3. The layouts carry `centredInWidth` 1920, with which the codegen writes every x as the absolute x
   in a 1920 px wide stage (measured with the offset before rounding) minus that whole offset. The
   stage box and a box in it add up to that absolute position to the last digit, the box lands on
   its layout unit (1/64 px), and a transformed layer (the sub-stage of the screen) is rasterised
   with the same phase.

The art therefore starts up to 0.5 px inside the stage box (last column) and ends as far past it.

#### A device without art: the screen stage and its two stages

ADR 0029.

- **No art.** A device may have no front art (MonitorG1): no `layout.config.json`, no layout SVG, no
  generated layout, no hotspots and no entry in `devLayoutEntries`. Its whole stage is its screen,
  drawn in stage `px` by its own components. Neither the SDK nor the device host needs a layout, an
  image or a hotspot layer to render a device.
- **Two stages.** Such a device declares two stages in its manifest: `stage` is the landscape stage
  (MonitorG1 1280 x 720) and the optional `portraitStage` the portrait stage (390 x 844).
  `DeviceHost` passes both to `FixedStage`. A device without a `portraitStage` renders `stage` at
  every viewport (the four devices with art).
- **Orientation rule.** `FixedStage` measures its host as above and chooses the orientation with the
  pure function `chooseStageOrientation`: `portrait` when the host height is greater than its width,
  otherwise `landscape`. A square host and a host of size 0 x 0 (before the first measurement) are
  landscape. The chosen stage is scaled with the same formula as every stage,
  `s = min(viewportWidth / stageWidth, viewportHeight / stageHeight)`, centred with letterboxing in
  `--openresus-stage-background`, with the same whole-pixel offset. With a free bar under the
  portrait stage the portrait stage is fitted into the host minus that bar (see
  [A free bar under the portrait stage](#a-free-bar-under-the-portrait-stage-dm-20dm-25),
  DM-20..DM-25).
- **Stage context.** `useFixedStage()` returns `transform` (the scale and the offsets), `stage` (the
  size of the stage in force) and `orientation` (`"landscape" | "portrait"`). `orientation` is
  `portrait` only while the stage has a `portraitStage` and the host is taller than wide, so it
  always matches the stage in force. A device reads the orientation from the context to choose the
  layout of that stage and never reads the viewport itself (UI-04); the machine does not depend on
  it.
- **A change of orientation** (a window resized or a phone rotated across the square) switches the
  stage size, the scale and the orientation at once. The children of the stage stay mounted: they
  keep their state and only the layout they read from the context changes.
- **Unchanged.** Canvas sharpness, pointer mapping, the stage background and the 12-lead overlay
  stage (always 1920 x 1080, outside the device stage). Each stage of such a device states its own
  `pxPerMm` (see [Physical speeds](#physical-speeds)); a sweep speed never follows the window.

### Device image and hotspots

- **Art.** The device front is an SVG drawing (`devices/<id>/assets/device-front.svg`, shown by an
  `<img>`) placed at a fixed rectangle in the stage (`layout.image`, in stage px). Its view box is
  the rectangle of the `<image>` of `layout.svg`, and `layout.image` is that whole rectangle; the
  view box of `layout.svg` is the crop the stage shows. The drawing clips itself to the crop (a
  `clipPath` of the crop rectangle around the whole drawing), so it is transparent outside it and
  the page background shows there.
- **Hotspots** come from `layout.generated.ts` (see `device-sdk.md`); positions are never typed by
  hand. They are `<button>` elements (keyboard and screen-reader accessible) with `aria-label` from
  i18n, invisible except a focus ring.
- **Touch gestures (TI-01..TI-04).** The host of `FixedStage` switches off the browser's own touch
  gestures for everything inside it, so a finger held on a control stays a held key until it is
  lifted:
  - TI-01: `touch-action: manipulation`. No double-tap zoom; panning and pinch zoom of the page
    stay, and controls with `touch-action: none` keep it.
  - TI-02: `user-select: none` (the build adds the `-webkit-` prefix).
  - TI-03: `-webkit-touch-callout: none` (inherited).
  - TI-04: a `contextmenu` handler that calls `preventDefault()` without stopping the event.

  On a computer the only difference is that a right click over the device opens no browser menu;
  mouse and keyboard input is unchanged.

- **Developer page and query parameters.** `/dev/layout/<device-id>` outlines every hotspot of a
  device. The device page takes `?profile=<id>` and `?sound=off`; the latter is read once, a later
  change of the query does not unmute, and the menu of the page can turn the sound on (DM-07). The
  developer routes ship in every build on purpose: the end-to-end journeys and the landing pictures
  run against that same build. See [`apps/web/README.md`](../../apps/web/README.md), "Developer
  pages and query parameters".

### Device screen sub-stage

The logical size of a screen is its native resolution. The view of the device places its own
`SubStage` with that surface (`SCREEN_SURFACE` in `src/screen/layout.ts`) into the screen element of
its layout:

- `fit="contain"` (the default): one uniform scale, letterboxed if the aspect differs;
- `fit="fill"` (`SCREEN_FIT`, MonitorD3): one scale per axis and no letterbox.

The web app states the same surface and fit for the layout developer page in `devLayoutEntries`
(`screenElementId`, `screenSurface`, `screenFit`). A device whose layout view box is not 16:9 maps
it onto a stage rectangle of full height at the origin 0, 0, and a screen element of the aspect of
its surface fills its glass without a letterbox.

| Device     | Surface (logical px) | Screen element            | View box (units) on the stage (px)           | Screen on the stage (px)              | Stage px per logical px              |
| ---------- | -------------------- | ------------------------- | -------------------------------------------- | ------------------------------------- | ------------------------------------ |
| MonitorL15 | 640x480              | `display_area`            | 604 x 374 on 1744.17 x 1080                  | 882.43 x 653.74 at x 316.16, y 127.78 | not stated here                      |
| MonitorC3  | 640x480              | `monitor_area`, 4:3       | 586 x 416 on 1521.35 x 1080                  | 1045.73 x 784.30 at x 37.36, y 166.73 | 1.6339                               |
| MonitorB8  | 1280x1024            | `display_area`, 5:4       | the whole art, 1000 x 936, on 1153.85 x 1080 | 1038.46 x 830.77 at x 57.77, y 96.92  | 0.811301                             |
| MonitorD3  | 800x480              | `screen`, 545 x 309 units | the whole art, 1000 x 830, on 1301.20 x 1080 | 709.15 x 402.07 at x 155.24, y 135.32 | 0.88644 horizontal, 0.83765 vertical |

- The positions are those on the stages of ADR 0026 (origin 0, 0, whole-pixel offset); the scales
  did not change with them.
- MonitorD3: the `screen` element has the proportion 1.764 : 1, so the 800x480 surface is drawn with
  `fit="fill"` and the two scales differ by a ratio of 1.058 (D3-SCR-003, D3-SCR-120).
- Screen UI is Solid components positioned in the logical px of the device (640x480, 800x480 or
  1280x1024) plus canvases for waveforms.
- The MonitorD3 main screen is one SVG layer over its 800x480 surface (text in the 27 type classes
  of D3-SCR-089..115, vector symbols, separators, windows) and one `SweepCanvas` per waveform row,
  each exactly its trace band x 12..524 and the height of its row, in a layer that a panel cuts at
  y 191. The brightness overlay (D3-SCR-079) is the last element of the surface, over every screen.

### Canvas sharpness

Canvas backing size = logical size x stage scale x sub-stage scale x `devicePixelRatio`, re-created
when any factor changes. Drawing code works in logical px; the context transform handles the rest.
The sub-stage scale is the uniform scale of `fit="contain"` and the larger of the two axis scales of
`fit="fill"`, so a canvas in a stretched sub-stage is sharp on both axes.

### Physical speeds

`pxPerMm` is a constant of each device. Sweep speed in px/s = mm/s x `pxPerMm`; it is never derived
from the window width.

| Device     | `pxPerMm`            | From                                  | At 25 mm/s                              |
| ---------- | -------------------- | ------------------------------------- | --------------------------------------- |
| MonitorL15 | `93.6 / 25`          | L15-SCR-004                           | 93.6 logical px/s                       |
| MonitorC3  | `640 / 171`          | a screen 171 mm wide, C3-SCR-002      |                                         |
| MonitorB8  | `1 / 0.294`          | a panel pixel of 0.294 mm, B8-SCR-002 | 85.0 px/s                               |
| MonitorD3  | `800 / 152.4 = 5.25` | a panel 152.4 mm wide, D3-SCR-002     | 131.25 px/s; 52.5 px per mV at 10 mm/mV |

### Sweep waveforms

`SweepCanvas` (`@openresus/device-sdk/sweep`) draws erase-bar sweeps. It is a pure planner and a
thin renderer, so the same inputs give the same pixels.

- **Planner.** `planSweep(config, previous, nowMs)` returns drawing commands (`erase` rectangles,
  `polyline` runs, a `dashedLine`) and the state to pass to the next call. It never reads the clock,
  the viewport or the canvas. The write point is at `((nowMs - originMs) * speed) mod width`, with
  `speed = speedMmPerS * pxPerMm / 1000` px/ms. A gap of `eraseGapPx` moves ahead of it and erases
  the previous sweep.
- **Samples** come from `config.sample(t0Ms, count)` only, on the grid `k * 1000 / sampleRateHz`;
  the planner keeps a time and a sample index, never samples. Each frame draws the sample intervals
  since the last frame, so the picture depends on the time reached, not on the frame schedule.
- **Full redraw.** After a gap in time of nearly a sweep (hidden tab), backwards time, a new channel
  or a connection change, the sweep is redrawn in full from the samples.
- **Exact partial redraws.** Every segment is stroked on its own; erase rectangles are rounded to
  whole backing pixels; the canvas covers exactly the channel rectangle (nothing is clipped by
  code).
- **Disconnected channel.** Only a dashed baseline (`config.baseline`, dash pattern configurable:
  `disconnectedDash` 13/13 px, `zeroLineDash` 3/2 px).
- **Backing size.** `computeBackingSize` (logical size x stage scale x sub-stage scale x
  `devicePixelRatio`, rounded to whole pixels). The component reads the scales from the nearest
  `FixedStage` and `SubStage` (1 when absent), repaints on a `FrameScheduler` (default
  `requestAnimationFrame`) and takes the time from the injected `Clock`.

### Determinism for tests

- Screens render from (machine snapshot, patient snapshot, session time). With `FakeClock` and
  seeded RNG, Playwright screenshots at a 1920x1080 viewport (the stage at scale 1, centred) are
  stable.
- Animations use the injected clock: `requestAnimationFrame` only triggers repaint, the time value
  comes from the clock.
- The phase of a trace at a page time is a function of the session's own inputs only: the session
  seed (the waveform engine draws the seeded parts of every channel from it), the session time (0 at
  the first join of the session, then the monotonic clock of the server) and the page clock. No wall
  clock and no state shared between sessions reaches the samples. In the end-to-end setup every
  session gets the same seed, so a screenshot does not depend on the tests that ran before it
  (`docs/standards/testing.md`, "Order independence").

### Device page menu (DM-01..DM-17)

ADR 0031. Every device page (`/d/:code/:deviceId`, all five monitors) has a round menu button in the
bottom-left corner of the window. The menu belongs to the page, not to the device: no device
package, specification, machine, protocol message or server code knows it. DM stands for device
menu; the requirements have no device `conformance.md` and the tests carry the IDs.

| ID    | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DM-01 | `DeviceHost` draws a `<button>` named `Menu` (i18n) with `aria-haspopup="dialog"` and `aria-expanded` after the device stage and outside every stage, above the 12-lead layer: round, 44 x 44 px, 12 px (`--space-3`) from the left and bottom edges, a 20 px hamburger icon (decoration). Drawn while the device runs; not while joining, on a failed join, on a device that could not start or on the page "Disconnected from the training".                                                                            |
| DM-02 | Look (CSS Module, tokens only): `--color-overlay-background`, 1 px `--color-hairline`, icon `--color-text`, opacity 0.45 at rest and 1 on hover and `:focus-visible` (ring `--focus-ring-width` `--color-ink`); open: `--color-paper`, 2 px `--color-ink`, opacity 1. The transition uses `--motion-duration`.                                                                                                                                                                                                            |
| DM-03 | The button opens the shared `Dialog` with `presentation="adaptive"` (bottom sheet below 700 px of the overlay, centred at most 30 rem from 700 px), title `Menu`, close action `Close`. Esc, the close action and a click outside close it and return focus to the button. The device keeps running underneath.                                                                                                                                                                                                           |
| DM-04 | Under the title the line `<device name> · Training <code>`: the name from the device catalogue (`name`), the word from `deviceHost.picker.trainingLabel`, the code in `--font-mono` with letter spacing 0.12em.                                                                                                                                                                                                                                                                                                           |
| DM-05 | Four rows, at least 56 px high, 22 px icon, bold label: `Sound` (switch), `Change device` (chevron), `Home page` (chevron), `Leave training` (error colour, no chevron, 8 px more space above). The look is that of the picker row. Tab reaches them in this order.                                                                                                                                                                                                                                                       |
| DM-06 | `Sound` is one control with `role="switch"` and `aria-checked`; its name is `Sound`, the state word `On` / `Off` is shown beside it. Off: `audio.setVolume(0)`; on: `audio.setVolume(1)` and, when the service is locked, `audio.unlock()` in the same handler (a refused unlock is caught, logged and leaves the switch on). The dialog stays open.                                                                                                                                                                      |
| DM-07 | While the sound is off (switch or `?sound=off`) `Sound off` is shown at the top right and the unlock hint is hidden; turning the sound on removes the text, and the hint shows only if the service is still locked. With `?sound=off` the switch starts at `Off`. The state is not stored. An alarm tone that started while the service was locked (before the first gesture, or with `?sound=off`) sounds once the service is unlocked; the audio service keeps every continuous tone asked for while locked until then. |
| DM-08 | `Change device` closes the dialog and navigates to `/d/<code>` (the picker of the same training) without a question; the page's cleanup leaves the session as on any route change.                                                                                                                                                                                                                                                                                                                                        |
| DM-09 | `Home page` replaces the rows by a confirmation: `Go to the home page?`, the sentence with the code in mono, outline `Back` (back to the rows, focus on the row) and a filled error button `Leave`. `Leave` closes the dialog and goes to `/` (the route change ends the session client). Esc closes the whole dialog.                                                                                                                                                                                                    |
| DM-10 | `Leave training` shows the same kind of confirmation (`Leave the training?`, `Back`, filled `Leave`). `Leave` closes the dialog, calls `SessionClient.leave()` once (the `DeviceHost` is unmounted and the device disposed) and shows the page of DM-11 on the same address.                                                                                                                                                                                                                                              |
| DM-11 | The page `Disconnected from the training` (dark set of the device route): plain `AppHeader` without controls, h1, the line of DM-04, ink `Join again` (56 px), outline link `Home page` (48 px, `/`). `Join again` joins again with a new client and the same client id (`Joining the training…`, then the device or the failure page). No sound plays and no device runs meanwhile.                                                                                                                                      |
| DM-12 | Nothing new is sent: the only network effect of DM-09 and DM-10 is the socket disconnect of `leave()`. A removed device shows the failure page, not the menu.                                                                                                                                                                                                                                                                                                                                                             |
| DM-13 | The button's box intersects no hotspot of MonitorL15, MonitorC3, MonitorB8, MonitorD3 and no button or control of the MonitorG1 landscape stage at 1920 x 1080 and 1280 x 720. MonitorG1 portrait: DM-24.                                                                                                                                                                                                                                                                                                                 |
| DM-14 | Texts in `common.deviceHost.menu.*` in cs, en and uk; no literal user-visible text in components (UI-42).                                                                                                                                                                                                                                                                                                                                                                                                                 |
| DM-15 | The device-page baselines show no menu button: the captures pass `e2e/visual/hide-device-menu.css`, which hides `[data-testid="device-menu-button"]` (`visibility: hidden`).                                                                                                                                                                                                                                                                                                                                              |
| DM-16 | Baselines in `e2e/visual/device-menu.spec.ts`: the button at rest, the open menu, the sound off, the Leave confirmation, the left page (MonitorL15, 1920 x 1080), the bottom sheet at 390 x 844, MonitorG1 landscape at 1280 x 720 with the button at rest.                                                                                                                                                                                                                                                               |
| DM-17 | The axe check passes with the menu open, on both confirmations and on the left page; every text meets 4.5:1 in the dark set; the button, every row and every confirmation button show a focus ring.                                                                                                                                                                                                                                                                                                                       |

#### A free bar under the portrait stage (DM-20..DM-25)

ADR 0031 point 3. The portrait stage of MonitorG1 has no free area (G1-STG-018), so the menu button
would lie over the `Pacing` block. `FixedStage` therefore takes an optional `portraitReserveBottom`
and keeps a bar free at the bottom of the host while the portrait stage is in force. The stage
itself (390 x 844 stage px, every rectangle of its tables, `pxPerMm`) and the MonitorG1
specification do not change; only the scale at which the host shows the stage does.

| ID    | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DM-20 | `FixedStageProps.portraitReserveBottom` (optional, CSS px of the host, a finite number >= 0; a negative or non-finite value is 0). While the portrait stage is in force the transform is computed for the host minus that bar at the bottom: `s = min(hostWidth / stageWidth, (hostHeight - reserve) / stageHeight)`, the left offset centres the stage in the host width, the top offset centres it in the area above the bar, both with `roundStageOffset`. A host lower than the bar gives scale 0, as a 0 x 0 host does. The pure function is `computeReservedStageTransform` next to `computeStageTransform` (`normaliseStageReserve` makes the value usable). |
| DM-21 | The orientation is chosen from the whole host (`chooseStageOrientation`, G1-STG-003), never from the area above the bar, so a window near the square cannot switch back and forth. Without a `portraitStage`, or in landscape, the prop changes nothing: transform, offsets and DOM equal those of a stage without it.                                                                                                                                                                                                                                                                                                                                              |
| DM-22 | `useFixedStage` reports the transform in force (scale and offsets with the bar), so pointer mapping and canvas sharpness follow it; the stage size and `orientation` are unchanged. `FixedStage` stays the only code that reads the viewport (UI-04) and keeps the touch rules TI-01..TI-04.                                                                                                                                                                                                                                                                                                                                                                        |
| DM-23 | `DeviceHost` passes `portraitReserveBottom` = `PORTRAIT_MENU_BAR_PX` (68, `menu-bar.ts`) for every device with a `portraitStage` (MonitorG1): the button's 44 px (`--control-md`) plus `--space-3` (12 px) below and above it. The button keeps its corner position of DM-01 (12 px from the left and bottom) on every page; a test compares the constant with the two tokens.                                                                                                                                                                                                                                                                                      |
| DM-24 | MonitorG1 at a 390 x 844 window: the portrait stage is shown at `s = 776 / 844` (about 0.919), its bottom edge at most 776 px from the top, the 68 px bar under it is free, the menu button lies inside the bar and no G1 control intersects it (the portrait case of DM-13). At 390 x 912 the scale is exactly 1 and every rectangle of tables P0..P6 is at its stage position on the page.                                                                                                                                                                                                                                                                        |
| DM-25 | Baselines: the MonitorG1 portrait baselines (`*-390x844-*` of the MonitorG1 visual specs) show the screen with the bar free at the bottom; `device-menu.spec.ts` has two: MonitorG1 portrait at 390 x 844 with the button at rest in the bar, and with the menu open as a bottom sheet. The bar changes no pixel of the landscape stage or of a device with art.                                                                                                                                                                                                                                                                                                    |

Where the code lives: `apps/web/src/device-host/` (`MenuButton`, `DeviceMenu`, `MenuBody`,
`MenuRows`, `MenuRow`, `MenuConfirm`, `TrainingLine`, `LeftPage`, `use-sound-switch.ts`, the state
`left` of `use-device-session.ts`); the icons are in `menu-icons.tsx` next to them, so the landing
entry does not carry them (LB-01). A MonitorG1 in landscape has no free bar: the translucent button
lies over the bottom-left corner of the NIBP card.

## App pages: shared rules

### Routes

| Route                       | Page                               | Section                                                                    |
| --------------------------- | ---------------------------------- | -------------------------------------------------------------------------- |
| `/`                         | landing page                       | [Landing page](#landing-page)                                              |
| `/d/<code>`                 | the participant's picker           | [The participant's picker](#the-participants-picker-mp-20mp-37-sx-81sx-84) |
| `/d/<code>/<deviceId>`      | a device page                      | [Device pages](#device-pages)                                              |
| `/control/:sessionId/setup` | training setup                     | [Training setup](#training-setup-sx-53sx-85)                               |
| `/control/:sessionId`       | run screen                         | [Run screen](#run-screen)                                                  |
| `/dev/ui`                   | gallery of the base components     | [Tokens and base components](#tokens-and-base-components)                  |
| `/dev/layout/<device-id>`   | the hotspots of a device, outlined | [Device image and hotspots](#device-image-and-hotspots)                    |

`/control/:sessionId/setup` is the training setup, one page in every phase of the run (SX-53);
`/control/:sessionId` is the run screen in every phase. Both take the instructor token from the link
(`sessionStorage` per session, `#t=` fragment removed before join). The control link shown anywhere
is `/control/<sessionId>#t=<token>`.

### Tokens and base components

- Solid + CSS Modules + tokens in `apps/web/src/styles/tokens.css` (ADR 0021): a dark and a light
  colour set (`:root`, `:root[data-theme="light"]`), shape (`--radius-sm/md/card/pill`,
  `--border-width` 1 px), control heights (`--control-sm/md/lg`, 36 / 44 / 56 px), the type scale
  and the state tints.
- App spacing, type and targets are `rem`. The device-host tokens stay in `px`.
- The base components in `apps/web/src/ui/` own their CSS; a screen composes them and never restyles
  them (a variant is a prop).
- The gallery `/dev/ui` shows every component in both themes.

### Theme

Every app route follows the viewer's theme (`withRouteTheme("viewer", ...)`, one toggle in the page
header), the participant's picker `/d/<code>` included (MP-20, ADR 0028). Only the device pages
`/d/<code>/<deviceId>` and `/dev/layout/**` are dark (ADR 0021 point 2).

### Breakpoints and motion

ADR 0013, ADR 0021.

- `--split` at 1100 px, `--wide` at 1360 px and `--large` at 1600 px. Below 1100 px is the compact
  base. Custom media are expanded by PostCSS.
- The root font size is 100 % at every width.
- The 500 px and 700 px widths are container queries, not custom media (UI-22, see
  [Layout](#layout-mx-90mx-93)).
- `prefers-reduced-motion` sets the motion token to 0 ms; otherwise it is 150 ms.

### Targets and bar heights

Targets are at least 44 px (`--control-md`), primary actions 44 px (`--control-lg`, 56 px, for a
large one), accent-coloured with bold text. The header is 60 px (`--header-height`) and the dock
6.75 rem (`--bar-height`, RS-04), both as `rem`.

### Modals (CR-05)

ADR 0021 point 5.

- A dialog or sheet is an open `dialog` in a scrim layer of its own (`ui/Dialog.tsx`, mounted
  outside the screen with a portal) that covers the whole window with `--color-modal-scrim`.
- The header, the strips and bars under it, the content and the dock carry `data-modal-inert` and
  are `inert` while a surface is open (`ui/modal-stack.ts`), as is a surface below another. Tab
  cycles through the top surface only.
- Every dialog and sheet closes with ×, Escape and a click outside (pointer down and click on the
  scrim); focus returns to the opener.
- A sheet comes up from the bottom below 700 px (rounded top corners, at most 88 % high), is centred
  from 700 px and opens from the right at 36 rem, full height, from `--split`.
- Menus get no scrim and use `position: fixed`; a menu is placed after it is inserted and clamped to
  the window on both axes (FX-01).

### Storage

| Key                                           | Store            | Holds                                                                                                            |
| --------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `openresus.controlPanel.tab.v1`               | `localStorage`   | the shown view of an older version; neither read nor written (MX-90), a value left there is ignored              |
| `openresus.controlPanel.units.v1`             | `localStorage`   | `{ etco2: mmHg \| kPa, temperature: C \| F, bloodPressure: mmHg \| kPa }`, Zod-validated, defaults mmHg, C, mmHg |
| `openresus.controlPanel.changeTime.v2`        | `localStorage`   | 0 / 30 000 / 60 000 / 120 000 ms or a custom time for preset and vital transitions                               |
| `openresus.controlPanel.closeAfterEntry.v1`   | `localStorage`   | `true` or `false`, "Close after recording" of the event sheet, on unless `false`                                 |
| `openresus.controlPanel.pendingDevices.v1`    | `sessionStorage` | the pending monitor slots of this tab (PV-07)                                                                    |
| `openresus.controlPanel.token.v1.<sessionId>` | `sessionStorage` | the instructor token, in `sessionStorage` only                                                                   |

The control link carries the token in `#t=`, and the page removes that fragment before it joins. The
keys of the run screen are listed in [Layout](#layout-mx-90mx-93) (MX-90).

### Accessibility and contrast

WCAG 2.2 AA. Every colour state also has a word. Focus is visible. Actions are keyboard reachable.

Contrast of the tokens, measured with the WCAG relative-luminance function (normal text at least
4.5:1, the border at least 3:1):

| Colour on        | `#111417` bg | `#1b2025` surface | `#262c33` raised |
| ---------------- | ------------ | ----------------- | ---------------- |
| text `#f1f3f5`   | 16.61        | 14.75             | 12.67            |
| muted `#aab2bb`  | 8.62         | 7.65              | 6.57             |
| danger `#ff8a80` | 8.10         | 7.19              | 6.17             |
| warn `#ffcc66`   | 12.39        | 11.00             | 9.45             |
| ok `#7ad9a0`     | 10.79        | 9.58              | 8.23             |
| focus `#ffd166`  | 12.82        | 11.38             | 9.77             |
| border `#76808b` | 4.60         | 4.09              | 3.51             |

Selected text on selected background (DS-02): dark `#c9d7ff` on `#263252` is 8.82:1, light `#1d4aa8`
on `#e3ebfb` is 6.75:1.

Vital parameter colours on surface `#1b2025` and on their tint (VT-01):

| Colour                          | on surface | on own tint |
| ------------------------------- | ---------- | ----------- |
| HR `#74c62c` / tint `#2b3e26`   | 7.70       | 5.42        |
| SpO2 `#95c0e8` / tint `#313d48` | 8.58       | 5.81        |
| CO2 `#f69b39` / tint `#423629`  | 7.55       | 5.40        |

Text `#f1f3f5` on raised `#262c33` is 12.67:1 (already in the first table).

Light set vital colours (DS-03) on surface `#ffffff` and on their tint (the icon on the tint is
non-text, 3:1):

| Colour                          | on surface | on own tint |
| ------------------------------- | ---------- | ----------- |
| HR `#3d7a10` / tint `#dce7d4`   | 5.26       | 4.12        |
| SpO2 `#2a6aa8` / tint `#d9e4ef` | 5.64       | 4.37        |
| CO2 `#b0560a` / tint `#f1e1d3`  | 5.02       | 3.93        |

## Shared components

### Paper components (LK-01..LK-12)

The building blocks of the paper look of the landing page, the picker and the setup (black ink on
plain paper, hairlines instead of raised surfaces), shared and never restyled by a page.

- **Tokens (LK-01).** Additions only, in both sets of `tokens.css`: `--color-paper`, `--color-ink`,
  `--color-on-ink`, `--color-ink-muted`, `--color-hairline`, `--color-field-border`,
  `--color-error`, `--color-disabled-surface`, and `--focus-ring-width` (3 px) and
  `--focus-ring-offset` (2 px). `tokens.test.ts` checks their contrast in both sets.
- **Variants of existing components.**
  - `Button` `ink` with a busy spinner (LK-02).
  - `TextField` `code` (LK-03).
  - `AppHeader` `plain` (LK-05): 60 px, the logo tile (LL-41) and the name as text, no bar and no
    hairline, no side padding: the page's column sets width and padding.
  - `LanguageSwitch` `globe` through `Select` `globe`, and `ThemeToggle` `icon` (LK-05).
  - `Dialog` `presentation="adaptive"` (LK-09): a bottom sheet below 700 px of the overlay, a
    centred dialog of at most 30 rem from it, a text close action with an × icon.
- **New components**, with the stroke icons in `ui/paper-icons.tsx`.
  - `ChoiceGroup` (LK-04): radio group, roving focus, `onIntent`, optional `compact` options and a
    grid of its own from `--wide`.
  - `LinkButton` (LK-06): button or link.
  - `Disclosure` (LK-07): toggle with a chevron, content mounted only while open.
  - `InlineAlert` (LK-08): `error` alert or `status`.
- **Variants of the setup (SX-18).** The gallery shows both (`PaperButtonSamples.tsx`,
  `StatusSamples.tsx`).
  - `Button` `outline`: a 2 px `--color-ink` border on `--color-paper`, `--control-md` 44 px high,
    15 px semibold, the ink ring; disabled and busy on `--color-disabled-surface` with a hairline
    border.
  - A `size` of `QrCode`: `default` 128 px, `medium` 160 px, `large` 200 px.
- **Variants of the scenario list (SX-34).**
  - `TextField` `search`: a 2 px `--color-field-border` box on `--color-paper` with a magnifier and
    a `placeholder`, 52 px high, 48 px from `--split`, the ink ring around the box.
  - `ChoiceGroup` `rows`: full-width rows of at least 68 px with a muted `description` under the
    label and `selectedText` for assistive technology on the chosen option.
  - `Disclosure` `card` (one bordered card, the head 52 px with the label, a muted `meta` count, an
    optional `description` and `leadingIcon`, and the chevron) and `row` (between two hairlines, an
    underlined label and a muted line).
  - `ChoiceGroup` also builds its buttons by index, so new option objects keep the focus.
- **Split parts.** `Disclosure` is split into `DisclosureToggle` and `DisclosureRegion` (the page
  may put the region elsewhere than next to the toggle; `Disclosure` is both). `Button` has the prop
  `spinner` (a busy `ink` button without a spinner). The `code` `TextField` asks the keyboard for no
  autocorrection, a text layout and a "go" key.
- **Focus ring.** The paper controls have no raised surface and keep the ink ring (3 px in
  `--color-ink`) on their own; the existing variants keep UI-25, UI-26 and `--color-focus`.
- **Gallery.** The gallery shows the components in `PaperSamples.tsx` and its own header is the
  plain header. `e2e/journeys/dev-ui.spec.ts` measures sizes, the header at 360 px, the dialog
  placement, the ring and axe in both themes (LK-10, LK-11). Two samples are shown without a page
  around them (LK-12): the busy `ink` button without a spinner (disabled, `aria-busy`, no spinner,
  56 px) in `PaperButtonSamples.tsx`, and the split disclosure (a `DisclosureToggle` and its
  `DisclosureRegion` apart with a muted line between them, closed by default) in
  `PaperTextSamples.tsx`; the Tab order of LK-11 includes the split toggle.
- **Entry budget (LB-06).** The landing entry imports `Button`, `TextField`, `Select`,
  `ThemeToggle`, `AppHeader`, `Dialog`, `LinkButton`, `Disclosure` and `InlineAlert`, so their CSS
  is in the entry budget.

### Run-screen building blocks (MX-01..MX-09)

ADR 0030. The shared pieces of the run screen, in `apps/web/src/ui/`, drawn from the tokens only.

- **`Fader` (MX-01, MX-02).** `fader-math.ts` holds the pure position, snap, clamp and decimals
  maths and `fader-gestures.ts` the pointer and key handlers.
  - Role and props: a `role="slider"` with `aria-valuemin/max/now/valuetext` and `aria-orientation`,
    `orientation` `vertical` or `horizontal`, `min`, `max`, `step`, `largeStep`, `decimals` and a
    `tone` (`sent` in `--color-ink`, `draft` and `trend` in `--color-warn`, `disabled` muted,
    `aria-disabled`, out of the Tab order).
  - Input: a press sets the value at that point and a drag follows it with the pointer captured,
    snapped to `step` and clamped. `onInput` runs for every changed value, `onCommit` on release (a
    browser cancel ends the drag the same way) and after each key press that changes the value.
    Arrows move one step, PageUp and PageDown one large step, Home and End the limits.
  - Look: the track is a hairline box on `--color-paper` filled from `min`, with a 4 px line at the
    value and the `max` label at the top (vertical) or the right (horizontal) and `min` below or
    left in the mono small type. A vertical track grows with its container and is never below 5 rem
    (80 px), a horizontal one is 24 px high in a hit area of 44 px. The focus ring is the 3 px ink
    ring around the track.
- **`SensorSwitch` (MX-115).**
  - One `button role="switch"` across the whole card, 56 px high and full width, radius 10 px, gap 4
    px, padding 6 px 4 px, a 1 px hairline edge, a 36 x 20 px track with a 16 px knob and the label
    under it (11 px bold, one line, cut with an ellipsis; its text is the accessible name).
  - States: `checked` is the ok tint with an ok border, `pending` busy (`aria-busy`, not operable),
    `disabled` muted, a hover tint and the 3 px ink focus ring around the card. The state is a word
    in a visually hidden description beside the button (`stateText`, UI-32).
  - `variant="placeholder"` is a dashed card of the same size with a text and no control.
  - The shared `Switch` stays for its other users.
- **`Button` `variant="chip"` (MX-04).** A pill at least 44 px high whose label is cut with an
  ellipsis. Props: `tone` `ok`, `neutral` or `danger` for the leading dot, `chevron` (the shared
  down chevron turned to the right), `attention` for a 2 px danger border and a danger dot, `mono`
  for the training code (UI-33). The chip's parts (dot, label, chevron) and the panel of the dialog
  are selected by element and attribute (`data-tone`, `data-attention`, `data-mono`,
  `data-presentation="panel"` on the layer) rather than by new class names: the class maps of
  `Button.module.css` and `overlay.module.css` are in the landing entry, which the guards of
  `landing-performance.spec.ts` measure (LB-06).
- **`Toast` and `ToastHost` (MX-05, `Toast.tsx`).** The polite toast of `LiveRegion.tsx` serves the
  copy buttons.
  - A box with a text and a 44 px × button, `tone` `neutral` (`role="status"`, ink box) or `danger`
    (`role="alert"`, paper box with a 2 px error border and an alert symbol).
  - It closes itself after `durationMs` (default 5000) measured on the injected `Clock` (without a
    clock it stays until ×) and clears its timer when it leaves.
  - The host shows one toast at a time (a request with a newer `id` replaces the shown one and
    starts its own timer), centred at the bottom of its containing block above `--toast-inset`, at
    most 36 rem wide.
- **`Dialog` `presentation="panel"` (MX-06).** On the existing modal mechanism (inert page, Escape,
  ×, click outside, focus back to the opener): the paper surface from the right edge, full height
  and 38.75 rem (620 px) wide but never wider than the window from 700 px of the overlay, covering
  the window below 700 px, with the title row and the × button and a body that scrolls.
- **`IconButton` `size="compact"` and `SlidersIcon` (MX-07).** A 32 x 28 px box whose target is 44 x
  44 px by a pseudo element. The icon is in `ui/run-icons.tsx`, a module of its own so that the
  landing entry, which carries `paper-icons.tsx`, does not carry an icon only the run screen draws
  (LB-06).
- **Gallery.** It shows every piece in both themes (`gallery/Run*Samples.tsx`, texts in
  `controlPanel.ui.gallery.run.*`).

Tests: `fader-math.test.ts`, `Fader.test.tsx` (MX-01, MX-02), `SensorSwitch.test.tsx` (MX-115),
`Button.test.tsx` (MX-04), `Toast.test.tsx` (MX-05), `Dialog.test.tsx` (MX-06),
`IconButton.test.tsx` (MX-07); `e2e/journeys/dev-ui.spec.ts` measures the sizes and runs axe in both
themes (MX-01..MX-08) and `e2e/visual/gallery.spec.ts` holds the baselines (MX-08).

### App header (LS-01, LS-08)

`ui/AppHeader.tsx` is the one header of the landing page, the setup, the run screen and the gallery.
The run screen uses the `run` variant, whose slots are those of
[Header (MX-71..MX-73)](#header-mx-71mx-73).

**Slots (LS-01)**, in order:

1. A leading slot: the way back of a page with a bar header. The `plain` variant has none, so the
   setup has its way back "← Home" in its navigation row (SX-03).
2. The logo tile: an ECG line in `--color-bg` on a `--color-text` tile, 44 px. On a phone a header
   with a leading slot hides the tile, so the way back and the page title stay whole from 360 px.
3. "OpenResus".
4. A page title (`h1`, muted, wrapping to a second line when it is long; the setup has none, its
   title stands under the `plain` header, SX-03) or a free context (the patient state button of the
   run screen).
5. Status chips (the pacing chip, the ended-run label).
6. The session code pill (mono, `--radius-pill`).
7. Controls that show from 700 px (the theme toggle).
8. Controls at every width (social links, language, About, the "More" menu).

**Bar.** It spans the window, is exactly `--header-height` (60 px) high with a hairline under it and
never wraps. Its content is as wide as the window (run screen), 75 rem (landing page) or 51.25 rem
(setup and connection, the column of the cards); the side padding is `--app-space-4`, 1.25 rem from
`--wide`.

**Narrow header.** The header is its own container (`container-type: inline-size`): from 700 px
(`@container`, UI-22) it shows the app name, the code pill and the wide controls; below it only the
logo, the context and the narrow controls, so the same header fits 360 px on every page. The "More"
menu of the run screen and of the setup offers "Light / Dark theme" below 700 px (`themeItem`,
CR-28). A page that needs the room a hidden item took offers it elsewhere (the setup connection step
shows the code large; the landing page has the headline).

**The `plain` variant (LL-01, LL-41).** The landing page uses it; the setup header and the header of
the monitor picker are the same `plain` header. It has the ECG logo tile (decoration, `aria-hidden`)
before "OpenResus" as text at every width, the language select with a globe and the theme as a 44 px
icon button, no About button and no social link. The tile is 32 px high and wide and the gaps of the
row are 8 px, so the row needs 326 of the 328 px that 360 px leaves in cs, en and uk and the
controls stay at the end of the row.

**A header box narrower than 326 px (LS-08).** In a window below 358 px (320 px leaves 288 px) the
`plain` header leaves out the logo tile (`@container (max-width: 325.98px)` of
`AppHeader.module.css`, decoration, `aria-hidden`), so the name, the language select (142 px) and
the theme button (44 x 44 px) stay whole in one row in cs, en and uk, both themes, and the page does
not scroll sideways from 320 px (MP-35, LL-53). From 326 px nothing changes.

Tests of LS-08: `ui/AppHeader.test.tsx`, `landing.spec.ts`, `join-device.spec.ts`.

### InfoTip (PO-05)

`ui/InfoTip.tsx`: a 28 px round quiet icon button (ⓘ, 18 px) with a 44 px target.

- A tap, click, Enter or Space toggles a non-modal panel under it (`role="note"`, `--color-raised`,
  `--color-border`, 10 px radius, `--shadow-card`, 340 px at most, 14 px text, moved inside the
  window sideways and opened above the button when there is no room below).
- Escape, a second tap or a click outside closes it and gives the focus back to the button (after a
  click outside only when the click took the focus nowhere).
- `aria-expanded` and `aria-controls` are on the button. Nothing opens on hover; at most one tip is
  open per screen.
- An optional quiet action ("More…") closes the tip before it acts.
- The gallery has a sample.

### Notice pages (RS-03)

`shell/NoticePage` draws four pages: connecting, refused, missing link, ended. The start failure of
the device page is only centred.

Layout: centred in the page, text centred, at most 22 rem wide, `--app-space-4` apart: the spinner
of `RouteBusy` (connecting) or a 48 px round badge with a 22 px stroke icon (refused: a cross on the
danger tint, missing: a link on the warn tint, ended: a check on the success tint), the title, one
muted line (`controlPanel.shell.*Hint`; the ended page says that the debriefing of the training can
no longer be opened) and the secondary link "Back to the start" (44 px; not while connecting).

## Landing page

### First screen (LL-01..LL-19, LL-40..LL-44)

The first screen offers two actions and nothing more, in the paper look, built from the shared `ui/`
components and laid out by CSS Modules only (`LandingPage`, `LandingActions`, `LandingBottomRow`,
`JoinSessionSection`, `CreateSessionSection`).

**Order and Tab order (LL-02, LL-17):**

1. The `plain` `AppHeader` (language, theme).
2. The `h1` "Acute care training on any screen".
3. The code group: the visible label "Training code", the `code` `TextField` and the `ink` "Connect"
   in one row, the join error under the row.
4. A hairline.
5. "New training": the `ink` button across the column, 56 px, the same weight as "Connect". Busy:
   disabled with a spinner and "Creating the training…" inside a `role="status"`. The create error
   stands under it.
6. The disclaimer.
7. A hairline.
8. The bottom row: "How it works" as a `LinkButton` with a chevron that points down, a control that
   scrolls and opens nothing (LL-43), and "About" as a `LinkButton`.
9. The line "Open source · GPL-3.0", a 44 px link to the repository in a new tab (LL-14).
10. The two text links "Instagram" and "Facebook" to the project's pages (LL-45, LL-49..LL-54,
    [Social links](#social-links-ll-45-ll-49ll-54)).

**Link addresses (LL-40).** The addresses are set in `SOCIAL_LINKS` (`ui/repository-link.ts`), the
one place for them, read by the bottom row and by the About dialog; the repository is found by its
id `github`, not by its position. No production module of `ui/` imports `landing/`, `control-panel/`
or `device-host/` (LL-40, `ui/ui-boundary.test.ts`). An empty repository address would turn the line
into plain text and drop the link of the About dialog.

**Layout (LL-03, LL-04, LL-12).**

- Below `--split` the page is one centred column of at most 440 px (side margin 16 px at 360 px and
  24 px from 390 px, a fluid value, no new breakpoint), the free space above the actions, which sit
  at the lower edge.
- From `--split` a middle band of two equal columns and a 72 px bottom bar: the `h1` at 56 px on the
  left, the action block of at most 440 px on the right, its top placed as if the idle block were
  centred and growing downwards, so an error line moves nothing above it.

**Height (LL-05).** The first screen is at least as high as the window below the header
(`min-height: calc(100dvh - var(--header-height))`) and the page scrolls inside the window, so there
is no document scroll at 390 x 844, 1280 x 800 and 1180 x 820; on a lower window the free space
shrinks first, then the page scrolls.

**The section under the first screen (LL-42..LL-44).** "How it works" is always on the page (LL-42).

- Under the first screen stands the hairline of the section from the first paint, which makes the
  page scroll by that one pixel so a window with classic scroll bars has its scroll bar from the
  start. Its content mounts after the first screen has painted (`landing/steps-section.ts`: an idle
  callback with a time limit, a 300 ms timer where there is none, and at once on the first wheel
  turn, touch move, scrolling key or scroll, or on the control), so the first screen moves nothing
  and the page is not scrolled (LL-44).
- The control scrolls smoothly to the section (it jumps with `prefers-reduced-motion: reduce`) and
  then moves the focus to its heading, an `h2` for assistive technology (visually hidden,
  `tabindex="-1"`, not in the Tab order), without scrolling again and without changing the address
  (LL-43).
- The code of the section (["How it works"](#how-it-works-ll-20ll-34)) is in the landing entry and
  only mounts later, so it counts in the script and style budgets of LB-06. A fresh load requests no
  picture: each `<img>` gets its `src` and `srcset` only when its box comes near the viewport.

**Code field (LN-28..LN-30).** The field has no `maxlength` and also takes a device link
(`<scheme>://<host>/d/<code>`, optionally with a device id). While typing, a value of letters and
digits is cut at six characters and any other value (a scanned link) is kept up to 200 characters
(LN-28). `landing/device-link.ts` reads the code from such a value (LN-29). Enter or "Connect"
replaces a link by its code and looks it up like a typed code; the device id is ignored and nothing
submits on its own (LN-30).

**About.** The shared `AboutDialog`, also opened from the control panel's "More" menu: the adaptive
`Dialog` (a bottom sheet below 700 px, a centred dialog from it) with "OpenResus", "Version
{version}", the licence sentence, the line "Copyright (C) 2026 David Sykora", the same in every
language, the disclaimer, when the repository address is set "OpenResus on GitHub", and "Third-party
licences", which opens `/THIRD-PARTY-NOTICES.txt` in a new tab.

**After an action.** After "New training" or "Connect" succeed the next route shows its busy and
failure states (`RouteStatus`, LB-02).

Requirement to test map:

| ID                  | Tests                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| LL-01               | `landing/LandingHeader.test.tsx`, `landing/LandingPage.test.tsx`, `landing.spec.ts`                  |
| LL-02               | `LandingPage.test.tsx`, `landing.spec.ts` (Tab order)                                                |
| LL-03, LL-04, LL-05 | `landing.spec.ts`                                                                                    |
| LL-06..LL-10        | `landing/session-actions.test.tsx`, `ui/TextField.test.tsx`, `ui/Button.test.tsx`, `landing.spec.ts` |
| LL-11               | `LandingPage.test.tsx`, `landing.spec.ts`                                                            |
| LL-12               | `LandingPage.test.tsx`, `ui/Disclosure.test.tsx`, `landing.spec.ts`, `landing-performance.spec.ts`   |
| LL-13               | `ui/AboutDialog.test.tsx`, `landing/LandingPage.test.tsx`, `landing.spec.ts`                         |
| LL-14               | `landing/LandingBottomRow.test.tsx`, `ui/repository-link.test.ts`                                    |
| LL-40               | `ui/repository-link.test.ts`, `ui/ui-boundary.test.ts`                                               |
| LL-15               | `landing/design-system-css.test.ts`, `landing/landing-design-system.test.tsx`                        |
| LL-16               | `landing/landing-entry.test.tsx`, `pnpm i18n:check`                                                  |
| LL-17               | `landing.spec.ts`                                                                                    |
| LL-18               | `landing-performance.spec.ts`                                                                        |
| LL-19               | `e2e/visual/landing.spec.ts`                                                                         |

### Social links (LL-45, LL-49..LL-54)

The entry budget is guarded by `landing-performance.spec.ts` (LB-06).

| ID    | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Tests                                                                          |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| LL-45 | `SOCIAL_LINKS` holds `github`, `instagram` and `facebook` (`SocialId`) with the addresses `https://www.instagram.com/openresus.training/` and `https://www.facebook.com/profile.php?id=61586988248593`; the About dialog still shows only the repository of them.                                                                                                                                                                                                                                                                                                                  | `ui/repository-link.test.ts`                                                   |
| LL-49 | Each link is an `<a>` with `target="_blank"` and `rel="noopener noreferrer"`; a link whose address is empty is not drawn; with both empty the grid drops the social column, so no gap is left; the page requests nothing from either network.                                                                                                                                                                                                                                                                                                                                      | `LandingBottomRow.test.tsx`, `landing.spec.ts`                                 |
| LL-50 | Tab order: "How it works", "About", "Open source · GPL-3.0", Instagram, Facebook (the grid places them; DOM order is the Tab order); the first screen has exactly three links.                                                                                                                                                                                                                                                                                                                                                                                                     | `LandingBottomRow.test.tsx`, `landing/LandingPage.test.tsx`, `landing.spec.ts` |
| LL-51 | The first-screen baselines of `e2e/visual/landing.spec.ts` that show the bottom row are updated alone (TE-10).                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `e2e/visual/landing.spec.ts`                                                   |
| LL-52 | Text links: `<a>` elements whose visible text, "Instagram" and "Facebook" in cs, en and uk (the keys `landing.social.instagram` and `landing.social.facebook`), is the accessible name, with no glyph and no separate label, each at least 44 px high (`--target-min`) and in the look of "About" (`--color-ink`, underlined, 600 weight, 15 px from `--split`, 13 px, the size of the open-source line, on a phone), the focus ring of the open-source line.                                                                                                                      | `LandingBottomRow.test.tsx`, `landing.spec.ts`                                 |
| LL-53 | Layout: from `--split` the 72 px bar reads "How it works", free space, "Open source · GPL-3.0", Instagram, Facebook, "About" with the column gap of 24 px between every item; below `--split` the first row is "How it works" and "About" and the second row holds Instagram, Facebook and the open-source line in that order, 16 px apart, the label of "How it works" may wrap inside its cell and the links and "About" keep their size on one line; at 320, 360 and 390 px in cs, en and uk nothing wraps out of its row and the page does not scroll sideways (LL-05, MP-35). | `LandingBottomRow.test.tsx`, `landing.spec.ts`, `e2e/visual/landing.spec.ts`   |
| LL-54 | The layout changes no order: the Tab order is that of LL-50 and the first screen has exactly three external links.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `LandingBottomRow.test.tsx`, `landing/LandingPage.test.tsx`, `landing.spec.ts` |

### "How it works" (LL-20..LL-34)

- **Content.** The section (`LandingPage`: a block with a hairline on top and the frame of the page,
  `LandingHowItWorks`, `HowItWorks`, `HowStep`, `FeatureList`) holds, in order, the intro paragraph
  (`landing.hero.lead`), an `ol` of the four steps and the closing block (a hairline, the licence
  sentence and the disclaimer, nothing else).
- **Widths.** Phone side margins are those of the frame of the page (16 px at 360 px, 24 px from 390
  px, 96 px from `--split`). Below `--split` the content is the centred column of at most 440 px of
  the first screen with 40 px between its blocks and 56 px between steps; from `--split` it is as
  wide as the frame (at most 1392 px with the padding) with 56 px and 80 px.
- **A step** (`li`) is a number in an outlined circle (32 px, 36 px from `--split`, a 2 px outline
  in the text colour, `aria-hidden`) beside the `h3` (21 px, 26 px), the sentence, the picture block
  (picture and, for steps 2 and 3, its selector) and the bullets (plain discs; step 3's nine short
  items in two columns, the last across both); no card, no rail.
  - Below `--split` the order of the DOM is the visual order, so the Tab order per step is the
    picture button, then the selector.
  - From `--split` the step is a grid of two equal columns with a 64 px gap aligned to the top, the
    heading, the sentence and the bullets in the left column and the picture block in the right one
    (it spans every row, the last row takes the spare height).
- **Selectors.** The shared `ChoiceGroup` (a radio group) with a visible label ("Monitor model",
  "Part of the control panel", MX-111).
  - Models: the five model options in rows of three and two (3 + 2, equal widths, 48 px) below
    `--split`, still 3 + 2 (44 px) from `--split` until `--wide` and five in a row (44 px) from
    `--wide`. Between 1100 and 1359 px an option of four columns is about 99 to 130 px wide,
    of five columns about 78 to 102 px, too narrow for the check icon and "MonitorL15" on one line,
    so the 3 + 2 keeps the larger option. From `--wide` and on a phone the model selector is `dense`
    (the caption size token, 12 px) so the label stays on one line in the 100 px of an option;
    `ChoiceGroup` has the five-column mode `columnsWide={5}` and the `dense` option for it.
  - Parts of the control panel: "Patient", "Monitor", "Scenario" (the run screen, the panel
    "Monitor" and the panel "Tasks"; option ids in `PANEL_VIEWS`) in three equal columns at every
    width.
  - Both groups are `compact` (6 px side padding, 4 px between the check icon and the label) so no
    label breaks inside a word with any option chosen.
  - Arrow keys, Home and End move the choice and the focus, Tab enters at the chosen option, and
    hover or focus on an option fetches its picture once (LL-28).

Requirement to test map:

| ID           | Tests                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| LL-20, LL-21 | `landing/HowItWorks.test.tsx`, `landing.spec.ts`                                                            |
| LL-22        | `landing.spec.ts`, `landing/design-system-css.test.ts`                                                      |
| LL-23        | `HowItWorks.test.tsx`, `step-features.test.ts`, `landing.spec.ts`                                           |
| LL-24        | `landing/picture-css.test.ts`, `EnlargeablePicture.test.tsx`, `landing.spec.ts`, `landing-pictures.spec.ts` |
| LL-25        | `picture-css.test.ts`, `landing.spec.ts`, `landing-pictures.spec.ts`                                        |
| LL-26, LL-27 | `HowItWorks.test.tsx`, `landing.spec.ts`                                                                    |
| LL-28        | `HowItWorks.test.tsx`, `picture-preload.test.ts`, `landing.spec.ts`, `landing-performance.spec.ts`          |
| LL-29        | `picture-sizes.test.ts`, `LazyPicture.test.tsx`, `landing-pictures.spec.ts`, `landing-performance.spec.ts`  |
| LL-30        | `LazyPicture.test.tsx`, `landing-pictures.spec.ts`                                                          |
| LL-31        | `EnlargeablePicture.test.tsx`, `landing-pictures.spec.ts`                                                   |
| LL-32        | `landing-performance.spec.ts`                                                                               |
| LL-33        | `design-system-css.test.ts`, `picture-css.test.ts`, `landing.spec.ts` (axe)                                 |
| LL-34        | `e2e/visual/landing.spec.ts`                                                                                |

### The landing pictures (LL-24..LL-32, LN-20..LN-27)

The pictures of "How it works" come from the set that `tools/landing-pictures` renders
(`apps/web/src/landing/pictures/`, `docs/assets.md`): five views in each theme and each of the three
languages (`en`, `cs`, `uk`) at 640, 1280 and 1800 px, four device fronts (MonitorC3, MonitorL15,
MonitorB8, MonitorD3) and the screen of MonitorG1 (1280 x 720, 16 to 9, opaque, not framed in a
housing) at 640 and 1280 px.

- **The setup picture (SX-49, SX-83).** `session-setup` shows the page "Training setup" (one centred
  720 px column) at the capture size of 1440 x 900 at density 2, scrolled to the top, with the
  scenario Anaphylaxis chosen through the inline list of the section Scenario (one tap on its row),
  so the card "Chosen scenario" stands there with its "Scenario preview" open, and no device
  connected, so the device section holds the code and the QR code; the loopback warning of the
  capture address is hidden before the shot; the step 1 alt text `landing.steps.pictures.session`
  says so in cs, en and uk. The set stays inside the budget of LN-27 and the entry budget of LB-06
  (SX-50).
- **The panel pictures (MX-110, MX-111).** The three panel pictures show the one run screen:
  `panel-patient` is the run screen at 1440 x 900 just after the first adrenaline (ventricular
  fibrillation, CPR running, the dock, the phase strip and the desk), `panel-devices` the panel
  "Monitor" open from the monitor chip and `panel-scenario` the panel "Tasks" open from the button
  of the strip; `panel-debriefing` is the debriefing in the frame, opened through "More ›
  Debriefing" at the end of the run. `tools/landing-pictures/capture/panel-pictures.ts` takes them
  through the one screen with the page objects of `e2e/pages`. The selector of step 3 keeps its
  three options and the file ids (`PANEL_VIEWS`, `panel-patient`, `panel-devices`,
  `panel-scenario`); its label is "Part of the control panel" and the options read "Patient",
  "Monitor", "Scenario" (`landing.steps.pictures.tabPatient`, `tabDevices`, `tabScenario`). The alt
  texts name the run screen, the panel "Monitor" and the panel "Tasks"
  (`landing.steps.pictures.panelPatient`, `panelDevices`, `panelScenario`). Tests:
  `landing/HowItWorks.test.tsx` and `landing.spec.ts` (LL-27, MX-111), `landing-pictures.spec.ts`
  (MX-111 in three languages, the failed option), `landing/pictures.test.ts` and
  `tools/landing-pictures/src/committed-set.test.ts` (the set and its limits, MX-110).
- **Which file.** `landing/pictures.ts` maps a view, the theme of `useThemeChoice()` and the
  language of the translator (Czech for `cs`, Ukrainian for `uk`, English for any other) to the
  files; a toggle of the theme or the language changes the source of the picture, not the media
  query. The glob of the files gives the addresses only, so nothing is requested until an `<img>` or
  a preload uses one.
- **When.** The section mounts after the first screen has painted, not before (LL-44). A fresh load
  builds no `src` and no `srcset` of any picture, so no picture is requested before a box comes
  near. `LazyPicture` sets `src` and `srcset` only when its box has been in the viewport
  (`IntersectionObserver`), so the browser's own lookahead for `loading="lazy"` cannot fetch a
  picture below the fold; the attribute stays on the `<img>` all the same, with `decoding="async"`,
  explicit `width` and `height`, `srcset` of the 640 and 1280 files and the `sizes` of
  `landing/picture-sizes.ts` (LL-29), measured by the journey `LL-29` at thirteen window widths and
  for every model. `sizes` follows the layout of the opened region: below `--split` the picture
  column is the window less a side margin of `clamp(16px, 26.67vw - 80px, 24px)` on each side, at
  most 440 px (the width of the first screen's column); from `--split` it is half of the frame less
  the gap, `(min(100vw, 1392px) - 256px) / 2` (96 px of padding on each side and a 64 px gap), so
  422 px at 1100 px, 512 px at 1280 px and 568 px from 1392 px; a view picture is 2 px narrower (the
  edge of its frame). The 1800 px file is only in the dialog. The selectors of steps 2 and 3 are
  radio groups (`ChoiceGroup`): an option that is hovered or focused fetches its picture once
  (`onIntent`, `picture-preload.ts`) and nothing else is requested (LL-28).
- **Swap.** When the source changes after the picture is shown (toggle, option), the new file is
  fetched with an image object that has the same `srcset` and `sizes`, and the `<img>` takes it only
  when it has loaded: the old picture stays, there is no blank frame. When the file of another
  subject (an option: another view or device, `PictureSource.subject`) cannot be fetched, the box
  shows the alt text of the new subject on the soft surface and hides the old picture, which would
  contradict the option; a failed swap of the same subject (a toggle of the theme or the language)
  keeps the old picture, which shows the same thing. A later success, or a return to the picture on
  screen, clears the failure (LL-30).
- **Look.** The box has the `--color-soft` surface and the size of the picture (16:10, or the fixed
  box of the device), the picture fades in over 150 ms (not with `prefers-reduced-motion`), and a
  file that fails shows its alt text in the box. `LazyPicture` says whether its picture is on screen
  (`data-loaded`).
- **Frame (view pictures).** `FramedPicture` is the plain frame (LL-24): a 16:10 box with a 1 px
  `--color-hairline` edge, 8 px corners and the `--color-soft` surface, no window bar and no lamps.
  The whole box is the button "Enlarge picture" (`EnlargeablePicture`) with a 44 px round magnifier
  badge in its lower right corner (`--color-paper` surface, `--color-field-border` edge; hidden from
  readers, the alt text is the description of the button).
- **Device box.** The device picture sits in a frameless box (LL-25): as wide as the picture column,
  300 px (18.75 rem) high below `--split` and 400 px (25 rem) from it, the same for all five models,
  so switching models never moves anything; no edge, no corners and, once the picture is on screen,
  no surface (the front is transparent around the device; while it loads or after it failed the box
  shows `--color-soft`). The whole picture stays visible (`object-fit: contain`) and its lower edge
  sits on the lower edge of the box (`object-position: bottom`), so a device that the stage cuts at
  the bottom grows out of the box.
  - Which axis of the box limits the art follows from the column and the front's proportions (width
    over height: 1.410 MonitorC3, 1.604 MonitorL15, 1.068 MonitorB8, 1.205 MonitorD3, 1.778 the
    screen of MonitorG1, which is width-limited at every window): the width limits a front where the
    column is less than the box height times its proportion, so the art touches the sides and the
    bottom and the only free band is at the top; otherwise the height limits it, it touches the top
    and the bottom, sits in the middle and the free bands are at the sides.
  - Below `--split` (box 300 px, column at most 440 px) MonitorL15 is width-limited at every width,
    MonitorC3 up to a window of about 470 px (column 423 px), MonitorD3 up to about 410 px (361 px)
    and MonitorB8 only below about 350 px (320 px); at 390 px that is MonitorC3, MonitorL15 and
    MonitorD3 by width and MonitorB8 by height, at 820 px MonitorL15 by width and the others by
    height.
  - From `--split` (box 400 px) MonitorL15 is width-limited at every width, MonitorC3 up to a window
    of about 1380 px (column 564 px), MonitorD3 up to about 1220 px (482 px) and MonitorB8 up to
    about 1110 px (427 px); at 1180 px that is MonitorC3, MonitorL15 and MonitorD3 by width, at 1280
    px MonitorC3 and MonitorL15, at 1920 px only MonitorL15.
  - The journey `LL-25` measures the bands at 390, 820, 1280 and 1920 px.
- **Large view.** The picture is one button ("Enlarge picture") that opens the 1800 px file (1280 px
  for a device) in the shared `Dialog`, named by the alt text, with Esc, the close button and the
  return of the focus; the picture is at most the height of the window less the heading (LL-31).
- **Other users.** The participant's picker `/d/<code>` shows the device front of each model in the
  band of its card (MP-28..MP-37,
  [The pictures on the cards](#the-pictures-on-the-cards-mp-28mp-37)): the same 640 px and 1280 px
  files through `deviceSourceOfId` and `LazyPicture`, with `alt=""` and the `sizes` of
  `device-host/picker-picture.ts`; the picker adds no file.
- **Guards.** `e2e/journeys/landing-performance.spec.ts` (nothing requested before the section
  opens, requests by viewport, the options fetched on intent, layout shift 0 while the section
  opens, scrolls, loads and switches options, at most 450 kB of pictures in a fully scrolled visit
  at scale 1 and 3 and in the worst visit at scale 1, the entry budget) and
  `e2e/journeys/landing-pictures.spec.ts` (theme, language, swap, sizes, the failed option, the
  dialog, and the bands of the device box at 390, 820, 1280 and 1920 px).

### The landing entry stays small (LB-01..LB-08)

The first page a visitor opens, `/`, loads only what it shows. The browser loads the entry
(`apps/web/src/main.tsx`, `App.tsx` and what they import) and nothing of the control panel, the
monitors, the waveforms, the scenarios, Socket.IO, the fonts or the sounds.

**The guard.** The journey `e2e/journeys/landing-performance.spec.ts` records the requests of a
fresh load at 1920 x 1080 and at 390 x 844, compresses every script and style sheet with
`zlib.gzipSync`, and fails when:

- the chunks requested on `/` are not exactly the ones in `ENTRY_SCRIPT_CHUNKS` and
  `ENTRY_STYLE_CHUNKS` (compared by name without the hash; a new shared chunk is added to the list
  only after someone has looked at what it holds);
- a script holds the code of one of those areas;
- the browser asks for a font, a sound, the API or a socket;
- it requests a built file of the pictures under `devices/*/assets` (the art of the devices);
- anything is requested after hover or ten minutes of fake idle time;
- the totals pass the guarded constants: at most 120 kB of script and 14 kB of style sheet in gzip
  (LB-06; the constants are the measured value plus 10 %).

The journey also proves that the first visit to `/control/:sessionId/setup` loads the code of that
route, which shows that the markers it looks for exist.

**The rule.** Code that the landing page does not show must not be reachable from the entry through
a static `import`. The entry reaches such code only through a dynamic `import()`:

| What                                       | How it is loaded                                                                                                                                           |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A route other than `/`                     | `lazyRoute` (`routes/lazy-route.tsx`, one line per route in `routes/lazy-routes.ts`), when the route opens                                                 |
| The services of the routes                 | `services/browser-services.ts` (devices, sockets, audio), fetched by the first route; the landing page uses `services/browser-landing-services.ts`         |
| The complete catalogues                    | `loadCatalogue` of `@openresus/i18n/entry`, awaited by the route before it renders; the entry holds `common`, `landing` and the names of the five monitors |
| Creating a session and joining with a code | `landing/start-session.ts`, when the visitor presses the button; the protocol schemas come with that code                                                  |

**Adding a route.**

1. Write the page as a module with a named export.
2. Add one `lazyRoute({ scope, load })` entry to `routes/lazy-routes.ts` (`scope` is `viewer`, or
   `dark` for a device page, DS-12, MP-20) and one `<Route>` to `App.tsx`. Never import the page
   module in `App.tsx`.
3. A page reads its services with `useServices()`; the route provides them after its code and the
   complete catalogue are loaded. A component that the landing page also uses reads
   `useLandingServices()` and must not import a module of the table above.

While the code loads the route shows a quiet busy state in its theme, and a failed load shows a
message with "Try again" (`routes/RouteStatus.tsx`, texts in `common.route.*`). A page must not rely
on a `Suspense` boundary: `lazyRoute` has none, so a resource the page reads never brings the busy
state back.

**Adding text.** A text belongs to the entry only when the landing page shows it. Keep a text of the
landing page in `common` or `landing`. Another namespace that the landing page needs is added to
`ENTRY_PLAN` in `tools/i18n-codegen/src/entry-plan.ts` (a whole namespace or single keys) and
`pnpm i18n:gen` regenerates `packages/i18n/src/entry-catalogues.generated.ts`.

**One catalogue chunk for the routes.**

- `loadCatalogue` imports `packages/i18n/src/catalogues.generated.ts`, the complete catalogues of
  every language, with one dynamic `import()`. The routes import the same module statically: the
  plain texts of the device host (`device-host/title-text.ts`, `device-host/device-language.ts`) and
  of the devices (`devices/*/src/plain-text.ts`) read every language. The build therefore puts the
  catalogues into one chunk that every route shares, and a route loads it once whatever the
  language.
- There is no module per language: the routes hold every language anyway, so a chunk per language
  would only add a second copy.
- The dynamic import names a TypeScript module, never a JSON file: the Vite dev server answers a
  JSON file as JavaScript, which a dynamic import with a JSON import attribute refuses.

**Catalogue checks.** `pnpm i18n:check` checks that the catalogues of every language are complete
and the generated files fresh, and it reports every key of the English catalogue that no source file
under `apps`, `devices` or `packages` names (tests, catalogues and generated catalogue files do not
count). A key that the code completes at runtime (`` `physiology.rhythm.${id}` ``) is read through
its prefix in `tools/i18n-codegen/src/key-usage-plan.ts`, each prefix with the file that builds it.

## The participant's picker (MP-20..MP-37, SX-81..SX-84)

The picker on `/d/<code>` is the screen "Choose a device" in the paper look (ADR 0028).

- **Theme (MP-20).** The picker follows the viewer's theme: the route is a `viewer` route in
  `routes/lazy-routes.ts`. `/d/<code>/<deviceId>` and `/dev/layout/**` stay `dark`, so a device
  opened from a light picker is dark at once.
- **Header (MP-21).** The `plain` `AppHeader` (the logo tile and "OpenResus" as text, not a link,
  LL-41) with the language select and the theme button at every width and no back link or code pill.
- **Order (SX-81).**
  1. The `h1` `common.deviceHost.picker.title` ("Choose a device", 26 px on a phone, bold, line
     height 1.15, 24 px under the header).
  2. The line `picker.trainingLabel` ("Training", 15 px, muted) followed by the code in
     `--font-mono` (17 px, 600, letter spacing 0.12 em, the text colour, baseline aligned).
  3. 24 px below, a `nav` named by the `h1` with one row for each model the session allows and the
     app can run, in registry order, with no mark and no model first (MP-08).

  There is no code box, no lead line and no back link in this state.

- **Row.** A row is a link (`/d/<code>/<model>`): the name bold, under it the kind
  (`picker.kind.therapy` for a model that can shock or pace, `picker.kind.monitor` for MonitorB8,
  from `MONITOR_CAPABILITIES`) and a chevron (`aria-hidden`). The link is named by the model and
  described by its kind. A row of a model that has a device picture is a card with a band above its
  text ([The pictures on the cards](#the-pictures-on-the-cards-mp-28mp-37), MP-28..MP-37); a model
  without a picture is this row.
- **Layout (MP-23, SX-81, SX-82).** Below `--split` one centred column of at most 440 px, rows at
  least 76 px high (a 2 px ink frame, 8 px corners) with 12 px gaps. From `--split` a centred 880 px
  block with the same head (the `h1` at 32 px and the line under it, above a hairline) and the rows
  in two columns at least 104 px high with 16 px gaps. Every row is far above the 56 px target.
- **Locked row (MP-24, SX-82).** A model that cannot run the chosen scenario (`lockedDevices` of
  `GET /api/sessions/:code/public`, MP-07) is not a link: `role="group"` with `aria-disabled="true"`
  and `tabindex="0"` (reachable by Tab, not activatable), the same size and place, a hairline border
  instead of the text colour, a lock instead of the chevron and a third muted line
  `common.deviceHost.picker.locked` with the missing words (`common.deviceHost.picker.missing.*`, in
  the order shock, sync, pacing, analysis, 12-lead). It is named by the model and described by the
  kind and the reason, so it never rests on colour alone (UI-32).
- **States (MP-25, SX-82).** None of them has a heading.
  - While the lookup runs: the line "Training <code>" (when the address holds a valid code) and a
    quiet `role="status"` line `picker.loading`, no rows.
  - An unknown code, an ended session, an invalid code, a rate limit and an unusable answer: the
    text of `common.deviceHost.error.*` in an `InlineAlert` (`role="alert"`) under that line with
    the `LinkButton` `picker.back` ("← Home") to `/`.
  - A session with no device this app can run: `picker.noDevices`, shown the same way.
- **Refused join (MP-08).** A join refused with `scenarioNeedsMonitor` (the instructor chose the
  scenario after the picker was read) is answered on the device page, which stays dark:
  `common.deviceHost.error.scenarioNeedsMonitor` and the link `chooseAnother` back to `/d/<code>`.
- **Code.** The paper components come from `ui/` (`AppHeader`, `InlineAlert`, `LinkButton`). The
  row, its two icons and its CSS Module are `device-host/PickerRow.tsx`, `picker-icons.tsx` (kept
  out of `ui/paper-icons.tsx`, which the landing entry shares, LB-01) and `PickerRow.module.css`.
  The picker is a lazy route like every other (LB-01..LB-08); the chunks that the entry shares with
  it are listed in `e2e/journeys/landing-performance.spec.ts`.

Tests:

- `device-host/DevicePickerPage.test.tsx` (MP-21, MP-22, MP-24, MP-25, MP-26, MP-28, MP-31, MP-33,
  SX-81, SX-82, SX-84);
- `device-host/PickerRow.test.tsx` (the CSS and the structure of MP-22..MP-24, MP-28..MP-34, SX-81);
- `routes/lazy-routes.test.tsx` (MP-20);
- `picker-outcome.test.ts` (the kind and the picture), `picker-picture.test.ts` (the `sizes`,
  MP-31), `landing/pictures.test.ts` (the lookup of MP-31, MP-34);
- `e2e/journeys/{join-device,theme}.spec.ts` (MP-20, MP-23, MP-24, MP-25, MP-28..MP-36, SX-81,
  SX-82);
- `e2e/visual/device-picker.spec.ts` (ten baselines, MP-37: the phone 390 x 844 and the desktop 1280
  x 800 in light and dark, a locked card on the phone and on the desktop, an error, the loading
  state, a tablet 900 x 800 and Ukrainian; all others light, phone; the error and the loading state
  have no card).

### The pictures on the cards (MP-28..MP-37)

The participant sees what a model looks like before choosing it: a row is a card with a picture
band, and a press on the card opens the device page.

"Phone" is below `--split` (1100 px), "desktop" from it; sizes are CSS px, written in `rem` as the
picker CSS does.

| ID    | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MP-28 | Card: a model that has a picture is a card in a column: on top the band, under it the text row (name, kind, in a locked card the reason, and the chevron or the lock). The card has the frame of the row (2 px `--color-ink`, a locked card 2 px `--color-hairline`), 8 px corners (`--radius-sm`), `--color-paper`, and clips the band to its corners. The whole card is the link (or the locked group) of MP-22/MP-24, nothing inside it is a separate target.                                                                                                                                                                                                                                                                                                                    |
| MP-29 | Band: `--color-soft` with a 1 px `--color-hairline` line at its lower edge; 160 px high with padding 16 px 20 px 0 on a phone, 216 px high with padding 20 px 28 px 0 on a desktop (the height includes the line); the same height for every model, so the picture never changes the size of a card. The picture is contained (`object-fit: contain`), centred horizontally and stands on the lower edge of the band (`object-position: bottom`), as the device box of LL-25.                                                                                                                                                                                                                                                                                                       |
| MP-30 | Text row under the band: padding 12 px 16 px 14 px, gap 12 px, name 18 px bold (line height 1.25), kind and reason 14 px muted, chevron and lock 20 px on a phone; padding 16 px 20 px 18 px, gap 16 px, name 22 px (`1.375rem`, line height 1.25), kind and reason 16 px, icons 24 px on a desktop. The texts, their order, their colours and their wrapping (`overflow-wrap: anywhere`) are those of the row. The line height of 1.25 applies to the name of a card with a band; the row of a model without a picture (MP-34) keeps its own. When a neighbour in the same grid row is higher (a locked card with its reason), the text row takes the extra height and its content stays vertically centred.                                                                       |
| MP-31 | Picture source: the picture of a model is the device file of the landing set (`monitor-<id>-device-640.webp` and `-1280.webp`, the screen for MonitorG1) through `landing/pictures.ts` (`deviceSourceOfId`, a lookup from the device id); `srcset` holds the 640 w and 1280 w files, `sizes` is the content width of the band (`device-host/picker-picture.ts`: 372 px from `--split`; below it the column of at most 440 px, less the 4 px of frame and 40 px of side padding), `width` and `height` are the intrinsic size of the 1280 px file, `loading="lazy"` and `decoding="async"`. The picture is a `LazyPicture`, so a file is requested when its band comes into the window (LN-22), only for the listed models and once each; no 1800 px file and no other picture file. |
| MP-32 | Decoration: the picture has `alt=""` and is not in the accessibility tree; the accessible name and description of a card are exactly those of the row (the model; the kind; for a locked card the kind and the reason). The DOM order inside the card is the band, then the text.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| MP-33 | Locked card (MP-24): the band and the picture are there, the picture with `filter: grayscale(1)` and `opacity: 0.4` once it has loaded (so it still fades in); frame, lock, reason line, `role="group"`, `aria-disabled="true"`, `tabindex="0"` and the cursor are those of MP-24. A locked and an open card in the same grid row are equally high.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| MP-34 | No picture and failure: a model without a picture in the set is the plain row of MP-22 (no band, no placeholder). A picture that fails to load leaves the band empty on `--color-soft` at its full size: no alt text, no broken-image glyph, no change of any size. While a picture loads the band shows the soft surface; when it arrives nothing moves (layout shift 0).                                                                                                                                                                                                                                                                                                                                                                                                          |
| MP-35 | Layout: the phone layout is one column of at most 440 px with the cards 12 px apart, also between 700 and 1099 px (SX-82); the desktop layout is the 880 px block with two columns and 16 px gaps, the cards of one grid row equally high, a fifth card alone in the left column. The head (the `h1`, the line "Training <code>", the hairline from `--split`) and the error, empty and loading states are those of MP-25. No horizontal scroll from 320 px; the plain `AppHeader` fits a 320 px window (LS-08, [App header](#app-header-ls-01-ls-08)), so the journey `MP-35` checks the page at 320 px as well.                                                                                                                                                                   |
| MP-36 | Themes: the card, band, line and texts use only the tokens named above, so the light and the dark theme differ only by the token values; the picture is the same file in both themes. In cs, en and uk the texts of a card wrap inside it and nothing overlaps.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| MP-37 | Baselines: the ten captures of `e2e/visual/device-picker.spec.ts` are taken in the pinned container and committed alone (TE-10); the window is set and the pictures in it have loaded before a capture. The captures of the error and the loading state show no card.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

Two choices behind it: a picture that fails leaves the band empty, because a wrong or broken picture
would mislead more than none, and only the picture files of the landing set are used, so the picker
adds nothing to the download.

Requirement to test:

| ID           | Tests                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| MP-28        | `PickerRow.test.tsx`, `join-device.spec.ts`                                                                                |
| MP-29, MP-30 | `PickerRow.test.tsx`, `join-device.spec.ts`                                                                                |
| MP-31        | `pictures.test.ts`, `picker-outcome.test.ts`, `picker-picture.test.ts`, `DevicePickerPage.test.tsx`, `join-device.spec.ts` |
| MP-32        | `PickerRow.test.tsx`, `join-device.spec.ts`                                                                                |
| MP-33        | `PickerRow.test.tsx`, `DevicePickerPage.test.tsx`, `join-device.spec.ts`                                                   |
| MP-34        | `PickerRow.test.tsx`, `pictures.test.ts`, `join-device.spec.ts`                                                            |
| MP-35, MP-36 | `join-device.spec.ts`                                                                                                      |
| MP-37        | `device-picker.spec.ts`                                                                                                    |

## Training setup (SX-53..SX-85)

The training setup (`/control/:sessionId/setup`, SX-53..SX-75) is one page "Training setup" in every
phase of the run, read from top to bottom: connect a device, choose a scenario, open the control
panel.

- **Components.** The shared paper components and one framed card of its own: the `plain`
  `AppHeader`, `ChoiceGroup`, `Disclosure`, `TextField` `search`, `InlineAlert`, `LinkButton`, the
  `ink` and `outline` `Button`s, `QrCode`, hairlines of 1 px and 2 px frames in the text colour, no
  accent colour and no green or red for a state.
- **Busy (SX-01).** Until `session:state` has arrived the shell shows its busy page (`NoticePage`
  "Connecting…"), so no part of the page flashes.
- **Column (SX-70, SX-71).** The page is one centred column (`setup.module.css`): at most 440 px
  below `--split` (1100 px, a tablet included), 720 px from it (SX-70), with a side margin of 16 px
  at 360 px, 24 px from 390 px and 48 px from `--split`. It scrolls inside the window and never
  sideways (SX-71).
- **Header and title row (SX-54, SX-55).**
  - The header is the `plain` header at every width from 360 px: the logo tile (LL-41, decoration)
    and "OpenResus" are one link to `/` with the name "OpenResus – home" (`AppHeader` prop `home`,
    44 px high, the 3 px ring; the training is not ended), the language select with the globe and
    the 44 px theme button (SX-02). The full-page states of the route (`NoticePage`) stand under the
    same header (SX-73).
  - Under it the title row (`SetupTitleRow`): the `h1` "Training setup", the only `h1`, 26 px on a
    phone and 32 px from `--split`, and on the right "More" with the three dots, an underlined
    button of 48 px.
  - On the page More the `h1` says "More" and the same element is filled (`ink` look,
    `aria-current="page"`, the name "Close More, back to the setup"); pressing it goes back one
    history entry, or replaces a typed address with the page. It is one element in both states, so
    the focus stays on it.
- **Views and history (SX-56).** The only other view is More, selected by the query `?view=more` of
  the setup route (`preparation/setup-view.ts`, Zod): opening it pushes a history entry that carries
  its depth (`use-setup-view.ts`), so the browser back returns to the page and a reload shows More
  again. Every other query (`?view=scenario`, `?view=preview` with or without `scenario`, an unknown
  or repeated `view`) shows the page without an error, is left as typed and sends nothing. The token
  stays in the fragment, which the page removes before the join (CP-01).
- **Device section (SX-57..SX-60, SX-07; `DeviceSection.tsx`).**
  - While no device has joined: "Connect a device" (`h2`, 17 px; 22 px from `--split`) with the
    status "waiting to connect" (`role="status"`, an 18 px quarter-circle spinner that turns once a
    second and stands still under `prefers-reduced-motion: reduce`, 20 px from `--split`), the label
    "Training code" over the code in the mono font (44 px, letter spacing 0.18 em, UI-33; 64 px and
    0.16 em from `--split`) and the QR code (160 px; 200 px from `--split`, `QrCode` `large`) of the
    absolute link `<origin>/d/<code>` (the picker, never a model link).
  - On a phone the caption "Scan it on the participants' devices. They choose the model there."
    follows. From `--split` the QR code stands on the left and on the right the code, the hint
    "Participants scan the QR code or enter the code on the start page. They choose the model
    themselves." and the link row.
  - The link row (`ParticipantLink`) is one hairline frame: an underlined link in the UI font whose
    text is the link without its scheme (cut with an ellipsis; `href` is the absolute link,
    `target="_blank"`, `rel="noopener noreferrer"`, the name "<link> – open in a new tab", an
    external-link icon) and "Copy" (the `outline` `Button` with a copy icon). For 2 s on the
    injected `Clock` the label and name of the button are "Copied" and it keeps one width; a refused
    copy keeps the label and says `controlPanel.ui.copy.failed` in a live region (SX-06).
  - On a loopback address a warning stands above the code as a status line with an icon in the text
    colour (SX-07).
  - Once a device has joined the heading is "Participants' devices" and each joined monitor has a
    status block (a 2 px frame, `role="status"`): "connected" with a check circle (28 px, 36 px from
    `--split`), or "disconnected" with a warning triangle, and the model with the short device id
    ("MonitorL15 4F2C"). Two devices give two blocks in join order.
  - Under the blocks, on a phone, a row with the code (mono 26 px) on the left and the button "QR
    and link" (`outline` `Button`, 48 px, a chevron, `aria-expanded`) on the right; from `--split`
    the blocks stand on the left (flex 1) and the code in a hairline box on the right at the height
    of the row.
  - Folding (SX-09): while at least one monitor is connected and none is lost the QR code, the
    caption or hint and the link row are folded and the button unfolds them in place. A lost
    monitor, or no connected monitor, unfolds them by itself and the button is not drawn. What the
    user unfolded stays until the page reloads.
- **Section Scenario (SX-61..SX-68).** See
  [Scenario in the setup](#scenario-in-the-setup-sx-61sx-68).
- **Open the control panel (SX-69).** "Open control panel" is the one `ink` `Button` of the page, 56
  px high and as wide as the column. It stands at the bottom of a phone window that is taller than
  the content and after the content otherwise, 24 px (32 px from `--split`) below and above; it is
  never pinned. It navigates to `/control/:sessionId` in every mode, also with "Scenario" chosen and
  nothing picked.
- **After the run started (SX-72).** The same page stays (SX-13): the mode choice shows the mode and
  is disabled, no list opens, the card has neither "Change" nor the transitions nor a start-rhythm
  line, the preview still folds, and the device section keeps its live status.
- **More (SX-76..SX-80, SX-40..SX-47).** See [More](#more-sx-76sx-80-sx-40sx-47).
- **Connection lost (SX-73, SX-14).** While the panel's socket reconnects the banner "Connection
  lost – reconnecting…" stands under the header and every control that sends a command (the mode
  options, the rows, the transitions, the profile choices, the end actions) is disabled with the
  banner as its `aria-describedby`. "Change", the search, the category toggles, "Scenario preview",
  "QR and link", "Copy" and "More" stay usable, since they send nothing.
- **Nothing kept.** The app keeps no list of recent trainings and does not put the token in
  `localStorage`.

Texts are in `controlPanel.preparation.*` in en, cs and uk, sentence case (SX-15, SX-74).

Tests:
`preparation/{setup-screen,setup-views,preparation,setup-view,monitor-overview,more-view,more-profiles}.test.*`,
`preparation/{scenario-section,scenario-list,chosen-card,no-therapy-list,scenario-list-model,scenario-texts}.test.*`
(SX-61..SX-68), `ui/{Button,ChoiceGroup,AppHeader}.test.tsx` (SX-54, SX-58, SX-60, SX-61),
`e2e/journeys/preparation.spec.ts` and `e2e/visual/session-setup.spec.ts`.

### Scenario in the setup (SX-61..SX-68)

The section is part of the setup page (`preparation/ScenarioSection.tsx`), not a subpage and no
`Dialog`: a hairline, the `h2` "Scenario", the mode choice and what it stands for. The list and the
card read `GET /api/scenarios` and `GET /api/scenarios/:id` once per client and language with the
instructor token (`client/scenario-catalogue.ts`, validated with Zod, texts as the server sends them
in the language of the app); a refused `selectScenario` is said in words in an alert
(`scenario/refusal-text.ts`), and while the list loads or could not be read the page says so.

- **Mode choice (SX-61).** A `ChoiceGroup` of two 52 px options, "Manual mode" and "Scenario",
  labelled by the `h2` (480 px wide from `--split`). "Scenario" is checked while
  `session:state.scenario` is set, or after this panel chose it with nothing picked (client state of
  `use-scenario-section.ts`, not stored: a reload, a second panel or the scenario becoming `null`
  elsewhere shows "Manual mode"). Choosing "Scenario" sends nothing and shows the list; choosing
  "Manual mode" sends `selectScenario null` while a scenario is chosen (the choice is busy until the
  answer, a refusal stands under it) and nothing otherwise. In manual mode the description "You set
  the rhythm and the vital signs yourself, with no tasks and no assessment." stands under it and,
  while a device is connected and the run has not started, "The device shows the starting state:
  <rhythm of the patient now>." (SX-68).
- **Inline list (SX-62, SX-63; `ScenarioList.tsx`).** The label "Search scenarios" and the
  `TextField` `search` ("Scenario name"; it filters title and summary, accent and case insensitive,
  there is no patient filter, and with no match the live region under the field says "No scenario
  matches.", SX-21), then one folding card per category that has a match (`Disclosure` `card`, `h3`)
  in the order of `CATEGORY_ORDER` (arrest, rhythm, postRosc, trauma, child, newborn, breathing,
  neuro): the name in sentence case, the count by the plural rules of the language ("1 scenario", "2
  scenarios") and, open, a row per scenario. A row is one button of at least 44 px: the title and,
  on the right, the underlined "Choose" (the chosen scenario's row says "Chosen" while the list is
  open after "Change"). One tap, Enter or Space sends `selectScenario` at once, with no preview and
  no confirmation: the tapped row is busy (a spinner instead of the word), the other rows and both
  mode options are disabled, and on success the card replaces the list and takes the focus; a
  refusal is an alert under the search field and the list stays. Only the first category that has a
  scenario a connected device can run is open by default; a search opens every category with a match
  (each can still be folded) and clearing it restores the cards the user had open. The search and
  the folds are the state of one appearance of the list.
- **Locked group (SX-64).** A scenario is locked when no connected device can send what it waits for
  (`scenario-list-model.ts` with `missingActionsOf`: an action is missing only when no connected
  model can send it; with no device connected nothing is locked; a disconnected or removed monitor
  does not count). Locked scenarios leave their category and stand in one `Disclosure` `card` at the
  end, folded at every width: a lock, "Not possible with the connected <models> · <n>" (the
  connected models joined by the list format of the language, "MonitorD3 and MonitorB8"; n = the
  matching ones) and under it one muted line per model: "They need a 12-lead ECG." with one model,
  "<model>: they need …" with several. The words of a model are a plain list when every locked
  scenario lacks the same words on it, and the union in the word order as a disjunction
  ("defibrillation, pacing or a 12-lead ECG") when they differ (`modelReasonOf`). Open, the group
  lists plain muted rows, each at least 44 px, with a 16 px lock: not buttons, not links, no reason
  per row. The server rule that a model that cannot run the chosen scenario cannot join is that of
  ADR 0028.
- **Card "Chosen scenario" (SX-65, SX-66; `ChosenCard.tsx`).** While a scenario is chosen and the
  list is not shown: a `section` named "Chosen scenario" with a 2 px `--color-ink` frame, the 8 px
  corner token, padding 16 px (20 px from `--split`). Top row: the small label, the `h3` with the
  title (20 px, 24 px from `--split`), the meta "Male 62 years · 8 phases · ~25 min" and, on the
  right, the `outline` button "Change" (44 px). Then the start-rhythm line (once the detail has
  loaded and before the run starts): "Once a device connects, it shows the starting state:
  <rhythm>." while no device is connected, "The device shows the starting state: <rhythm>." while
  one is; "Transitions between phases" over the `ChoiceGroup` Automatic | Ask (48 px, 320 px wide
  from `--split`, `setTransitionMode`, it follows `session:state`); and the folding "Scenario
  preview". "Change" sends nothing: it shows the list with an empty search and the first card open,
  the search field takes the focus, and the scenario stays chosen on the server. A tap on the chosen
  row returns to the card without a command; a tap on another row chooses it; a change of
  `session:state.scenario` to another scenario from any panel ends the list and shows the card of
  the new scenario. A choice from another panel shows here too.
- **Scenario preview (SX-67, SI-40..SI-45).** An underlined toggle (`Disclosure`, chevron,
  `aria-expanded`) that is open whenever the card appears (not stored). Open: the meta "Male, 62
  years, 80 kg · 22 tasks · 3 automatic" (the age with the plural form of the language; no
  guideline label, neither for a built-in scenario nor for an uploaded file), the story, "Key
  tasks" (an ordered list, `h4`), "Briefing for the team" (`h4`) and "Phases and transitions · 8"
  (`h4`, SI-40, [Phases and transitions](#phases-and-transitions-si-40si-45)). The
  meta and the story come from the list item, so they are there before the detail; while the detail
  loads the key tasks and the phases each say so with the loading text. When it could not be read
  (an error of the server or no network), one error line "The preview could not be loaded." and the
  `outline` button "Try again", which reads it again, stand in their place
  (`createScenarioDetail` tells a failed read from one that loads); a scenario the list does not
  know keeps the line of SX-65 instead.

- **Shared variants (SX-34, SX-54, SX-58, SX-60, SX-61).** The setup uses these variants of the
  shared components: `AppHeader` `home` (the link of the `plain` header), `Button` `leadingIcon`,
  `trailingIcon`, `expanded`, `controls` and `tall` (48 px) for `outline`, `ChoiceGroup` `height`
  (`comfortable` 48 px and `tall` 52 px at every width), `QrCode` `large` (200 px), and `Disclosure`
  `descriptionLines` keeps the line breaks of the description. The gallery shows them
  (`PaperButtonSamples.tsx`, `PaperChoiceSamples.tsx`, the header of `Gallery.tsx`). `TextField`
  `search`, `ChoiceGroup` `rows` with the option `description` and `selectedText`, and `Disclosure`
  `card` and `row` come with the scenario list (SX-34). `ChoiceGroup` builds its buttons by index,
  so a page that builds new option objects (a busy or greyed option) keeps the focus. Texts are in
  `controlPanel.preparation.scenario.*` and `controlPanel.scenario.picker.*` in en, cs and uk.
  Tests:
  `preparation/{scenario-list-model,scenario-section,scenario-list,chosen-card,no-therapy-list,scenario-texts,setup-view,setup-views,setup-screen}.test.*`,
  `ui/{TextField,ChoiceGroup,Disclosure,Button,AppHeader}.test.tsx`,
  `e2e/journeys/preparation.spec.ts`, `e2e/journeys/monitor-without-therapy.spec.ts`,
  `e2e/visual/session-setup.spec.ts` and `e2e/visual/monitor-without-therapy.spec.ts`.

#### Phases and transitions (SI-40..SI-45)

`PreviewPhases.tsx`, `preview-phases-model.ts`. SI stands for scenario import; the phases are shown
for every scenario, built-in or imported. The section is built by the pure model
`previewPhasesOf(translator, detail, deviceActions, rates)` and drawn by `PreviewPhases`; an
imported scenario passes a detail derived from its definition to the same two.

| ID    | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SI-40 | After "Briefing for the team" the open preview has the section "Phases and transitions · <n>" (`h4`, the section style of "Key tasks") with an ordered list of every phase in file order. While the detail loads the section says so like "Key tasks" (the heading without the count and the loading text, no list); folded, nothing of it is rendered.                                                                                                                                                                                                          |
| SI-41 | A phase row has line 1 the phase title (16 px, bold); line 2 (15 px, `--color-muted`) the rhythm name (`rhythmText`) with " <rate>/min" when the phase sets `rateBpm` and " · <n> tasks" (the plural forms of the language) when it has tasks; then one line (15 px) per transition in file order: "→ <title of the target> · <label>" followed by " · deterioration" (the word of the phase strip, bold, `--color-error`, never colour alone) when the transition or its target is a deterioration. Rows are 8 px apart; the list is indented like "Key tasks". |
| SI-42 | A phase without transitions has one line "End of the scenario" instead of the transition lines, or "End of the branch (deterioration)" for a deterioration phase.                                                                                                                                                                                                                                                                                                                                                                                                |
| SI-43 | Under the list, when the list item's `deviceActions` are not empty: "The monitor must be able to: <words>." with the action words of the locked group (`requiredWordsOf` of `scenario-list-model.ts`) joined by the list format (conjunction) of the language. No line without device actions.                                                                                                                                                                                                                                                                   |
| SI-44 | The rows come from the pure model (`previewPhasesOf`: a detail, the actions and the translator), which an imported scenario reuses. The rate of a phase is not in the detail of `GET /api/scenarios/:id` (which carries the rhythm only), so the model takes the rates as a map by phase id; the preview of a built-in scenario reads them from `findBuiltinScenario` (`ratesOfDefinition`).                                                                                                                                                                     |
| SI-45 | Texts in en, cs and uk under `controlPanel.preparation.scenario.previewPhases.*` (`title`, `loadingTitle`, `rate`, `tasks`, `transition`, `end`, `endBranch`, `monitorNeeds`), sentence case.                                                                                                                                                                                                                                                                                                                                                                    |

Tests: `preparation/{preview-phases-model,preview-phases,chosen-card,scenario-texts}.test.*`
(SI-40..SI-45), `e2e/journeys/preparation.spec.ts` (SI-40, SI-41, SI-43; no sideways scroll at 360
px with the longest built-in scenario) and `e2e/visual/session-setup.spec.ts`
(`session-setup-phases-*`, and the baselines that show the open preview).

#### Scenario import in the setup (SI-60..SI-74)

ADR 0032. The import of a scenario from a YAML file into one training; the route and the answers are
in `protocol.md`, the preview extras are built on the section above. The web app reads the file as
text and sends it; it parses and validates nothing.

| ID    | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SI-60 | While the list is shown, the block "Custom scenario" (`ImportBlock.tsx`) stands at its end, after the locked group: a hairline, the `h3` (17 px, 18 px from `--split`), the muted hint "Upload a YAML file …" (14 px) and the full-width `outline` `tall` button "Upload a .yaml file" with the 20 px upload icon, which opens a hidden `<input type="file" accept=".yaml,.yml">`. After the run started the list never shows, so the block does not either (SX-72).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| SI-61 | From `--split` (`useMinWidth`, a JavaScript decision, not CSS) the button stands in a drop area (2 px dashed border, the 8 px corner token, centred: the 28 px icon, bold "Drop a .yaml file here", muted "or", the `outline` button "Choose a file", the hint); while a file is dragged over it the border is solid ink. A drop takes the first file; a drop with no file does nothing; a drop while a command is in flight does nothing. Below `--split` there is no drop area.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| SI-62 | A file over 256 KiB is refused without a request ("The file is larger than 256 KiB."). Otherwise its text and name go to `POST /api/sessions/:id/scenario-import` (`import-request.ts`, `HttpPost`, the token in the header only, every answer validated with the protocol schemas). While the request is in flight (one at a time) the button is busy (spinner, "Uploading…", `aria-busy`) and the rows of the list and both mode options are disabled like during a tap on a row (`ctx.busy()`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| SI-63 | `status: "imported"`: the client reads `GET /api/sessions/:id/imported-scenarios` again, the card replaces the list and takes the focus as after a row tap (SX-63). Its label is "Chosen scenario · uploaded from a file"; under the top row a 44 px row (`ImportFileRow.tsx`) with a file icon, the file name (monospace, ellipsis, the whole name as its title) and the quiet button "Upload again", which opens the file input and uploads again; after the run started only the file name stays. The start line, "Transitions between phases" and "Scenario preview" are those of SX-65..SX-67; the detail is `localizeScenario` of the definition in the shape of `GET /api/scenarios/:id` (`import-detail.ts`) and the row meta is `listItemOf`.                                                                                                                                                                                                            |
| SI-64 | After "Phases and transitions" the preview of an imported scenario adds one paragraph "Languages in the file: <languages>." and, when an app language is not among them, "In <those languages> the texts are shown in <the language of the filled en>." (the language of the filled `en`: `en`, else `cs`, else `uk`); a note (`role="note"`, info icon, 2 px ink border, the `--color-soft` surface, 16 px padding) "Warnings · the scenario can be run" with one sentence per warning other than `deteriorationWithoutRecovery` (number and title of the phase from the definition); and the muted line "OpenResus checks only the format of an uploaded scenario, not its clinical content." The preview gets the rates of the import as `ratesOfDefinition(<definition>)`.                                                                                                                                                                                    |
| SI-65 | `status: "invalid"`: the hint is replaced by an alert block (`ImportErrors.tsx`, `role="alert"`, takes the focus, 2 px `--color-error` border, the icon and "The file cannot be used" in the error colour, "<file> has <n> errors. Fix them in the file and upload it again. The chosen scenario has not changed." with the plural forms, an ordered list of at most 10 problems and "and <n> more", the button "Choose another file", which on a phone is in the block and replaces "Upload a .yaml file", from `--split` stands in the drop area instead of "Choose a file"). A problem is one sentence "<place>: <what is wrong>" and the dotted path in monospace under it; the place is by numbers ("Phase 2, transition 1"), a YAML problem is "Line <l>, column <c>: the file is not valid YAML."; the sentence per validator code and per Zod issue code is in `import-problem-text.ts`. The block stays until the next upload or until the list is left. |
| SI-66 | A refusal of the route is an alert line in the block and the normal button stays: `wrongPhase` and the other refusals with the words of `refusal-text.ts` (`import-refusal-text.ts`), `unsupportedMonitor` names the connected models (the route does not say what is missing), `sessionEnded` and a network failure have their own lines; a file the browser cannot read says "The file could not be read."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| SI-67 | The client (`ImportedScenarios` in `client/scenario-catalogue.ts`, `client.imports`) reads the imports when the panel has joined (so also after a reconnect, setup and run panel alike), after an import and when `session:state` names an import it does not know (a choice of another panel), validated with Zod (every definition also with `ScenarioFileSchema`); a list that fails keeps the old one and `leave()` clears it. While the training has imports a `Disclosure` `card` "Uploaded from a file" with the count stands first in the list, open by default (`ImportedGroup.tsx`, `ScenarioRows.tsx` shared with the categories); a tap sends `selectScenario { scenarioId }`. The search filters it like a category and an import no connected monitor can run goes to the locked group.                                                                                                                                                             |
| SI-68 | `scenarioDefinition(checklistId)`, `scenarioChecklist`, `scenarioPhaseIds` and `findScenarioDefinition(scenarioId)` of `checklist/scenario-checklist.ts` find a built-in scenario or an imported one: the client hands every definition it has read to `setImportedDefinitions` (a signal, so a view that asked before the list arrived updates). The run header, the panel "Tasks" (`ViewCards`, `ScenarioContent`), the phase strip, the tasks panel and the debriefing (phase lane, key tiles, summary) use these lookups.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| SI-69 | The debriefing shows "from a file · <file>" (muted, wrapping) under the heading "Checklist" of the assessment column for a run of an imported scenario (`importedFrom` of `createRunSummary`); a run of a built-in scenario shows nothing new. The debriefing has no scenario title of its own, so the mark stands in the header of the summary.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| SI-70 | Texts in en, cs and uk under `controlPanel.preparation.scenario.import.*` and `controlPanel.debriefing.importedFrom`, sentence case, the plural rules of each language; the file name, the ids and the paths are inserted as text, never as HTML (SE-05).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| SI-71 | Under the upload button (on a phone) or under the drop area and outside it (from `--split`) stands a row of three text links (`ScenarioGuideLinks.tsx`): "File format" (the format page), "Built-in scenarios as patterns" (the folder `scenarios` of the repository) and "Prompt for a language model" (the section "Generate a scenario with a language model" of the format page). The row is part of the block in every state: normal, busy, after a file with problems and after a refusal. It is not drawn when the card of the imported scenario is shown or after the run started, because the block is not.                                                                                                                                                                                                                                                                                                                                              |
| SI-72 | The addresses are the repository address of `ui/repository-link.ts` plus the fixed paths `/blob/main/docs/scenarios/format.md`, the same with `#generate-a-scenario-with-a-language-model`, and `/tree/main/scenarios` (`scenarioGuideLinks`). A slash at the end of the repository address is ignored. When the repository address is empty the whole row is not drawn and nothing else in the block changes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| SI-73 | Each link is an `<a>` with `target="_blank"` and `rel="noopener noreferrer"`; its visible text is its accessible name; it is at least 44 px high (`--target-min`), 14 px, 600 weight, underlined ink text with the focus ring of the text links of the landing page (LL-52), tokens only. The row wraps between links and the page does not scroll sideways at 360 px in en, cs and uk. In the Tab order the links follow the upload button (or "Choose a file" of the drop area) in the order of the row.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| SI-74 | The texts are `controlPanel.preparation.scenario.import.links.{format,patterns,prompt}` in en, cs and uk, sentence case: "File format", "Built-in scenarios as patterns" and "Prompt for a language model" in English, with the same meaning in the other two languages.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Tests:
`preparation/{scenario-import-block,scenario-import-card,import-problem-text,import-extras-model,import-request,import-detail}.test.*`
(SI-60..SI-66, SI-70), `preparation/scenario-import-links{,-empty}.test.tsx` (SI-71, SI-72, SI-73, SI-74), `ui/repository-link.test.ts` (SI-72), `client/{scenario-catalogue,instructor-session-client}.test.ts` (SI-67,
SI-68), `checklist/scenario-checklist.test.ts` and `shell/run-header.test.tsx` (SI-68),
`debriefing/debriefing-imported.test.tsx` (SI-69), `e2e/journeys/scenario-import.spec.ts` (SI-60..SI-74) and
`e2e/visual/session-setup.spec.ts` (`session-setup-import-*`).

### More (SX-76..SX-80, SX-40..SX-47)

The page More stands in the column under the title row of SX-55 (the `h1` "More" and the filled
"More"), 440 px on a phone and 720 px from `--split`; the language and the theme stay in the header.

Each of the three sections is a `section` labelled by its `h2` (17 px, 18 px from `--split`, bold)
with 20 px above (24 px from `--split`), 24 px below and a 1 px hairline under it (SX-76); the end
block follows the last hairline. In this order:

1. **"Control from another device" (SX-77).**
   - The QR code of the control link `/control/<sessionId>#t=<token>` at 160 px, centred, with the
     label line "Control panel link · instructor only" under it as its caption (14 px, 600), which
     is also the description of the link for assistive technology.
   - The link row (1 px hairline, 8 px corners, 4 4 4 12 px padding) with the read-only link in the
     mono font (13 px, muted, cut with an ellipsis, selectable) and "Copy link" with a copy icon (44
     px, a 2 px frame, 15 px, 600) that keeps one width for "Copied" (SX-06: the button is as wide
     as the longer of its two labels, two invisible copies of the texts in its cell).
   - "Save this link; …" (14 px, muted).
   - From `--split` the QR code stands on the left, 32 px from the label line, the link row and the
     note on the right, 12 px apart.
   - The token is in this link and nowhere else on the page.
2. **"Units in this panel" (SX-78).**
   - Three rows, each the label on the left (15 px, the measurement in brackets muted:
     `splitLabelNote` of `ui/label-note.ts` splits "EtCO2 (capnometry)") and an `inline`
     `ChoiceGroup` of two options on the right, 160 px wide (200 px from `--split`), 44 px high, 6
     px apart, with no check icon so a unit such as "mmHg" or the Ukrainian "мм рт. ст." never
     wraps; the label wraps beside it.
   - EtCO2 mmHg or kPa, Temperature °C or °F, Blood pressure mmHg or kPa, stored at once in
     `openresus.controlPanel.units.v1` through the store the run screen reads, with the options and
     the change shared with `UnitsDialog` in `shell/unit-options.ts`.
   - The line "The units on the monitor screen come from its setup profile (Advanced)." under them.
3. **"Advanced" (SX-79, SX-43, SX-44).**
   - The `h2` holds the toggle, a `Disclosure` of the `section` variant at least 56 px high, 17 px /
     18 px bold, the label left and the chevron right. It is folded when the page opens, its open
     state is not remembered, and its content is mounted and the profile lists requested only when
     it is opened. Open, its parts stand 8 px apart.
   - The shared `ChoiceGroup` "Monitor setup profile" (two columns of 48 px options, 400 px wide
     from `--split`), Factory / ALS training, sends one `setDefaultSetupProfile` per monitor model.
     It is checked while the session defaults of all models agree; while they differ it has no
     checked option and the line "The profiles differ between models.".
   - The line "Profile = the monitor setup of a provider: …": the energy and metronome variant while
     a monitor with therapy is in the session, the start, screen, parameters and alarm limits
     variant otherwise (NT-08).
   - For each connected monitor model a `ChoiceGroup` in the same look headed by the model name with
     its profiles. A choice sends `setDefaultSetupProfile` for the model and `setDeviceSetupProfile`
     for its connected instances, with "<active> · after power-on <pending>" under it while an
     instance waits for its next power-on (ST-08).
   - "More profiles by model are offered once a device is connected." while none is connected.

**The end block (SX-80).** 20 px above and 24 px below, no heading:

- "End run" while the run is going, above "End training…": both `outline` `Button`s, 48 px, the
  width of the column on a phone and their own width from `--split`; a confirmation dialog and
  `endSession`;
- the underlined "About · version and licence": a `LinkButton`, at least 48 px; the About dialog, a
  bottom sheet below 700 px and a centred dialog from it, the focus back on the link.

The setup renders no `MoreMenu` and no units dialog (SX-47); the language and the theme are in the
header and the training link is in the device section, so More does not repeat them. The ALS
training default is sent once per page load for every monitor model of the registry that has no
session default (MP-10), whether or not More is open.

Tests: `preparation/{more-view,more-profiles,more-styles}.test.*`, `profile-choice-model.test.ts`,
`ui/{ChoiceGroup,Disclosure,label-note}.test.*`, `e2e/journeys/preparation.spec.ts` and
`e2e/visual/session-setup.spec.ts` (seventeen baselines of More at 390 x 1170, 390 x 844, 390 x
1500, 360 x 1500, 900 x 1300, 1180 x 820, 1280 x 1040 and 1920 x 1080).

## Run screen

### Layout (MX-90..MX-93)

ADR 0030 points 1 and 2. One screen at every width, no navigation and no views to switch.

- **Grid.** A grid exactly the window high (`100dvh`, MX-91); the document never scrolls. One column
  of rows: the header (60 px, `--header-height`), the phase strip while the session has a scenario
  (MX-10), at most one bar (the lost connection, the record that could not be loaded, the ended run, a pending transition, a proposal or
  a change by hand, MX-15, MX-83, MX-85, MX-130), the content and the dock (6.75 rem, 108 px, hidden after
  the end of the run); the strip, the bars and the content are grid items of the page inside one box
  (`.screen`, `display: contents`), which the frame hides (MX-94). The content is the rhythm column
  and the mixing desk (`patient/PatientTab.tsx`, `PatientColumns.tsx`, `patient.module.css`; MX-92).
- **Content by width** (`--split`, `--wide` and the 700 px container query of the screen, UI-22):
  below 700 px one column that scrolls (the rhythm card, "Change rhythm", "Advanced", then the desk
  with a row and a horizontal slider per vital); from 700 px to 1099 px the rhythm column stands
  across the width above the desk (the card left, the two toggles beside it, the opened content
  below); from `--split` (1100 px) two columns, the rhythm column of 300 px (18.75 rem) left and the
  desk right, from `--wide` (1360 px) the rhythm column is 360 px (22.5 rem) and the channels grow
  (1920 px is the same layout); no third column at any width.
- **Scrolling (MX-91, MX-93).** Below 700 px only the content scrolls; from 700 px the content does
  not, and the rhythm column (between 700 px and `--split` the row of the rhythm block, which gets
  what the desk leaves, `grid-template-rows: minmax(0, auto) minmax(min(20rem, 55%), 1fr)`) and the
  vitals section scroll by themselves.
- **Height (MX-93).** From 700 px the faders shrink with the window towards an 80 px track (the
  floor is a rounded sum, so the track stops at about 85 px at 1180 x 640, measured, and the vitals
  section starts to scroll there); the channel area never gets less than its own content
  (`grid-template-rows: max-content max-content max-content minmax(min-content, 1fr)`: a channel
  needs 9 rem, `--desk-fader-min`, for an 80 px track, its two end labels and the row of the letter
  S or D and the rest of its card, 24.5 rem in all, a track of 84 px; the header and the bar of
  drafts keep 8 px and 4 px under them from 700 px, so the whole desk with the bar of drafts stands
  in 512 px at 1180 x 820 in Czech, English and the dark theme; in Ukrainian the header needs two
  rows and the section scrolls by 34 px there), and below that the vitals section scrolls inside
  itself, so nothing overlaps at 1180 x 640 and 820 x 600.
- **Gap.** The content keeps a gap of `--app-space-4` (1.25 rem from `--wide`) to the strip and to
  the window edge.
- **Container queries.** The width rules of the layout description (header at 700 px, dock at 500 px
  and 700 px, sheet placement at 700 px, the content from 700 px) are container queries on the
  screen (the style sheets may not name another media width); the scripts read the same numbers from
  `shell/panel-widths.ts`. The container is the run screen (`container-type: inline-size` on
  `run-screen.module.css` `.page`) or the overlay layer (`ui/overlay.module.css` `.layer`), because
  the breakpoints are about the room of the panel, which is not the window width. Stylelint does not
  check `@container`; any other width needs a custom media of the tokens (UI-22).
- **Densities.** The density `full` / `compact` (`full` from `--wide`, `compact` below it) is read
  by the debriefing and the settings editor in the frame only (`shell/view-density.ts`,
  `shell/FrameHost.tsx`); the panels are always one column.
- **Storage (MX-90).** `openresus.controlPanel.tab.v1` is neither read nor written (a value left by
  an older version stays in the browser and is ignored), `openresus.controlPanel.layout.v1` stays
  unused; the keys that stay are `units.v1`, `deskMode.v1`, `changeTime`, `selectedDevice.v1`,
  `openresus.locale` and the theme.

Tests: `shell/run-frame.test.tsx` (MX-91, MX-92 and the sizes of RS-04 in the style
sheets), `shell/shell.test.tsx` (MX-90, the frame), `patient/patient.test.tsx` and
`patient/desk.test.tsx` (MX-28, MX-46, MX-93), `e2e/journeys/control-shell.spec.ts` (MX-90..MX-94 at
390 x 844, 820 x 1180, 1180 x 820, 1440 x 900 and 1920 x 1080 and at 1180 x 640 and 820 x 600, axe
in both themes).

### Header (MX-71..MX-73)

The `AppHeader` of the run screen is its `run` variant (`variant="run"`, marked by the attribute
`data-variant="run"` on the `header` so the class map that the landing entry carries does not grow,
LB-06): the bar of the other pages (60 px, the hairline under it, `--color-surface`) without the
logo tile, the app name, the title and the code pill.

- **Title block**, at the left: the scenario title in bold (`h1`) and under it, muted, the patient
  line, which is the patient text the setup shows for the scenario ("Male, 62 years, 80 kg": the
  `previewMeta` of the setup without the phases and the time; `runTitleOf` in
  `shell/header-model.ts`, built from the built-in scenario file, no line for a scenario this build
  has no file of); without a scenario "Free run" and "no scenario · you control the patient". It
  takes what the chips and the menu leave (`flex: 1 1 0`, at least 5 rem) and both lines are cut
  with an ellipsis.
- **Chips and menu**, at the right, in this order: the pacing chip while a device paces (MX-34), the
  monitor chip (MX-72), the code chip from 700 px of the header (MX-73) and "More" (MX-71). That a
  run has ended is said by the bar under the strip (MX-83).
- There is no logo tile, no app name and no theme toggle; the vitals are on the desk, the rhythm in
  its column.
- **Monitor chip** (`shell/monitor-chip-model.ts`): the `chip` button (MX-04) with a dot, the label
  and a chevron; its text is "<name> · on" (green dot) or "· off" (neutral dot) by the last status
  of the controlled monitor, "<name> · connected" (neutral dot) while a connected monitor has not
  reported yet, "<name> · disconnected" (red dot), and " · +N" for the other monitors of the
  session; a 2 px danger border and a danger dot while the controlled monitor is disconnected or
  `controlledNeedsAttention` holds (a faulty therapy cable); the same chip "No monitor" with the
  danger border and dot without a device (`controlledNeedsAttention` holds without one); below 700
  px the label is "Monitor" with the same dot and border, and the code chip is not drawn. The
  accessible name is "Monitor: <full text>" at every width. A tap opens the panel "Monitor".
- **Shrinking order** when the line is too narrow: the title block keeps at least 5 rem and the code
  chip keeps its words (`flex-shrink: 0`); the pacing chip and the label of an ended run are cut
  with an ellipsis first (shrink factor 1000), and the monitor chip only after them (factor 1,
  `min-width: 0`), so a model name stays whole and only a long instructor label (up to 40
  characters) is cut inside its chip. On a phone the pacing chip keeps only what is left (about 90
  px at 390 px, 60 px at 360 px, so only "Pacin…" shows): it marks that a device paces and opens the
  Pacing dialog, and its full state (capture, rate, current) is in its accessible name and in the
  dialog.
- **Code chip**: the `chip` button in the mono face (UI-33, letter spacing 0.1 em), at least 44 px
  high, named "Training code <code>, show connection QR"; a tap opens the dialog "Connection QR"
  (`shell/ShareDialog.tsx`: the code, the QR code of the link with the caption of the preparation
  screen (`preparation/QrFigure.tsx`) and the link of the device page, all without the token; the
  "More" menu item "Connection QR" opens the same dialog).
- **"More"** (MX-71): a 44 px icon button with the glyph "☰" named "More"; its items are in
  [More menu](#more-menu-mx-86) (MX-86), with "Light / Dark theme" at every width, as the header has
  no toggle.
- **Not joined and code.** The chips are opened and read while the panel is not joined (MX-78). The
  code that opens the panel and the dialogs is `shell/RunTop.tsx`.

### Monitor panel (MX-74..MX-79)

The monitors of the session, their power and the setup profile of the controlled one are reached
from the monitor chip of the header only (MX-77). What the panel shows is described in
[The content of the panel "Monitor"](#the-content-of-the-panel-monitor-pv-03pv-09).

- **Panel (MX-74).** `device/MonitorPanel.tsx` is the `panel` presentation of the dialog (MX-06:
  from the right at 38.75 rem (620 px) from 700 px of the window, over the window below it; heading
  "Monitor", × named "Close") with the content of `device/DeviceView.tsx` (one column, no region
  label, the dialog names it):
  - "Monitors in this training" at heading size with the muted count "· <n> monitors" (plural by
    language) and the secondary "+ Add a monitor";
  - the device rows and the pending slots of PV-03..PV-09 (name, line, SYNC and PACER badges, status
    words, "Controlling" / "Control", ⚙; the pending slot with "Waiting", "Show QR" and "Cancel");
  - under the rows the hint "There is one patient and each monitor follows them independently. The
    sensors, pads, artefacts, power and profile on the run screen apply to the monitor you control."
    and after it the legend of PV-08, whose "Control" text is "you drive this monitor from the panel
    (sensors and pads on the run screen, power, profile); the other monitors keep running.";
  - "Power · <name>" (Mains and the battery selects of the model with "Device reports: …", NT-06)
    and "Setup profile · <name>" (the select, "Edit…", the chips, the line and "What does a profile
    set?", NT-07).
- **Card titles.** The name of the controlled monitor stands after the bold title, muted
  (`DeviceCardTitle`); the card keeps its plain title ("Power", "Setup profile") as its hidden
  heading and accessible name, so the region names are those of PV-09; the title word and the dot
  are hidden from assistive technology and the name is not, so a screen reader hears which monitor
  the card belongs to (WCAG 1.3.1).
- **Lifetime and state.** The panel is built only while it is open (`MonitorPanelHost` loads its
  code at the first tap), the state of the monitors (the list, the profile lists, the pending slots,
  the add-monitor dialog, the settings editor switch) is one `DeviceTabState` that the run screen
  creates and the panel and the frame share (`device/shared-device-tab-state.ts`; the profile lists
  load only after the panel was shown once).
- **Disabled (MX-74).** While the controlled monitor is not connected "Power" (every select and the
  switch) and "Edit…" are disabled and say "Available after the device connects"; without any device
  the list says `device.list.empty` and shows no power card and no profile card (MP-12).
- **Add monitor (MX-75).** "+ Add a monitor" opens the add-monitor dialog, the adaptive `Dialog` (a
  bottom sheet below 700 px of the window, centred from it, 43.75 rem wide from 700 px) over the
  panel (the lead, "Model", "Setup profile", "Connection" with the QR code, the link, "Copy link",
  "Copy without sound", "Open here (new window)" and the note, the footer "Close" and "Done") with
  the slot rules of PV-06 and PV-07.
- **Editor (MX-76, MX-94).** "Edit…" and ⚙ close the panel and show the settings editor of the
  controlled monitor in the frame over the content area (⚙ first makes its monitor the controlled
  one): `RunTop` hides the panel and asks the frame (`shell/area-frame-state.ts`), which goes
  through the navigation guard (an editor or a note with unsaved work asks first, and the request
  waits for the answer) and opens the editor switch of the device state.
- **One place (MX-77, MX-90).** The panel is the only place of these sections; the chip carries the
  attention (MX-72).
- **Not joined (MX-78).** The chips open the panel and the QR dialog while the connection is down;
  in the panel "+ Add a monitor", "Control", ⚙, "Cancel", every battery select, "Mains", the profile
  select and "Edit…" are disabled, "Show QR" and "Close" work, and the dialog that "Show QR" opens
  shows its model cards disabled, because a choice makes a pending slot.

Texts in cs, en and uk: the chip words ("No monitor", "<name> · on / off / connected /
disconnected", "Monitor"), "Free run" and its line, the patient line, the panel title, the hint and
the legend are in `packages/i18n/locales/{cs,en,uk}/control-panel.json`.

Requirement to test map:

- MX-71: `shell/run-header.test.tsx`, `shell/header-model.test.ts`, `ui/AppHeader.test.tsx`,
  `shell/shell.test.tsx`, `control-shell.spec.ts`
- MX-72: `shell/monitor-chip-model.test.ts`, `shell/run-header.test.tsx`, `control-shell.spec.ts`
- MX-73: `shell/run-header.test.tsx`, `shell/shell.test.tsx`, `control-shell.spec.ts`
- MX-74, MX-75: `device/monitor-panel.test.tsx`, `device-tab.spec.ts`, `device-list.spec.ts`
- MX-76: `device/monitor-panel.test.tsx`, `device-settings.spec.ts`
- MX-77: `device/monitor-panel.test.tsx`, `device-tab.spec.ts`
- MX-78: `device/monitor-panel.test.tsx`, `shell/run-header.test.tsx`, `shell/shell.test.tsx`
- MX-79: this section

#### The content of the panel "Monitor" (PV-03..PV-09)

The content of the panel "Monitor" lists every monitor of the session, of any model, and controls
one of them.

- **Order.** From the top: (1) the list with its head row ("Monitors in this training" in bold at
  heading size, the muted count and the secondary "+ Add a monitor", never an accent button, UI-26)
  and, under the rows, the hint and the legend of "Control" and "Open here" (caption size, muted,
  the two words bold); (2) "Power"; (3) the profile card.
- **On the desk, not here.** The artefacts are in "Advanced" of the mixing desk (MX-45), and the
  sensor switches, the pads, the ECG leads, the therapy cable and the NIBP group are on the desk too
  (MX-61..MX-66, MX-69): the panel holds the list, the power and the profile.
- **Device row.** One `ItemCard` (`ui/`, UI-29) per device in join order (`DeviceRow`): a 36 px
  model tile, the name in bold (the device label, else the model name, with the short instance id
  when the plain name is shared, FX-06), the muted line "<model> · <short instance id, mono> ·
  <profile name> · <mode> · <energy>" (mode and energy from `statusStripFields`; while another
  profile waits for the next power-on the profile part reads "<active> · after power-on <pending>",
  ST-08), the SYNC and PACER badges (PS-04, `statusStripBadges`), a status pill ("Connected · on"
  `ok`, "Connected · off", "Disconnected", all words and neutral but the first, UI-32),
  "Controlling" (`selected` tone) on the controlled device or "Control" (secondary) on the others,
  and the icon button "⚙" (accessible name "Monitor settings of <name>") that makes the device the
  controlled one and opens its settings editor. The controlled device has the 2 px accent edge.
- **Controlled device.** The controlled device (PV-05, `device/controlled-device.ts`, created by the
  run screen and shared with the header's pacing chip and monitor chip) is the one chosen with
  "Control" (`openresus.controlPanel.selectedDevice.v1`), else the first connected device, else the
  first device even when it is disconnected, else none (MP-12; the session has no monitor model, so
  no placeholder of a model stands in). The pacing chip leads with the controlled device while it
  paces and counts the others (+N). Everything below the list is of the controlled device: the power
  rows (one battery select per slot of the model, "Mains"), the profile card and the settings
  editor; the attachments, the NIBP group and the ECG leads dialog on the desk act for it too
  (MX-61..MX-66).
- **Pending slot.** A pending slot (PV-07) is a dashed `ItemCard` without a surface ("<model> ·
  waiting to connect", the line "link created N min ago" from the session time, the pill "Waiting"
  `warn`, "Show QR" and, for a stored slot, the quiet "Cancel").
- **Empty list.** While the session has no device the list says `device.list.empty` ("No monitor is
  connected yet.") and shows no cards, no profile card and no placeholder slot (MP-12).
- **Stored slots.** Stored slots live per tab in `sessionStorage`
  (`openresus.controlPanel.pendingDevices.v1`: the session id, the model, the session time of the
  link and the instances of that model the session already had); the first device of the model whose
  instance the slot did not know replaces it; a reload keeps it.
- **Add monitor.** The dialog "Add a monitor" (MX-75) has the lead and three numbered sections
  (UI-30): 1 "Model" (the model cards as a radio group, moved with the arrow keys; the first monitor
  model of the registry is preselected, and the dialog is the only place where the instructor picks
  a model), 2 "Setup profile" (the select of the chosen model, preselected with the session default
  of that model; a change sends `setDefaultSetupProfile` for that model; the quiet "What does a
  profile set?"), 3 "Connection" (the QR code of `/d/<code>/<model>`, the link in the mono field,
  "Copy link", "Copy without sound" with `?sound=off`, the quiet "Open here (new window)" and the
  note that the monitor appears in the list when it connects); the footer has "Close" and the accent
  "Done". The dialog makes the slot of the model it opens for (a change of the model inside it takes
  back the slot that this opening made); closing keeps the slot.
- **Profile explainer.** "What a setup profile is" is a `Dialog` shared by the setup, the
  add-monitor dialog and the profile card.
- **Profile card.** The profile card ("Setup profile", the device name muted, the select and the
  small "Edit…" right-aligned in the head from `--wide`, full width below) has the paragraph on
  providers, the hint of the model (`profileHintKey`, FD-04) and the chips "Start"
  (`simulation.startMode`), "Default mode", "Energy", "Metronome" and "ECG transmission target",
  read from the values of the profile in force through the per-model table of
  `device/profile-summary.ts` (MonitorL15: the mode of the L15-PWR-010 rule, the manual energy
  protocol, else the default energy of the pads (OQ-378), the metronome with the adult ratio, the
  default transmission site; MonitorC3: a dash for the default mode (OQ-851, C3-PWR-020), the
  default destination (else the first one) for the transmission, the energies and the metronome
  autostart modes). A deleted profile shows "Custom profile (deleted)" and the chips of the factory
  stand-in.
- **MonitorC3.** A connected MonitorC3 changes what the view shows: three battery selects in the
  slot order of the conditions view ("Display module", "Patient module", "Therapy module", plain
  percentages) and the "Mains" switch (CC-05); the mode words "Monitoring", "AED", "Manual" and
  "Pacing", a "Sync" or "Auto Sync" badge only in the manual mode and the pacer badge "FIX",
  "DEMAND" or "OVERDRIVE" with "· stopped" in the `warn` tone while stopped (CC-06); the Pacing
  dialog and the pacing chip (CC-07); the NIBP interval of 1 to 60 min (CC-08); the lead table of
  the model in the ECG dialog (CC-09); the settings editor from the C3 descriptors (CC-10).
- **NIBP.** The NIBP group (NX-01) is the dialog of the channel NIBP (MX-65,
  [Sensors, pads and the advanced dialogs of the channels](#sensors-pads-and-the-advanced-dialogs-of-the-channels-mx-61mx-70)).
- **Other rules.** Select and buttons are disabled while another command is in flight. Power is
  always shown, not folded. Selection is per browser (`openresus.controlPanel.selectedDevice.v1`).

#### Sensors, cable and electrodes (CR-19..CR-21, DV-01..DV-08, EL-01..EL-09)

The cards of the sensors, the therapy cable and the NIBP cuff belong to the mixing desk
([Sensors, pads and the advanced dialogs of the channels](#sensors-pads-and-the-advanced-dialogs-of-the-channels-mx-61mx-70),
MX-61..MX-69). The requirements of this section define what their dialogs show and send.

The ECG dialog: "Cable" as four choice cards (`role="radio"`): None "cable disconnected", 3 leads "3
electrodes", 5 leads "5 electrodes" and 12 leads "10 electrodes"; with a cable it shows every
electrode as a toggle tile (IEC colour dot, grouped into limb and chest), a hint line for the
electrode last focused, hovered or pressed, the quiet "Connect all", the secondary "Cancel" and one
primary "Apply". Nothing is sent before "Apply"; the form is seeded only when the dialog opens. The
protocol still carries `setAttachment { attachment: "ecgLeads", value: { set, off } }`.

### Phase strip and the bar under it (MX-10..MX-19)

ADR 0030. Code in `control-panel/scenario/`: `RunStrip.tsx`, `PhaseCards.tsx`, `StripBar.tsx`,
`StripJumpDialog.tsx`, the pure `phase-cards-model.ts` and `strip-bar-model.ts`,
`use-strip-controls.ts`.

- **Rows of the grid.** While `session:state.scenario` is not `null` the run screen has a strip
  under the header at every width, in a grid row of its own (`strip`), and under it the row `bar`;
  without a scenario neither is drawn and no row is left.
- **Cards.** One card per phase in the order of the scenario in a list ("Scenario progress") that
  scrolls sideways inside itself and never the page: 158 px wide from 700 px of the run screen (a
  container query, UI-22), 138 px below it, at least 56 px high.
- **Lines of a card.** Line 1 is bold "<n> · <title>" ("✓ · <title>" for a past phase), line 2 muted
  what the phase applies (the rhythm of the phase and up to two of its vitals, "Sinus rhythm · HR
  100 · NIBP 90/60"; the heart rate comes before the pressure, the SpO2, the EtCO2, the respiratory
  rate and the temperature; it is cut with an ellipsis and followed by the bold danger word
  "deterioration" on a deterioration phase) and line 3 the tag of the first transition in the order
  of the scenario file whose target is the phase and whose source is not the instructor ("AUTO
  <label>" with a pill in the mode `auto`, "<label>" in the mode `ask`). The lines come from the
  built-in scenario file (`scenarioDefinition` of the checklist id of the session) and
  `scenario:progress`, on the client; a scenario this build does not have shows the title only.
- **States.** Past (✓, the raised surface, muted text), current (`aria-current="step"`, a 2 px ink
  edge on the selected surface), future (neutral), a deterioration phase (a dashed danger edge and
  the word, not colour alone) and, after the end of the scenario, every card disabled (the row takes
  the focus then, so the keyboard can still scroll it).
- **Scrolling.** A new current card is scrolled into view by the row alone
  (`scroll-behavior: smooth`, `auto` under `prefers-reduced-motion`).
- **Jump.** A tap on a card that is not current opens "Go to the phase <title>?" (an adaptive
  `Dialog`: centred from 700 px, a bottom sheet below) with the box "SETS" (the same line 2) and,
  only while the screen reports unsent changes (`hasDrafts`), "Unsent changes to the vital signs
  will be discarded."; "Go" sends `fireTransition` with the index of a listed transition of the
  current phase that leads to the target, else `goToPhase`; Escape and "Cancel" cancel and the focus
  returns to the card; a tap on the current card does nothing.
- **Tasks button.** The button "Tasks m/n" stands before the cards (MX-20,
  [Tasks panel](#tasks-panel-mx-20mx-27)).
- **Bar.** The bar is the first that applies: the pending automatic transition ("TRANSITION ·
  AUTOMATIC IN 0:08", "→ <phase> · Why: <reason>", "Cancel", "Now"), the proposal (a polite status
  "PROPOSED TRANSITION TO THE NEXT PHASE · WAITING FOR CONFIRMATION", "Reject", "Confirm"), each in
  the accent tint and the danger tint for a deterioration target (`box-model.ts`, `card-actions.ts`
  and the countdown of the scenario time are the ones of the card), else, only while the scenario
  runs and the patient was changed by hand since the phase was entered
  (`scenarioPatientOverridden`), the warn tint "Changed by hand: <words>. The scenario goes on."
  with "Set from the phase" (`setPatientFromPhase`); nothing while the scenario drives the patient
  and nothing after its end.
- **Commands.** One command is in flight at a time (the buttons are greyed and `aria-busy` until the
  answer), a refusal is said in a live region under the cards with `refusal-text.ts`, and every
  control is disabled while not joined.

Tests: `phase-cards-model.test.ts` (MX-12, MX-13), `strip-bar-model.test.ts` (MX-15, MX-16),
`run-strip.test.tsx` (MX-10..MX-17), `run-frame.test.tsx` and `shell.test.tsx` (MX-10),
`e2e/journeys/scenario-view.spec.ts`, `scenario-phone.spec.ts` and `control-shell.spec.ts` (MX-10,
MX-11, MX-14, MX-15, MX-13) and the baselines `control-scenario-*` of
`e2e/visual/control-panel.spec.ts` (MX-10..MX-16).

Texts in cs, en and uk (`controlPanel.scenario.strip.*`).

### Tasks panel (MX-20..MX-27)

ADR 0030 point 3.

- **Button.** The first item of the phase strip is the button "Tasks m/n" (`TasksButton.tsx`, the
  pure `tasks-button-model.ts`): m is the number of met tasks and n the number of all tasks of the
  current phase ("0/0" for a phase without tasks), after the instructor ended the scenario only the
  word "Tasks"; there is no button without a scenario. It is a 56 px high bordered button (centred
  vertically in the strip, not stretched to the height of the cards) on the raised surface with
  `aria-haspopup="dialog"` and the name "Tasks 1/4", the word and the counts in two lines below 700
  px of the run screen and in one line from it (a container query), followed by a hairline
  (`--color-line`) that separates it from the cards; it is never disabled, because the panel says by
  itself that it is not joined.
- **Panel.** A tap opens the panel (`TasksPanel.tsx`, `RunStrip` owns the state): the `panel`
  presentation of `Dialog` (MX-06: from the right from 700 px at 620 px, covering the window below
  it) titled "Scenario · <title>" (`controlPanel.scenario.tasks.title`) with the × button.
- **Content.** It holds `ScenarioContent.tsx`: the patient badge, "met m/n · late k", "Automatic |
  Ask" (`setTransitionMode`), the danger "End scenario" with its dialog (hidden after the end), the
  hint and "Recording time", the current phase with its tasks (three states by a tap), "TRANSITION
  TO THE NEXT PHASE · tap to force" with the transition rows, the past phases, the groups of extra
  tasks and "Note…" ([Scenario content](#scenario-content-sv-01sv-04), SV-01..SV-04). It does not
  hold the title above the counts (the panel head carries it), the phase row (the strip is the phase
  row) or the pending box and the proposal (the bar under the strip, MX-15).
- **Transition rows.** The transition rows (`TransitionList`, `transition-rows.ts`, MX-21) are at
  least 48 px high: "→ <phase>" with the label, the source badge (Monitor, Time, Task, Patient,
  Instructor) with a tooltip, a countdown for a time transition, a red border (solid) and a fill
  that grows with the elapsed share for a deterioration, an accent edge for the proposed one,
  "rejected" for a suppressed one and the words of what a waiting transition waits for; a tap sends
  `fireTransition` without a question. The countdown and the fill are worked out from the scenario
  time now (the run time of the panel, which stands still while paused) and the time left of the
  view (`scenarioMs` + `countdownMs` - now); the 1 s tick of the session clock moves them and they
  are hidden from assistive technology.
- **Commands.** One command is in flight at a time (the buttons are greyed until its answer), a
  refusal is said in a live region (`controlPanel.scenario.refusal.*`), and not joined greys every
  button with the reason; the buttons are `compact` (36 px, a 44 px target from a pseudo element).
- Tests: `transition-rows.test.tsx` (MX-21).
- **Layout and lifetime.** The content is one column at every width (`data-density="compact"`). The
  panel is built only while it is open, so its "Recording time" starts at "now" each time and its
  time choices have their own ids.
- **Unsaved note.** Closing it by ×, Escape or a click outside with an unsaved category note asks
  "Discard changes?" (`NoteGuard` and `DiscardNoteDialog`, asked directly by the panel, not through
  the navigation guard; "Keep editing" keeps the panel open, "Discard" forgets the drafts of the
  checklist and closes it); the drafts stay per checklist and category (`note-drafts.ts`).

Tests: `tasks-button-model.test.ts`, `tasks-panel.test.tsx` (MX-20..MX-23), `card-model.test.ts`,
`run-frame.test.tsx` and `shell.test.tsx` (MX-24); the journeys read the record of the run in the
debriefing chronology (`DebriefingPage`, MX-25: `transmission`, `control-dock`,
`scenario-languages`, `scenario-trauma-ask`, `ukrainian-full`); `scenario-view.spec.ts` (MX-20,
MX-21 at 1180 and 390), `control-shell.spec.ts` and the baselines of `control-panel.spec.ts`
(`control-scenario-tasks-{light,dark}-1180x820`) and `scenario-view.spec.ts`.

Texts in cs, en and uk (`controlPanel.scenario.tasks.*`).

#### Scenario content (SV-01..SV-04)

`control-panel/scenario/`, the content of the panel "Tasks". The phases are the cards of the strip
(MX-10..MX-14), and the tests of the SV IDs mount the strip and open the panel
(`tasks-panel-*.test.tsx`). It renders `scenario:progress` and the checklist the scenario compiles
to (`checklist/scenario-checklist.ts` compiles it from the same file as the server) and sends the
scenario commands; it decides nothing.

- **Header.** The title of the panel is its head's; then the `StatusBadge` "male, 62 years, 80 kg"
  (and "ended" after the end), the muted "met 3/12 · late 1", the `SegmentedControl` "Automatic |
  Ask" (`setTransitionMode`) and the danger outline "End scenario" (a `Dialog` "End the scenario?",
  then `endScenario`; hidden after the instructor ended the scenario).
- **Time of a mark.** Under the header a muted hint and "Recording time" (`TimeSelector`: now, −10
  s, −30 s, −1 min) for the marks of the view.
- **Cards.** The current phase first (an accent edge, the 36 px box with its number, the title, the
  badge "Current phase · m:ss", the count, "Note…", the description at most two lines, the rows,
  then "TRANSITION TO THE NEXT PHASE" with "tap to force" and the end block; the pending transition
  and the proposal are in the bar under the phase strip), the past phases dimmed by a recessed
  surface (the page colour, a hairline edge, a softer letter box; not by `opacity`, which would put
  the muted text under 4.5:1) with only the tasks not met or met late and "Show all" / "Hide met",
  then the groups of extra tasks (box with the initial, the muted line "more tasks outside the
  phases · categories of the scenario"); one column at every width.
- **Row.** A row is a `CheckRow`: a 30 px check box with a 2 px border (met: accent border and tint
  with ✓; AUTO and not yet confirmed: dashed border; not met: danger tint with ✗), the name, the
  yellow note of the scenario file, a caption line with the AUTO badge, the time and the source
  ("tap to confirm" for an AUTO tick nobody has confirmed), "condition for the transition to
  <phase>" in the accent colour for a task a `task` transition of the current phase names, and "late
  by m:ss" for a task met after its deadline from the entry of the phase.
- **Marking.** A tap cycles not done, met (at "Recording time"), not met, not done (`markCriterion`
  met / notMet / clear); on an AUTO tick it confirms it (met at the time of its evidence). The row
  shows its next state at once and the server state replaces it when the evaluation changes (or
  after 3 s); a refused mark gives the row back, and every refusal is said in words in a live region
  under the counts. Rows are plain buttons whose accessible name has the state in words.
- **Waiting.** Marks and notes wait until the panel is joined and the event history was read
  (OQ-329).
- **Category notes.** The category notes ("Note…" of each phase and group) stay with `CategoryNote`;
  the unsaved text of the open note is kept per checklist and category (`checklist/note-drafts.ts`)
  and asked about when the panel is closed ("Discard changes?", MX-22).
- **Other rules.** Buttons are disabled while an answer is awaited. The panel is not drawn without a
  scenario.

#### Run log

The run screen has no run log at any width (MX-24). The chronology (retracted rows, the scenario
entries, the device analysis rows) is read and corrected in the debriefing ("Chronological"), which
keeps every row; new entries go through "+ Record an event" and the dock.

### Patient: the rhythm column (MX-28..MX-37)

The run screen is the rhythm column and "Vital signs".

- From `--split` (1100 px) the rhythm column is the left column, 300 px wide (360 px from `--wide`),
  with "Vital signs", the mixing desk, to its right; the two columns fill the content area and
  each of them scrolls by itself when it is taller (`main[data-fill]` gives the frame the height of
  the content, `.columns` has one row of `minmax(0, 1fr)`, each `.column` has `overflow-y: auto`
  with a 4 px padding and an equal negative margin so the focus rings at its edge are not cut); no
  document scroll at 390, 800, 1180 and 1920 px with both disclosures open.
- From 700 px to 1099 px (the 700 px container query of `.page`) the column is a flex row that
  wraps: the rhythm card is the left half, the bar "Change rhythm" and the link "Advanced" are in
  one row beside it, and an opened disclosure is below across the width.
- Below 700 px it is one column, the rhythm card has the button "Change" (`useMinWidth(700)` swaps
  the bar for the button, so the label of the toggle differs with the width) and "Advanced" is a
  link under it; the desk follows.
- **Rhythm card.** The rhythm card "Patient rhythm" (MX-29) is a raised card with its label, the
  rhythm name bold in `--font-size-display` (it wraps, never cut), "Patient has a pulse" in
  `--color-ok` or "No pulse" in `--color-danger` and, for a perfusing rhythm only, "State" with the
  compact segmented control "Stable / Unstable" (selection mode, bound to `snapshot.hemodynamics`;
  `null` selects nothing; a choice sends `setHemodynamics` with the change time, RP-05).
- **Disclosures.** The two disclosures start collapsed and keep their state in the run screen, in
  memory only (`shell/rhythm-column-state.ts`, provided by `shell/RhythmStateProviders.tsx`); a
  reload collapses them.
- **Not joined.** Every control of the column is disabled and the disclosures still open and close;
  a command in flight marks its control `aria-busy` (MX-36).

Tests: `patient.test.tsx`, `RhythmColumn.test.tsx`, `no-therapy-patient.test.tsx` (MX-28..MX-32,
MX-36), `pacing/PacingDialog.test.tsx`, `pacing/PacingRow.test.tsx`,
`shell/pacing-dialog-state.test.ts`, `shell/pacing-indicator.test.tsx`, `shell/shell.test.tsx`
(MX-33, MX-34), `shell/run-frame.test.tsx` (the frame); the journeys `patient-tab.spec.ts` (MX-28,
MX-30, MX-32), `pacing-controls.spec.ts` (MX-33, MX-34), `next-shock.spec.ts`, `twelve-lead.spec.ts`
and `bradycardia-pacing-full.spec.ts` through `openRhythms()`, `openAdvanced()` and `selectRhythm()`
of `PatientTabPage`; the baselines of `e2e/visual/patient-tab.spec.ts`, `pacing-controls.spec.ts`,
`control-panel.spec.ts` and `monitor-without-therapy.spec.ts`.

Texts in cs, en and uk (`controlPanel.patient.*`).

#### Change rhythm (MX-30, MX-31)

- **Bar.** A bar with the title and "<n> quick" and a chevron that turns, "hide" while it is open
  (the `card` variant of `Disclosure`; below 700 px the button "Change" in the rhythm card).
- **Tiles.** Open, it shows the quick rhythms as tiles in two columns (three across a tablet of 700
  px to 1099 px): the name and under it "pulse · 60–100/min" (the `rateRange`) or "no pulse" in
  `--color-danger`; a tile without perfusion has a 4 px `--color-danger` left edge, the current
  rhythm is in the selection colours; tiles are at least 44 px high; then the quiet "All rhythms…".
- **Tap.** A tap sends `setRhythm` without `keepVitals` and without a rate (PC-06; a rate outside
  the range would be refused, so a heart rate above it goes through `setVitals hr`) and the
  disclosure stays open.
- **All rhythms.** "All rhythms…" opens the adaptive `Dialog` (a bottom sheet below 700 px of the
  overlay, a centred dialog of 54 rem from 700 px) of the same tiles under the group titles of
  `rhythm-groups.ts` in two columns (three from 700 px); a tap applies the rhythm with its default
  rate and closes the dialog.

#### After the next shock (SO-08, CR-15, MX-32)

The first block of "Advanced", only while a monitor of the session can shock (NT-02), a bold title
and no card. Under it the native select (`--control-sm`) of the width of the column. The select
lists "No change", then the presets of `GET /api/presets` without worsening and improving, then the
rhythms in the groups of "All rhythms", each with its default rate. Choosing one sends
`setNextShockOutcome`; "No change" or "Cancel" sends `null`. Armed, the muted preview ("→ Sinus
rhythm 80/min (applies to one shock only)") stands above the select and the quiet "Cancel" follows
it. The value and the preview come from `shock:state`. Select and link are disabled while not joined
and while the command is in flight (`aria-busy`).

#### Myocardial ischemia (IC-02..IC-07)

The ECG pathology of the patient (ADR 0017), set by the instructor. The second block of "Advanced"
of the rhythm column, a bold title and no card or collapsible header of its own.

- **Controls.** In this order and `--app-space-3` apart: a select "Pattern" (native `<select>` with
  `<optgroup>`, `aria-busy` as "After the next shock"): "No ischemia", then "STEMI" (8),
  "Equivalents" (4) and "NSTE" (3) in the order of `ECG_PATHOLOGY_PRESETS`; a `Stepper` "ST
  elevation ({lead})" or "ST depression ({lead})" by the `direction` and `referenceLead` of the
  preset, only for presets with an ST range (not for "No ischemia" and the fixed presets), in steps
  of `stepMm` within `minMm..maxMm`, the value "4.5 mm" through the `format` prop of `Stepper` (the
  typed entry keeps whole numbers); a select "Stage" with the five stages, only for the STEMI
  presets (`isStemiPreset`); and, while the rhythm does not show the pathology, the hint "Not shown
  with the current rhythm." in the hint style, linked to the controls with `aria-describedby`.
- **Sending.** Every choice sends `setEcgPathology` at once through the send path of the run
  screen's patient controls (a refusal goes to the live region and changes nothing): a preset with
  its `defaultMm` (or `null`) and, for a STEMI preset, the current stage when the preset before was
  a STEMI preset, else `acute`; "No ischemia" sends the preset `none` with `stMm` and `stage`
  `null`; a stage sends the current preset and ST value. The ST presses are coalesced (300 ms, the
  last value is sent) and the shown value is the pending target until the snapshot carries it, a
  refusal or 3 s after the acknowledgement. The block shows `snapshot.ecgPathology` (not
  `previous`).
- **Where it shows.** The pathology shows on the generators `sinus` with the morphology `normal`,
  `av-block-1`, `wenckebach`, `mobitz-2`, `atrial-fibrillation`, `atrial-flutter`, `svt` and
  `junctional` (IC-06); it does not show on `sinus` with a bundle-branch block, `ventricular`,
  `polymorphic-vt`, `paced`, `av-block-3`, `fibrillation` and `asystole` (`twelve-lead.md` section
  4).
- **Not joined.** Every control is disabled and muted; a command in flight disables the two selects
  with `aria-busy` while the stepper stays usable (IC-07).

Texts: `controlPanel.patient.ischemia.*` (IC-10).

#### Pacing row and dialog (PS-01, PS-02)

- **Row.** The last block of "Advanced", only while a monitor of the session can pace (NT-03): the
  row "Pacing · threshold 70 mA · mechanical capture yes" (the title alone before the first
  snapshot) with a chevron, one touch target at least 44 px high that stays usable while the panel
  is not joined.
- **Dialog.** A tap, or a tap on the header chip (MX-34), opens the Pacing dialog: the adaptive
  `Dialog` (a bottom sheet below 700 px, a centred dialog of 30 rem from 700 px), drawn once by the
  run screen (`shell/pacing-dialog-state.ts`, memory only), so the chip opens it over everything; it
  never opens by itself and is built only while it is open, so its form starts from the snapshot at
  every opening.
- **Content.** It shows one readout row per pacing device ("MonitorL15 · Demand · 70/min · 80 mA",
  the device name as in the pane picker, FX-06, with a "Paused" badge while paused; a disconnected
  device keeps its row muted with "disconnected"), then the capture line of the patient ("Captured
  electrically" = `flags.pacingCaptured` without a pulse, "Captured mechanically" = captured with
  `flags.pulsePresent`, "No capture"; accent colour for the captured states only; a polite live
  region), then the controls: "Capture threshold" (Stepper 0-200 mA in steps of 5, an off-grid value
  of the snapshot is shown as it is), "Mechanical capture" (`ToggleButton`), "Values while pacing"
  (Steppers "Systolic" 0-250 and "Diastolic" 0-150 in steps of 5 and "SpO2" 0-100, only while
  mechanical capture is on) and "Cancel" / "Apply". In ventricular fibrillation, polymorphic VT and
  pulseless VT "Mechanical capture" is off and disabled and a line says "This rhythm never captures
  mechanically."; in asystole and PEA it starts off and holds for that rhythm only (PM-03).
- **Form.** The form follows the snapshot's `pacingResponse` until a field is touched; "Apply" (the
  only primary action, `aria-busy` in flight) sends one `setPacingResponse` with the changed fields
  only, `pacedVitals` whole, and the form keeps the sent values until the next snapshot (or 3 s); a
  refusal shows "The training refused the change." and keeps the edits; both buttons are disabled
  while nothing changed or the panel is not joined.
- **Header chip (PS-03).** The header chip is the `chip` button (MX-04), shown only while a
  connected device paces. Its first line is the state (captured, no capture, paused, or "Pacing
  stopped" for a stopped pacer), its second line the rate and the current of the first pacing device,
  with "+N" for the others.

### Vital signs: the mixing desk (MX-38..MX-52)

`patient/VitalsDesk.tsx`, a section named "Vital signs".

- **Header row.** The header row (`DeskHeader`, 18 px bold title, at least 32 px high) has the
  title, the mode of MX-53, "Change over" and "Advanced" (MX-38).
- **Change time.** "Change over" is a native `Select` "Immediate / 30 s / 1 min / 2 min / Custom…"
  bound to the change time of this browser (`openresus.controlPanel.changeTime.v2`, MD-05);
  "Custom…" opens the dialog of minutes (0 to 60) and seconds (0 to 55 in steps of 5, at most 60:00)
  in the adaptive `Dialog`, "Cancel" leaves the choice as it was, and a custom time in force shows
  as an option "3:30 ✎" before "Custom…" (MX-39).
- **Channels.** Six channels (`DeskChannel`) in the order HR, SpO2, NIBP, EtCO2, RR, T (MX-40): a
  card in the paper colour with a hairline edge (MX-51) with the name (HR, SpO2 and EtCO2 in their
  vital colour, the others in the text colour), the value in the mono font on one line as a button
  with a dotted underline, the note under it (two lines of room, wraps rather than cuts), a `Fader`
  between its limits (max above, min below) and an ink outlined − and + (44 px). NIBP has two faders
  "S" and "D", one value "120/80" and one − and + that moves both pressures by their steps (5 mmHg,
  each as far as it can move, the diastolic never above the systolic).
- **View model.** The view model is a pure function (`channel-model.ts` with `channel-scalar.ts`,
  `channel-bp.ts`, `channel-note.ts`, `channel-shared.ts`, `channel-units.ts`, `channel-patch.ts`,
  `channel-entry.ts`): name, value text, note and its tone, disabled states, the fader range, value,
  tone and names, and the state of − and +.
- **Ranges and steps (MX-41).** HR 0 to 300 (fader 1, − and + 5), SpO2 0 to 100 (1, 1), systolic 0
  to 250 and diastolic 0 to 150 (1, 5; kPa 0 to 33.3 and 0 to 20.0, 0.1, 0.7), EtCO2 0 to 100 mmHg
  (1, 1; kPa 0 to 13.3, 0.1, 0.1), RR 0 to 60 (1, 1), T 20 to 45 °C (0.1, 0.1; °F 68 to 113, 0.2);
  the systolic fader never goes below the diastolic one and the diastolic never above the systolic;
  the units follow the units store (PV-10).
- **Notes.** One note per channel, the first that applies (MX-42): HR follows the rhythm ("by
  rhythm"); no value ("not measurable" in the danger tone; the value is a dash and the fader, −
  and + and the entry are disabled); SpO2 and NIBP with a forced measurement ("forced"), and "Force
  value" in place of − and + on SpO2 and NIBP of a perfusing rhythm without a pulse (VO-03); a
  running trend ("→ 120 in 0:42", NIBP "→ 110/70 in 0:42", the warn colour; the fader stands at the
  value of the patient now and a marker shows the target, MX-117, see
  [Sensor card and faders at the current value](#sensor-card-and-faders-at-the-current-value-mx-115mx-120));
  HR outside the range of the rhythm ("above the rhythm range (max 100)" / "below the rhythm range
  (min 60)", RP-06, the value is not limited); else the unit (NIBP "mmHg · MAP 93"). EtCO2 has no
  rule of its own.
- **Sending (MX-43, CF-11).** With the change time "Immediate" every value of a drag and of a key press
  goes through the 300 ms coalescing and the last value is sent; with another change time a drag
  only moves the shown value and sends one `setVitals` with `transitionMs` on release, a key press
  is coalesced like − and + so a ramp does not restart for every flush; − and + are coalesced; the
  exact entry sends at once with the change time. A local target is shown until the acknowledgement
  and a newer `patient:snapshot` `seq` (or 3 s) (`coalesced-vitals.ts`, `pushNow`); a refusal goes
  to the live region and the value returns to the snapshot.
- **Exact entry.** The exact entry (MX-44) opens on a tap of the value in the adaptive `Dialog` in
  the paper look (hairline mono fields, ink focus ring, the ink button "Apply"; NIBP with two
  fields; the error states the range and for NIBP also "the diastolic must not exceed the
  systolic"); it is disabled where the channel is.
- **Advanced.** "Advanced" (MX-45) opens a panel under the header with "Shock" ("▼ Deepen shock" and
  "▲ Ease shock" with the caption of their `vitalSteps`, the presets `worsening` and `improving`
  with the change time), "Artefacts" (the checkboxes "Patient motion" and "Electrical noise",
  `setFlags`, optimistic with a pending state) and, while the measurement is forced, "Measurement"
  with "forced", its line and "Back to automatic" (VO-03).
- **Layout (MX-46).** From 700 px the channels are vertical in a grid of `1fr 1fr 2fr 1fr 1fr 1fr`
  (NIBP twice as wide as one of the others at every width) and fill the desk; from `--split` the
  desk is as high as its column, the channel area takes the height that is left (never below 20 rem,
  which keeps a fader track at 80 px; then the column scrolls) and the − and + row is at the bottom;
  from 700 px to 1099 px the faders have a floor of 16 rem. Below 700 px each channel is a row: name
  and note at the left, the value at the right and under them one line "− [min track max] +" per
  fader (NIBP two lines "S" and "D" that each have their − and +, which move that pressure;
  `useMinWidth(700)` chooses the orientation of the faders, the rest is CSS).
- **Names (MX-47).** The slider "<name> <unit>" ("HR /min", "Systolic mmHg"), the value button
  "Enter <name>, <value> <unit>", the steps "Decrease <name>" / "Increase <name>" (the phone lines
  name their pressure); the faders are reached by Tab in channel order and the value text of a
  slider has its unit.
- **Not joined (MX-49).** Every control of the desk and "Change over" are disabled and "Advanced"
  still opens (its controls are disabled).
- **Every model.** The desk is the same for every model and for a session without therapy (MX-50).

Tests: `channel-model.test.ts`, `channel-patch.test.ts` (MX-40..MX-42, MX-44, MX-47, MX-49),
`desk.test.tsx` (MX-38..MX-51), `custom-change-time.test.tsx` (MX-39), `coalesced-vitals.test.ts`
(MX-43), `units.test.tsx` (PV-10), `no-therapy-patient.test.tsx` (MX-50); the journeys
`patient-tab.spec.ts` (MX-39, MX-42, MX-43, MX-45, MX-46 at 390, 800, 1180, 1920 and 1180 x 640),
the baselines of `e2e/visual/patient-tab.spec.ts`, `control-panel.spec.ts`, `device-tab.spec.ts` and
`monitor-without-therapy.spec.ts`.

Texts in cs, en and uk (`controlPanel.patient.*`).

#### "Prepare and send" (MX-53..MX-60)

- **Modes.** Two modes, "Immediate" and "Prepare and send", chosen with a `ChoiceGroup` (two
  columns) in the header row before "Change over" (MX-53); the choice is kept in this browser in
  `openresus.controlPanel.deskMode.v1` (`now` or `prepare`, read with Zod in `shell/desk-mode.ts`; a
  missing or invalid value is `now`).
- **Owner.** The mode and the drafts belong to the run screen, not to one of its parts: `RunScreen`
  creates them (`patient/desk-drafts.ts`, `DeskDraftsContext`), so they outlive the opening of a
  panel, a dialog or the frame and live in memory only (a reload loses them without a notice).
- **Drafts.** In `prepare` a change of HR, SpO2, systolic, diastolic, EtCO2, RR or the temperature
  (a fader drag or key, − and +, the exact entry, whose button then reads "Prepare" instead of
  "Apply") becomes a draft of that vital and sends nothing (MX-54): a later change replaces it, a
  draft equal to the value the patient has is removed, and the draft pressures stay coherent with
  each other and with the snapshot (a drafted systolic below the diastolic goes up to it, a drafted
  diastolic above the systolic goes down to it). The steps start from the draft. Every other control
  (rhythm, State, Shock, the artefacts, "Force value", sensors, pads, CPR) sends at once as in
  "Immediate".
- **Model.** The state is a pure model (`draft-model.ts`: add, replace, remove, coherence, the count
  of changed channels, the payload in mmHg and °C, the discard triggers; MX-60) with the controls on
  top (`use-draft-controls.ts`).
- **Channel with a draft.** A channel with a draft (MX-55) has a 2 px frame in the warn colour, the
  value in the warn colour and the note "now 100" ("now 90/60" for NIBP, in the units of the panel)
  in place of the unit (after "by rhythm" and "not measurable", before "forced", a trend and the
  range; a channel whose sensor is off says "monitor shows nothing" before the draft note, MX-62, so
  the draft then shows only in the frame, the value, the bar and the fader); its fader is in the
  `draft` tone (NIBP per pressure) and its slider's value text adds "unsent" ("98 %, unsent"); a
  channel that is disabled (MX-42) takes no draft and keeps the muted fader while the panel is not
  joined, the frame stays.
- **Draft bar.** While drafts exist in `prepare` a bar stands under the header (`DeskDraftBar`,
  MX-56): a warn dot, "n unsent changes" (plural forms of cs, en and uk, NIBP counts once), the
  quiet "Discard changes" (removes every draft, sends nothing) and the primary "Send", which sends
  one `setVitals` with every draft and the change time; on the acknowledgement the drafts that were
  sent and are unchanged leave (a draft changed while the command was in flight stays) and the
  channels keep the sent values until a newer snapshot or 3 s (`hold` of `coalesced-vitals.ts`, as
  after a press in "Immediate"), on a refusal they stay and the refusal is said in the live region,
  "Send" is disabled and `aria-busy` while the command is in flight and disabled while the
  connection is lost (then it is described by the bar of the lost connection,
  `run-connection-banner`, MX-85; the drafts stay). On the phone the count is cut with an ellipsis
  and the quiet button reads "Cancel" (its name stays "Discard changes").
- **Discard (MX-57).** The drafts are removed and a neutral toast says why ("Unsent changes
  discarded: the phase changed." / "…the rhythm changed." / "…the run ended.") when the id of the
  current phase of `scenario:progress` changes, when the rhythm id of the snapshot changes and when
  the run phase becomes `ended`; a first reading is not a change, the end of the run is named before
  the phase and the phase before the rhythm in one reading, and a phase jump that also changes the
  rhythm names whichever of the two messages the panel receives first (the server sends them
  separately).
- **Switching the mode.** Switching to "Immediate" with drafts opens the dialog "You have unsent
  changes" (`SwitchModeDialog`, MX-58): "Send" sends and then switches (a refusal keeps `prepare`
  and the drafts), "Discard" removes the drafts and switches, "Cancel" (also × and Escape) keeps
  `prepare`; without drafts it switches at once; centred from 700 px, a bottom sheet below.
- **Jump dialog.** The jump dialog of the phase strip says "Unsent changes to the vital signs will
  be discarded." while drafts exist (MX-59, `RunStrip` takes `hasDrafts`).
- **Toast.** The toast is the `ToastHost` of `ui/Toast.tsx`, drawn once by the run frame above the
  dock (the page gives `--toast-inset: var(--bar-height)`), one at a time, closed after 5 s of the
  injected clock or with × (MX-60; `shell/toast-store.ts` is the way a part of the screen shows one,
  the refusals included).

Tests: `draft-model.test.ts` (MX-54, MX-57, MX-60), `desk-drafts.test.ts` (MX-53, MX-57),
`desk-prepare.test.tsx` (MX-53..MX-58), `channel-model.test.ts` (MX-55), `coalesced-vitals.test.ts`
(MX-56 `hold`), `run-drafts.test.tsx` (MX-57, MX-59, MX-60), `desk-mode.test.ts` (MX-53),
`toast-store.test.tsx`, `draft-notice.test.ts` (MX-57); the journeys
`e2e/journeys/desk-prepare.spec.ts` (MX-54..MX-60 on the real server) and the baselines of
`e2e/visual/desk-prepare.spec.ts` (1180 x 820, 1920 x 1080 and 390 x 844 with two drafts, the switch
dialog, the notice).

Texts in cs, en and uk (`controlPanel.patient.*`, `controlPanel.shell.toastClose`).

#### Sensors, pads and the advanced dialogs of the channels (MX-61..MX-70)

ADR 0030. The attachments, the ECG leads, the therapy cable and the NIBP group are on the mixing
desk and in the dialogs of its channels.

- **Sensors (MX-61).** Each channel starts with the `SensorSwitch`
  (`device/sensors/SensorSlot.tsx`): HR "ECG leads", SpO2 "SpO₂ probe", NIBP "Cuff" (across both
  faders), EtCO2 "Capnography", T "Temperature probe", and RR the dashed "no sensor" (no control). A
  probe switch sends `setAttachment` for the controlled monitor's patient, with an optimistic state
  (`createPendingToggle`: the switch shows the wanted state at once and returns when the command is
  refused) and a busy look while the command waits for its answer; the state is a word in its
  description ("connected" / "not connected"). The switch is the whole card of MX-115 (56 px high,
  one line of label cut with an ellipsis, MX-116); below 700 px the card is the first column of the
  row. The state of the sensors, the dialogs and the commands are made by `createSensorControls`
  (`device/sensors/use-sensor-controls.ts`), one per desk.
- **Sensor off (MX-62).** The channel keeps its fader, its − and + and its entry; its value is grey
  and its note is "monitor shows nothing" unless "by rhythm" or "not measurable" (MX-42) applies:
  the note order is "by rhythm", "not measurable", "monitor shows nothing", a draft (MX-55),
  "forced", a trend, the range, the unit (`patient/channel-note.ts`, `channel-sensor.ts`). RR
  follows the Capnography switch in both directions (the respiration rate of every device comes from
  the capnogram).
- **ECG (MX-63).** Turning ECG off sends the cable "None" at once; turning it on opens the ECG
  dialog (MX-64) with the last cable this tab saw (`device/sensors/last-cable.ts`, kept by the run
  screen, not stored) preselected, without its off electrodes, else three leads; nothing is sent
  before "Apply", "Cancel" sends nothing and leaves the switch off.
- **Dialogs (MX-64, MX-65, MX-66).** The sliders icon beside the name of HR opens the same ECG
  dialog, seeded with the cable now, that of NIBP opens "Blood pressure (NIBP)"
  (`nibp/NibpDialog.tsx`: "Next measurement fails" with "Cancel" while armed, "Fail now" and its
  small dialog, "Measuring…" and "Interval 5 min", the hint "“Fail now” can be used only during a
  measurement." and "Done"; its content is hidden while the panel is not joined or no monitor is
  controlled, NX-01).
- **Pads (MX-66).** The pads card stands right of the channels from 700 px, as a seventh column of
  the channel area (`0.9fr`, a little narrower than a single channel, with the column gap of the
  area halved and the − and + of a channel without a gap, so that 2 × 44 px fit into a channel) and
  as high as its content, and is the last card of the desk's column on a phone: the `SensorSwitch`
  "attached" / "not attached" (`setAttachment pads`), the title "Pads" and a sliders icon that opens
  "Defibrillation pads" (`PadsDialog.tsx`) with "Therapy cable" Connected / Faulty
  (`setTherapyCable` for the controlled monitor; only for a model with `therapyCable`, NT-05) and
  the hint that says what the switch means. The card is absent while no monitor of the session can
  shock or pace (NT-04).
- **Sliders icon (MX-67).** The compact `IconButton` (32 × 28 px) named "Advanced: <name>"
  ("Advanced: HR", "Advanced: NIBP", "Advanced: Defibrillation pads"); the name row of the channel
  is at least 44 px high and is its target; the other channels have none.
- **Disabled (MX-68).** Without a controlled monitor or while the panel is not joined every switch,
  the pads switch and the icons are disabled and described by "Available after the device connects",
  and no dialog opens.

- **Both modes.** The sensor switches and the dialogs send immediately in both modes of the desk
  (the drafts of "Prepare and send" hold only the numeric vitals).

Tests: `channel-model.test.ts` and `channel-sensor.test.ts` (MX-61, MX-62), `sensors.test.tsx`
(MX-61..MX-63, MX-67, MX-68), `sensor-dialogs.test.tsx` (MX-64, MX-65 on the whole panel),
`pads.test.tsx` (MX-66, NT-04, NT-05), `NibpDialog.test.tsx` (MX-65), `last-cable.test.ts` (MX-63),
`device.test.tsx` (MX-69); the journeys `device-tab.spec.ts` and `patient-tab.spec.ts` (MX-61, MX-63
on the real server, MX-67 sizes) and the baselines `desk-sensors-*` and `desk-pads-dialog` of
`e2e/visual/patient-tab.spec.ts`, `desk-ecg-dialog` of `device-tab.spec.ts` and `desk-nibp-dialog`
of `device-state.spec.ts`.

Texts in cs, en and uk (`controlPanel.device.*`, `controlPanel.patient.sensorOff`).

#### Sensor card and faders at the current value (MX-115..MX-120)

- **Sensor card (MX-115, MX-116).** `SensorSwitch` is one `button role="switch"` across the whole
  card (the details are in [Run-screen building blocks](#run-screen-building-blocks-mx-01mx-09)); a
  tap on the padding or the label toggles it. The accessible name is the full label, the state word
  and the reason "Available after the device connects" are its description, a pending command is
  `aria-busy` with the busy look; the commands, the optimistic state and the ECG dialog are those of
  MX-61 and MX-63. The card is the top slot of every channel at every width (desk columns from 700
  px, the first column of the phone row); the RR placeholder has its size and frame and is no
  control. The pads switch (MX-66) is the same card; "Pads" and the sliders icon stay separate
  controls beside it, never inside the switch. The channel card has the padding of 8 px 6 px and the
  gap of 6 px; a channel whose content is narrower than 88 px (2 x 44 px, the − and + side by side;
  820 x 1180 and 1100 to 1180 px) is its own container and gives the side padding back by a negative
  margin of its children, so the steps stand side by side.
- **Faders at the current value (MX-117..MX-119).**
  - With no draft and no hold the fill and the handle of every channel fader (HR, SpO2, NIBP
    systolic and diastolic, EtCO2, RR, T) show the value of the last snapshot, which the server
    interpolates, so during a trend they follow it.
  - While a trend runs (`patient:trends`) a 2 px marker across the track in the warn colour,
    `aria-hidden`, shows the target; the fill is in the warn tone while the trend runs and in ink
    otherwise; the note "→ 120 in 0:25" stays; `aria-valuetext` adds the target ("88 /min, target
    120", `controlPanel.patient.faderTarget`). When the trend ends the marker goes.
  - Between two snapshots the fill and the handle move with a linear CSS transition of 250 ms,
    `FADER_GLIDE_MS` (`ui/fader-math.ts`) and `--fader-glide` in `Fader.module.css`; a fader is
    `smooth` only while its value comes from the snapshots, so a drag, a key press, the exact entry,
    a hold and a draft are never animated or held back, the slider value always equals the value
    shown, and with `prefers-reduced-motion: reduce` everything jumps.
  - − and + step from the target of the trend (`stepBaseVital` keeps the held value, then the end of
    the trend, then the snapshot for the step only).
  - The marker follows a held value that was sent with a change time above 0
    (`ChannelInputs.changeTimeMs`), so it moves to the new target at once; during the hold (MX-56,
    `PENDING_CONFIRM_MS`) the fader stands at the sent value, and with a change time above 0 it then
    returns to the value of the next snapshot and moves towards the marker; with the change time
    "Immediate" it stays there.
  - A draft (MX-54, MX-55) wins over the current value and the marker shows the target of the
    running trend; a disabled channel keeps the muted fader without a marker.
- **Logo (LL-41).** The `plain` header of the landing page, the setup and the monitor picker shows
  the ECG `LogoTile` (decoration) before "OpenResus" at every width (except in a header box narrower
  than 326 px, LS-08); the run header keeps no logo.
- **The section on the page (LL-42..LL-44).** See
  [First screen](#first-screen-ll-01ll-19-ll-40ll-44): the section is always under the first screen,
  "How it works" scrolls to it and moves the focus to its heading, and loading stays light.

Tests: `ui/SensorSwitch.test.tsx` (MX-115), `ui/Fader.test.tsx` and `ui/fader-math.test.ts` (MX-117,
MX-118), `patient/channel-model.test.ts` and `patient/desk.test.tsx` (MX-117, MX-119),
`device/sensors/sensors.test.tsx` and `pads.test.tsx` (MX-115, MX-116), `ui/AppHeader.test.tsx`,
`landing/LandingHeader.test.tsx`, `preparation/setup-screen.test.tsx` and
`device-host/DevicePickerPage.test.tsx` (LL-41), `landing/LandingPage.test.tsx`,
`landing/LandingBottomRow.test.tsx`, `landing/HowItWorks.test.tsx` and
`landing/steps-section.test.tsx` (LL-42..LL-44); the journeys `patient-tab.spec.ts`
(MX-115..MX-117), `dev-ui.spec.ts` (MX-115, LL-41), `landing.spec.ts` (LL-41..LL-43),
`landing-performance.spec.ts` (LL-44) and the baselines `desk-trend`, `desk-sensors*` of
`e2e/visual/patient-tab.spec.ts`, `landing-*` of `e2e/visual/landing.spec.ts`.

#### Spacing of the phone row (MX-121..MX-129)

The distances inside the row of a channel below 700 px.

- **Card (MX-121, MX-122).** The padding of the row is 4 px above and below and 6 px at the sides,
  so with the 1 px hairline the sensor card (or the RR placeholder) starts 7 px from the left and 5
  px from the top outer edge, the value button and every + end 7 px before the right edge and the
  last line (or "Force value") ends 5 px above the bottom edge; a row with a draft keeps its 2 px
  warn frame without giving the pixel back, so the content stands 8 px and 6 px from the outer edge
  (the column card gives it back, MX-116). The head, every fader line and the row of "Force value"
  are 4 px apart (`--app-space-1`): the 4 px is the top margin of a line and of the force row, so no
  gap lies between the name row and the note.
- **Gaps (MX-123, MX-124).** The head parts are 8 px apart (the sensor card of 88 px, the name row
  with the sliders icon at its end over the note, the value button) and the parts of a line 6 px (−,
  the letter S or D of NIBP, the fader, +); the 6 px is `0.375rem`, as in the column card, there is
  no token. A line without − and + has the fader across the content width.
- **Sizes (MX-127).** The sensor card is 56 px high and the buttons are 44 px; the fader box of a
  row with one line is the row width less 114 px (2 px border, 12 px padding, 2 x 44 px, 2 x 6 px;
  244 px at 390 px), and at 320 px every track is still 80 px or more. The target of the sliders
  icon stays 44 px high and 44 px wide, but reaches 4 px above the name row and 12 px below it in
  the row, so that it stays inside the row when the head is higher than the sensor card (a note of
  two lines) and the name row stands 5 px from the top edge; the icon has a `scroll-margin-block` of
  12 px, so a scroll to it (a focus, `MX-67`) brings the whole target into view when the row stands
  at the edge of the scrolling area above the dock.
- **Heights (MX-125).** A row with a note of one line is 114 px high (116 px with a draft), NIBP 162
  px (164 px), a row that offers "Force value" has one more 4 px gap and the 44 px button, in every
  state, in cs, en and uk, in both themes and from 320 px to 699 px.
- **List (MX-126).** The rows are 8 px apart; the pads card, the last card of the list, has 6 px 8
  px of padding and 8 px between its switch and its texts below 700 px, is 70 px high, and keeps its
  88 px switch column, its 56 px card and its content; from 700 px it has the padding and gap of
  MX-66.
- **Column (MX-128).** From 700 px the column card keeps its own padding and gaps (MX-116).
- **Baselines (MX-129).** The 390 x 844 captures of the control panel hold the spacing of the rows.

Tests: the journey `e2e/journeys/desk-row-spacing.spec.ts` (MX-121..MX-128, distances between border
boxes, tolerance 0.5 px), the guards of `patient-tab.spec.ts` (MX-46, MX-67, MX-115, MX-116),
`run-screen-layout.spec.ts` (MX-104, MX-105) and `desk-prepare.spec.ts` (MX-55, MX-56), and the
baselines of `e2e/visual/patient-tab.spec.ts`, `desk-prepare.spec.ts`, `run-screen-sizes.spec.ts`
and `control-panel.spec.ts` at 390 x 844.

### Dock (MX-80, MX-81, MX-88)

ADR 0030 point 5. Three places that never move, 6.75 rem (108 px) high (`--bar-height`, RS-04): CPR,
the time card and "+ Record an event".

- **Columns.** From 700 px the columns are `minmax(0, 1fr) 19.5rem minmax(0, 1.5fr)` with an 8 px
  gap; from 500 px to 699 px CPR, the analysis tile (8 rem), the run side (8.5 rem) and "+ Event";
  below 500 px a 4 px gap and `minmax(0, 1fr) 5.25rem 6rem 4.75rem` (the label of "+ Event" is one
  size smaller there, so its text has room on both sides in cs, en and uk), all container queries on
  the screen.
- **CPR** (MX-80): off ("not running · start"), need (a rhythm without a pulse and CPR off: danger
  tint and border, "no pulse · not running"), on (ok tint and border, a pulsing dot from 500 px, the
  CPR duration, "running · tap to stop") or pending ("sending…"); the toggle is optimistic: it shows
  the new state at once and returns when the command is refused.
- **The time card** (MX-81) is `TimeCard.tsx` with `AnalysisTile.tsx` on the left, a hairline and
  `RunSide.tsx` on the right; from 700 px it is one raised card with a 1 px border
  (`display: flex`), below 700 px it dissolves (`display: contents`) into two cards of the dock's
  grid, the analysis card and the run card, each with its own border.
  - **Analysis tile.** A button that sends `recordAnalysis` (also with CPR off): the label "since
    last analysis" and "–:––" muted while CPR is off, "since analysis" and the time since the last
    `rhythmAnalysed` at or after the CPR start, or since the CPR start when there is none (RP-04),
    paused time left out, while it is on, "analyse now" in the danger colour from 2:00
    (`ANALYSIS_DUE_MS`); the bar of the 2:00 limit is `--color-accent`, `--color-warn` from 1:45
    (`ANALYSIS_WARN_MS`) and `--color-danger` from 2:00, and the time takes the same colours (the
    words "analyse now" carry the due state, so colour is not the only cue, UI-32). The tile has no
    border and no tint of its own in any phase and keeps one height.
  - **Run side.** It shows "ready 0:00" and ▶ in preparation (`startRun`), "run" with the run time
    and ⏸ while running (`pauseRun`) and "paused" bold in the warn colour with ▶ (an ok border)
    while paused (`resumeRun`), on a card tinted with `--color-warn-tint` (the whole card from 700
    px, the run card below it); the button is 44 x 44 px (RS-04) and is not drawn once the run
    ended. On a phone the label stands over the time and the button, so "paused" has the whole width
    of the card; from 500 px the label and the time stand left of the button.
- **"+ Record an event"** (MX-80, `EventSlot.tsx`) is the accent button that opens the event dialog;
  it reads "+ Record an event" from 700 px and "+ Event" below it (`useMinWidth(700)`), and the hint
  "drug · call · procedure" stands under it from `--split` only.
- **No cycle clock.** The dock has no cycle clock, no last-entry cell and no "Undo"; nothing in the
  panel sends `restartCycle` (the protocol and the debriefing know the command).
- **Hidden and disabled.** The dock is hidden after the run ended (MX-83). Not joined (MX-88, MX-85)
  every control of the dock is disabled and the dock is at 50 % opacity (`data-enabled="false"`);
  the toasts still show refusals.

Tests: `dock/dock.test.tsx` (MX-80 order, states, tints and labels by width; MX-81 every phase,
1:43, 1:44, 1:45, 1:59, 2:00 and 2:01 with the bar at 0 % and 100 %, `recordAnalysis`, paused time,
the run side in every phase; MX-88 disabled; RS-04 sizes), `e2e/journeys/control-dock.spec.ts`
(RS-04 108 px at 390, 1180 and 1920 px; MX-80 no place moves between preparation, running, paused,
CPR on and due at three widths; MX-81 312 px card from 700 px and two cards of 84 and 96 px below
it, the 44 px button inside its card, nothing cut at 390 px, the colours of the bar, the real
server).

#### Run time

Every run time the panel shows or sends leaves out paused time. The timer reads
`now - startedAtMs - pausedTotalMs` and stands at `pauseStartedAtMs - startedAtMs - pausedTotalMs`
while the run is paused; times of the record, the chosen offsets, typed run times, tallies and the
axis use `pauseIntervals` / `pausedBetween` of `@openresus/timeline` (`shell/run-clock.ts`).

### Event dialog (CR-24, CR-25, MX-82)

`control-panel/events/`.

- **Placement.** "+ Record an event" opens the dialog "Record an event", the adaptive `Dialog` (a
  bottom sheet in one column below 700 px, a centred dialog 900 px wide and never wider than the
  window minus 24 px each side from 700 px, in two columns, `dialog.eventDialog` in
  `event-sheet.module.css`): the drugs and the note on the left, the calls and the procedures on the
  right; the drugs are cards in two columns (name, tally, one button for each dose; one card per row
  from 700 px to 999 px of the window), the procedures and states 2 x n tiles.
- **Open and close.** The dialog covers the dock; Escape, × and a click outside close it, focus
  moves into it and back to "+ Event".
- **Time of an entry.** The time of an entry is "now" (the session sends no time), −10 s, −30 s, −1
  min or "other…" (a run time m:ss between 0 and now); run times leave out paused time, an offset
  never reaches before the start of the run (the dialog says so), in preparation "now" reads
  "preparation", offsets clamp at session time 0 and "other…" is disabled. The choice returns to
  "now" after every entry.
- **Sections.** In sentence case: "Drugs" with the route (i.v., i.o., i.m. or i.n.; i.v. by
  default) and a row for each of the first four drugs of the catalogue (name, a button for each
  dose, the tally "1× · 0:04 · 1:12 ago" = count, run time of the last dose and time since it, or
  "not given yet"; on phones the doses wrap under the name), "Other drug" with the dialog "More
  drugs" (MD-04: search "Search drug…", the route, a grid of tiles for each further drug and dose,
  and the last tile "+ Other drug…" with the form for a drug with its own name), "Calls" (2 x 2 and
  the resuscitation team), "Procedures" (six tiles and "More procedures…") and "Note" (1-500
  characters).
- **Doses.** A dose of the catalogue is a number and a unit, written in the language of the viewer
  ("0.5 mg", "0,5 mg", "50 ml 8.4%") and stored in the English form. The chronology, the
  debriefing and the evidence of a task write a stored dose again in the language of each viewer
  only when it is a dose of its item as the catalogue stores it; a typed dose (another drug, a
  corrected dose) stays exactly as it was typed. A dose with a route of its own is always recorded
  with that route and names it on its button ("Adrenaline 0.5 mg i.m."); any other dose takes the
  route of the sheet, and the dose buttons of a drug that is not given by that route are disabled.
- **Entries.** An entered call or procedure shows the time of its last entry that was not retracted
  and an accent bar (OQ-328). Two taps on one button within 500 ms send one entry. An accepted entry
  closes the dialog while "Close after recording" is on; a refusal keeps it open and is announced.
- **No undo here.** The panel has no undo; `retractEvent` serves the corrections of the debriefing.

Tests: `events/event-sheet.test.tsx` (MX-82 order, classes and layout rules),
`e2e/journeys/control-shell.spec.ts` (MX-82 placement at 390, 800, 1180 and 1920 px),
`e2e/visual/event-sheet.spec.ts`.

### End of the run, toasts and the lost connection (MX-83..MX-85, MX-87, MX-130)

- **Ended run (MX-83).** Once `session:state.run.phase` is `ended` the dock is not drawn and the
  first bar under the strip is "Run ended · <run time> · the training stays open" (the run time
  without paused time, `shell/run-bar-model.ts`, a polite status) with the primary button "Open
  debriefing" (`shell/RunBar.tsx`), which shows the debriefing in the frame (MX-94). After this
  panel confirmed "End run" and the server accepted `endRun`, the debriefing is shown by itself in
  the frame once (`AreaFrameState.showDebriefing`; nothing is stored, so a reload shows the screen
  with the bar only and "Back to the run" shows the ended screen with its bar); a refused `endRun`
  opens nothing and shows a toast; a run that was ended by another panel, or before this panel
  loaded or reconnected, shows the bar only.
- **Record not loaded (MX-130).** While the event log of the run could not be read (the first read
  failed and none has succeeded since, `InstructorSessionClient.history` `failed`), for example for
  a training stored by an earlier version, the bar "The run record could not be loaded, so the
  evaluation cannot be changed." (a polite status) stands under the strip, with or without a
  scenario. The controls of the patient and the dock keep working.
- **Bars (MX-15, MX-83, MX-85, MX-130).** At most one bar stands under the strip, in the order lost
  connection (also a connection over for good), record not loaded, ended run, pending transition or proposal, manual override; `RunStrip` takes
  `barHidden` and draws no bar of the scenario while the bar of the shell stands.
- **Lost connection (MX-85).** While the client joins again (`InstructorLinkState` `reconnecting`)
  the bar "Connection lost – reconnecting…" (`id="run-connection-banner"`, a polite status in the
  warn tint) stands under the strip (the setup has its own `ConnectionBanner`, SX-14); the content
  is at 50 % opacity (`data-enabled="false"` on `main`) and so is the dock, every command control is
  disabled, and every disabled control of the document that has no description of its own names the
  bar as its `aria-describedby` (one hook, `shell/use-offline-description.ts`, which also covers the
  controls that are drawn while the connection is down and takes its descriptions away when it is
  back, instead of passing an id to the components of the desk, the sensors, the dialogs and the
  panels). "More", the chips, the panels and the dialogs open and show their content, their commands
  disabled.
- **When the panel joins again (MX-85).** The transport reconnects by itself after a lost connection,
  but not after a close by the server, which closes every socket when it shuts down for a restart and
  when a training ends. After such a close the client (`client/link-recovery.ts`) closes when the
  training has ended (`session:state` with the status `ended` came first) and otherwise connects
  again after 1 s, so a training that the server keeps over a restart goes on without a reload. A
  join that is refused for the join limit of the address (`rateLimited`), a failure of the server
  (`internal`) or no answer is tried again after 2 s, then after twice the wait each time, at most
  30 s (`session/reconnect-schedule.ts`, the same for the devices). A full training (`conflict`, the
  most instructors of `MAX_INSTRUCTORS_PER_SESSION`) stops with the link state `full`; a refused
  link, an unknown training or an ended one stops with `refused`.
- **Connection over for good (MX-85).** When the panel had joined and its link state is `refused`,
  `full` or `closed`, the bar under the strip (and on the setup `ConnectionBanner`, SX-14) says "The
  connection to the training ended. Reload the page to join again." or, for a full training, "The
  training already has the most control panels. Close another one and reload this page.", with the
  primary button "Reload", which loads the page again; the content stays dimmed as while the
  connection is lost. Before the first join a full training shows the notice page of a refused link
  with the title "The training already has the most control panels." (RS-03).
- **Refusal toast (MX-84).** `InstructorSessionClient.onRefused` tells a listener about every
  command that was refused by the server, did not get an answer in time, or was not sent because the
  panel is not joined; the run screen (`shell/use-refusal-toasts.ts`) shows the danger toast of
  MX-05 (`role="alert"`, one at a time, 5 s of the injected clock or ×) with "The training refused
  the change." or, for a command of the scenario, the reason of `scenario/refusal-text.ts`, and "The
  panel is not connected to the server." for a command that was not sent (`shell/refusal-toast.ts`).
  The controls return to the state of the server on their own and say it in their live regions.
- **Notice pages (MX-87).** The "ended" notice page (RS-03) is the page of a closed training.

Tests: `shell/run-bar-model.test.ts` (MX-83, MX-85, MX-130), `shell/refusal-toast.test.ts`,
`shell/use-refusal-toasts.test.tsx`, `client/instructor-session-client.test.ts` (MX-84, MX-88),
`shell/use-offline-description.test.tsx` (MX-85), `scenario/run-strip.test.tsx` (MX-83, MX-85),
`shell/shell.test.tsx` (MX-83..MX-85, MX-130 on the whole screen), `e2e/journeys/control-shell.spec.ts`
(MX-83..MX-86 on the real server, MX-84 with a command that the server refuses).

### More menu (MX-86)

In this order:

1. "Connection QR" (the dialog of the code chip).
2. "Debriefing" (shows the debriefing in the frame, MX-94).
3. "Language" (a dialog with the language select).
4. "Units" (a dialog with the units of this panel).
5. "Dark theme" / "Light theme" (at every width).
6. "About" (the About dialog).
7. A separator, and in the danger tone "End run" (confirmation "End the run?", only while the run is
   running or paused, as the server refuses `endRun` otherwise) and "End training" (confirmation
   "End the training?", whose text says that the debriefing cannot be opened afterwards;
   `endSession`). When "End run" is not offered the separator moves to "End training".

The menu lies inside the window (FX-01). `MenuAction` of `ui/MenuButton.tsx` has `tone: "danger"`
and `separatorBefore`, with a gallery sample.

Tests: `shell/more-menu.test.tsx`, `ui/overlays.test.tsx` (MX-86),
`e2e/journeys/control-shell.spec.ts` (MX-86 at 390 and 1180 px, FX-01).

### The frame (MX-94, MX-95)

ADR 0030 point 3.

- **Openers.** "More › Debriefing", "Open debriefing" of the ended bar, the debriefing that opens by
  itself once this panel's "End run" was accepted (a panel that loads or reconnects after the end
  shows only the bar), and "Edit…" and ⚙ of the panel "Monitor" (the panel closes, ⚙ makes its
  monitor the controlled one first) show a frame over the area between the header and the dock, the
  strip and the bar included (`shell/AreaFrame.tsx`, `shell/FrameHost.tsx`,
  `shell/area-frame-state.ts`).
- **Head row.** The frame is one grid item across the rows from `strip` to `content`
  (`grid-row: strip-start / content-end`); its head row is "← Back to the run" (the `secondary`
  `Button`), the title (`h2`, "Debriefing" or "Monitor settings of <name>", the name of the
  controlled monitor as the header chip says it) and, while the run has not ended, the muted hint
  "run continues · bottom bar stays active" (`controlPanel.frame.back`, `.settingsTitle`, `.hint`);
  after the end of the run the dock is gone and the hint is left out.
- **Content.** The content below it scrolls inside the frame and is the debriefing (`DebriefingTab`)
  or the settings editor (`settings/SettingsFrame.tsx` around `SettingsEditor`), neither with a
  title row of its own (`aria-labelledby` the title of the frame), lazy loaded on first use, compact
  below `--wide` and full from it.
- **Screen under the frame.** The screen under it (the strip, the bars and the content) stays
  mounted and hidden (`hidden`), so what was set up on it (an opened "Advanced", the drafts of the
  desk, the open rhythm tiles) is there after "Back to the run"; the header and the dock stay usable
  and active, the Monitor panel, the Pacing dialog and every dialog open over the frame, and under a
  dialog the frame is inert like the header, the content and the dock (`data-modal-inert`).
- **Lost connection.** While the connection is lost the content of the frame is dimmed like the
  screen (MX-85).
- **The settings editor** is open while `DeviceTabState.editing()` says so (it belongs to one device
  instance and closes when another one is controlled or the edited one leaves, ST-06); the
  debriefing has its own flag; opening one in the frame replaces the other.
- **The navigation guard** (`shell/navigation-guard.ts`) is asked on every change of the frame: the
  settings editor registers `interceptLeave` and the notes of the debriefing register their note
  guard, so "Back to the run", "More › Debriefing" and "Edit…" ask "Discard changes?" while an
  editor or a note holds unsaved text (ST-05); the draft memory of the editor
  (`settings/draft-memory.ts`) keeps a draft whose editor is gone for the next editor of the
  instance.
- **"Edit in the scenario" of the debriefing** (MX-95) opens the panel "Tasks" over the frame
  (`scenario/tasks-panel-state.ts`, the state the strip's button shares); closing it returns to the
  debriefing. Without a scenario there is no such link.

Tests: `shell/shell.test.tsx` (MX-90, MX-94, MX-95, MX-83), `shell/navigation-guard.test.ts`,
`device/device.test.tsx` and `device/monitor-panel.test.tsx` (ST-01, ST-05, ST-06, MX-76),
`settings/settings-*.test.tsx` (the editor in the frame),
`e2e/journeys/{control-shell,debriefing,device-settings}.spec.ts` (MX-94) and
`e2e/visual/{control-panel,debriefing,device-settings}.spec.ts`.

#### Settings editor

`control-panel/settings/`. The editor of the selected joined instance, shown in the frame over the
content area (MX-94, `settings/SettingsFrame.tsx`); the header and the dock stay and keep working,
and "← Back to the run" of the frame returns. It opens on the profile of the device instance, else on
the session default of its model, else on the factory profile, and only for a connected device
(ST-01).

- **Form.** The form is generated from the device model, never from a list in the web app:
  `findSetupForm(deviceId)` of `devices/registry.ts` gives the `setupFields`, the
  `derivedSetupValues` and the optional `setupLabels` of the device definition (`option`, `group`
  and `derivedResult` lookups that return catalogue keys; a value without a key is shown as it is).
  One component per `SetupFieldControl` kind lives in `settings/fields/`; an unknown kind raises
  `SettingsError` `UNKNOWN_CONTROL`.
- **Choices and ranges.** Choices come from the profile schema (`schemaChoiceValues`), number ranges
  and list limits from the same schema, and `null` support is found by trying `null` in a valid
  draft.
- **Groups and search.** Groups and order come from the descriptors; the list starts with the first
  group of the descriptors, which is selected when the editor opens, a navigation list with
  `aria-current` (a select in compact density). The list shows every field of the selected group,
  and the search matches translated labels and hints without regard to case or diacritics across all
  groups.
- **Scrolling.** The editor is `position: relative` so the visually hidden labels of its controls
  stay inside the scrolling pane and the document never scrolls (FX-02).
- **Draft and errors.** The draft starts as `GET /api/sessions/:id/setup-profiles/:profileId`
  (checked with the model's schema), every change is checked with the schema, and a field error is
  shown in words next to the field (a Zod issue code is mapped to "outside the allowed range", "not
  allowed", "wrong format" or "does not fit the other settings"); the paths of a server
  `invalidPayload` are mapped the same way.
- **Profile select (ST-07).** The profile select lists built-ins, then the custom profiles of this training
  marked "(custom)"; a profile id the list does not have is "Custom profile (deleted)" (also in the
  profile row of the panel "Monitor"), and the editor then starts from the factory values (OQ-323).
  Its menu has "New profile…" for every profile and "Rename…" and "Delete…" for custom ones.
- **Saving.** "Save to profile" sends a `PUT` for a custom profile and opens "Save as a new profile"
  (a `POST` with `baseProfileId`) for a built-in one; "Save and apply to <device>" saves the same
  way, sends `setDeviceSetupProfile` and closes the editor, so the panel "Monitor" shows the pending
  profile. The footer counts the changes and names the changed fields that apply at once.
- **Unsaved changes.** Unsaved changes are asked about by "Back to the run", the profile select and
  every change of the frame that leaves an editor or a note with unsaved work
  (`shell/navigation-guard.ts`). Each editor registers with the guard (the settings editor, the
  category notes of the debriefing) and a change of the frame asks every one of them that holds
  unsaved text.
- **One instance.** The editor belongs to one device instance: it closes when another instance is
  selected or the edited one leaves, so it never saves or applies to a different device.
- **Draft memory.** The run screen keeps the unsaved draft of each editor whose editor is gone
  (`settings/draft-memory.ts`) and the next editor of that device instance takes it over, on the
  same profile with the same changes.
- **Transport.** `PUT` and `DELETE` go through a transport of the settings code (`fetch`; tests
  provide a fake through `ProfileTransportContext`), because `AppServices` has only `httpGet` and
  `httpPost`.

#### Debriefing (CR-26, CR-27, DB-01..DB-05)

`control-panel/debriefing/`. The debriefing is shown in the frame over the content area (MX-94, see
[The frame](#the-frame-mx-94-mx-95)), reached from "More › Debriefing", "Open debriefing" and after
"End run". The title and the way back are the frame's; the section itself keeps its name
"Debriefing" and its "+ Record later". It works after the run ended; "+ Record later" opens the
event dialog without the offsets. Below `--wide` it is compact: the tiles in a 3 x 2 grid and the
accordion and the list behind the segmented control "Evaluation | Chronological".

- **Key-time tiles.** Six key-time tiles (`keyTimes` of `@openresus/timeline`; the run length moves
  once a second with the injected clock) and, for a scenario, one tile per `keyTasks` entry after
  them: "To <task>", the run time from the start of the scenario to the moment the task was met, the
  muted "within 2:00 of phase start · on time|late" when it has a deadline (the deadline counts from
  the entry of the phase of the task, the value from the start of the scenario), "not done" when it
  was not met. The tiles wrap to a second row.
- **Card "Run timeline".** An SVG with the lanes Phases, Rhythm, CPR, Shocks and Drugs over a minute
  axis from 0:00 to the end of the run or now.
  - Phases, only with a scenario: a bar per phase instance with its title, a deterioration phase in
    the danger tint, the end of the story in the ok tint, the others raised; a small warn tick with
    the tooltip "Changed by hand" on the lane Rhythm for each change of the patient by hand.
  - Rhythm: rhythm spans named in `--color-ok` for a perfusing and `--color-danger` for a
    non-perfusing rhythm with the rhythm at the start of the run first. The lane starts with the
    last rhythm change before the start of the run, the rhythm of the patient now stands in only for
    a record without any rhythm change, and a lane without a change before the start is empty up to
    the first change. A preset applied by hand or as a shock outcome of kind `preset` sets the
    rhythm of its `rhythmId` in `PresetSummary`; a preset without one, or applied with its vitals
    only, keeps the rhythm.
  - CPR spans in the accent tint, shocks as bolts with their time, drugs as dots with the name,
    "ROSC" at its time.
  - Paused time is left out (RP-03). The drawing takes the width of the card, one drawing unit is
    one pixel, and it scrolls sideways when the run is longer than the card.
  - Under the lanes a scenario has the muted line "Course: n phases, k branches. Scenario ended at
    m:ss (cause), run ended at m:ss."
- **Category accordion.** One card per category, header buttons with `aria-expanded`, a summary line
  of the counts with the names of the items not done and not met, read-only rows, the category note.
  With a scenario the cards are the phases and then the groups of extra tasks, the summary line is
  "done n · late m · not met k · not done j" without the zero parts, a row met late shows "late by
  m:ss" next to its time, the line "met 3/12 · late 1" stands over the accordion (no critical items,
  no verdict) and the quiet "Edit in the scenario" opens the panel "Tasks" over the frame (MX-95). A
  session without a scenario has the cards of its checklist, if it has one, and no link.
- **Chronological list.** "Only A–E", the latest 200 rows with a button for older ones; one
  formatter per entry type in `ENTRY_FORMATTERS`.
  - The details of MonitorC3 are in the texts:
    "Auto Sync", "OVERDRIVE", the stopped pause and a continuous or child metronome pattern. A
    device-state row ends "· <model>" only when the run has rows of more than one model, the model
    of a row coming from `session:state.devices` and the instances the page has seen in a status or
    conditions envelope (CC-14, OQ-826).
  - A tap on a manual entry opens "Edit entry" (an `amendEvent` with the changed fields only,
    "Retract entry" after a question, the earlier values as "originally …"); a tap on any other
    entry, a mark included, opens "Note on entry" (`annotateEvent`).
  - The marks of a task show its label (not its id) in the list: the checklist of the session is
    part of the context of the row texts (`FormatContext.checklist`).
  - The device-state rows (NX-03) are rows of this list. The rows of `deviceStateRow` ("Sync on",
    "Analysis started", "NIBP 120/80 (93)", "NIBP failed: Weak pulse", written by
    `debriefing/device-state-text.ts` from the labels of the catalogue) carry the device name as tag
    (`deviceTitle`), the capture rows ("Electrical capture", "Mechanical capture", "Capture lost")
    the source "patient" (`sourceLabel` of the row, not "server").
  - The raw `pacingChanged` entries are not rows: the list shows the events `pacingRows` derives
    from them ("Pacing started · Demand · 70/min · 80 mA", "… set", "… changed", "… paused", "Pacing
    stopped"), read up to the end of the run or the session time now. The closing "set" row appears
    10 s after the last change; the list is rebuilt only when the derived rows change, not on every
    tick. A derived row has the key `<seq>-<event>` (the row id `debrief-row-<seq>-<event>`), so the
    rows of one entry stay distinct; a tap opens the note on the `pacingChanged` entry it comes
    from. The rows are not `recordEvent` items, so they never count in the drug tally and "Only A–E"
    leaves them out.

### Models without therapy (NT-01..NT-14)

ADR 0023 decisions 3 and 4. The panel reads what a model can do from `MONITOR_CAPABILITIES` of the
protocol, never from the web registry, so a session works with a model before the app registers it.
Two scopes (`shell/session-capabilities.ts`): the **session capabilities** are the OR of the models
of the devices listed in `session:state.devices` (a removed device is not listed); the
**selected-model capabilities** are those of the model of the controlled monitor (the one the panel
"Monitor" and the monitor chip of the header show). With no listed device, before `session:state` is
known, and for an unknown or missing model, the capabilities are the union of all monitor models
(NT-01, MP-11), so nothing disappears while the panel loads or before a monitor joins.

- **Run screen.** "After the next shock" (SO-08) is not rendered in "Advanced" of the rhythm column
  when the session cannot `shock` (NT-02) and the row "Pacing" (PS-01) not when it cannot `pacing`
  (NT-03); "Myocardial ischemia" stays (MX-32). The header's pacing chip shows only while something
  paces.
- **Dock.** CPR (MX-80) and the analysis tile (MX-81) stay for every model: they are team actions,
  not functions of the monitor (NT-09).
- **Desk and panel "Monitor".** The pads card of the desk (MX-66) is not rendered when the session
  has neither `shock` nor `pacing` (pads are a patient attachment, so a joined MonitorL15 keeps the
  card, NT-04); the therapy cable control of the pads dialog is not rendered when the controlled
  model has no `therapyCable` (NT-05). A model without batteries has no battery select and no
  battery text; the power card of the panel "Monitor" keeps the mains switch and the mains line the
  device reports (NT-06). The profile card of the panel "Monitor" leaves out the chip "Energy" when
  the session cannot `shock` and "Metronome" when it has no `metronome`; the other chips keep their
  order, and the reader of MonitorB8 gives a value only for "Start" (NT-07).
- **Setup.** The setup has no model cards (MP-09). The line under the shared profile choice of
  "Advanced" uses `profileHelpPatientMonitor` while every monitor of the session has no therapy
  (NT-08, SX-43); the model cards of the add-monitor dialog have a kind line
  (`modelKindPatientMonitor`).
- **Scenario list.** A scenario whose `deviceActions` no connected monitor can send leaves its
  category for the locked group at the end of the list (SX-64). The check uses the connected
  monitors of `session:state.devices` (MP-05, NT-13: with none connected nothing is locked, with a
  MonitorB8 and a MonitorL15 connected nothing is locked); once a scenario is chosen, a model that
  cannot run it cannot join (MP-06, MP-08). A server refusal `unsupportedMonitor` shows
  `refusal.unsupportedMonitor` (NT-13).
- **Baselines.** `no-therapy-patient` (compact and large) and `no-therapy-picker` (the list with the
  locked group) in `e2e/visual/monitor-without-therapy.spec.ts`.

### Baselines and layout guards (MX-100..MX-107)

**The pictured run.** The baselines of the run screen show one prepared state in the light theme and
in Czech (`e2e/support/run-screen-board.ts`): `als-adult` at phase 6 (sinus rhythm) or phase 1 (with
CPR running), a MonitorL15 joined, switched on and fully attached except the temperature probe, the
run at 1:30. Every baseline below shows that state at the size it was designed for.

`e2e/visual/run-screen.spec.ts` holds the tablet landscape at 1180 x 820 (MX-101): `run-board-main`
(the whole screen), `run-board-now` (CPR running), `run-board-entry` (the exact entry),
`run-board-end-scenario`, `run-board-fail-now`, `run-board-event-time`, `run-board-custom-drug` and
`run-board-more-procedures` (the dialogs of the same names).

`e2e/visual/run-screen-sizes.spec.ts` holds the other sizes and looks (MX-102, MX-103):

- portrait 820 x 1180: the whole screen, the bar of a pending transition, the opened rhythm column,
  the panel "Tasks" and the event dialog;
- wide 1920 x 1080: the whole screen and the dialog of all rhythms;
- phone 390 x 844: the whole screen, the pending transition, the quick rhythms, "Advanced", a free
  run, and the dialogs of all rhythms, the jump, the tasks, the ECG leads and the pacing;
- the dark theme: the whole screen at 1180 x 820 and 390 x 844, and CPR running at 1180 x 820;
- Ukrainian: the whole screen at 1180 x 820 and 390 x 844.

The other states of the run screen have their baseline in the spec of their part:

| State                                           | Baseline                                                                                                                                  |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| before the run, paused                          | `run-dock-preparation`, `run-dock-paused`                                                                                                 |
| ended run                                       | `run-ended-bar`, `run-ended-bar-phone`                                                                                                    |
| pending and proposed transition                 | `control-scenario-pending-light`, `control-scenario-proposal-light`                                                                       |
| trend, forced value                             | `desk-trend`, `desk-force`                                                                                                                |
| "Advanced" of the desk and of the rhythm column | `desk-advanced-open`, `rhythm-column-advanced-open`                                                                                       |
| quick rhythms, all rhythms                      | `rhythm-column-rhythms-open`, `all-rhythms-dialog`                                                                                        |
| pacing                                          | `pacing-captured`, `pacing-dialog`                                                                                                        |
| free run with the sensor cards                  | `desk-sensors`                                                                                                                            |
| no monitor that can shock or pace               | `no-therapy-patient`                                                                                                                      |
| lost connection, lost monitor                   | `run-offline`, `run-offline-phone`, `run-header-lost`                                                                                     |
| refusal toast                                   | `run-toast`                                                                                                                               |
| exact entry: error, phone                       | `desk-entry-error`, `desk-entry-phone`                                                                                                    |
| custom change time, switching the mode          | `change-time-custom`, `desk-prepare-switch`                                                                                               |
| jump to a phase, panel "Tasks"                  | `control-scenario-jump-light`, `control-scenario-tasks-light`, `control-scenario-tasks-dark`                                              |
| dialogs of the ECG leads, the pads, the NIBP    | `desk-ecg-dialog`, `desk-pads-dialog`, `desk-nibp-dialog`                                                                                 |
| event dialog, more drugs                        | `event-sheet`, `event-dialog-portrait`, `event-dialog-phone`, `more-drugs`                                                                |
| panel "Monitor", adding a monitor               | `monitor-panel`, `monitor-panel-phone`, `monitor-add-dialog`, `monitor-add-dialog-phone`                                                  |
| settings editor, debriefing                     | `settings`, `debriefing`                                                                                                                  |
| menu "More" and its dialogs                     | `more-menu`, `run-menu-phone`, `run-units-dialog`, `run-qr-dialog`, `run-language-dialog`, `run-end-run-dialog`, `run-end-session-dialog` |

**Layout guard (MX-104).** `e2e/journeys/run-screen-layout.spec.ts` guards the sizes at 390 x 844,
820 x 1180, 1180 x 820, 1440 x 900, 1920 x 1080 and 1180 x 640 in English, Czech and Ukrainian:

- no document scroll, header 60 px, dock 108 px, a fader track of 80 px or more;
- every control at least 44 px, with the sliders icon measured with its extended row;
- no two texts overlapping, no chip, phase card or sensor label wrapped, every text cut with an
  ellipsis named in full, the run time of an hour or more whole in the dock;
- the same in the dark theme in Czech;
- the vitals section does not scroll from 1100 x 820 up (Ukrainian from 1360 px, where its header
  has one row), nor with the bar of a pending transition or without a bar at 1180 x 820;
- the rhythm column of 300 / 360 px and the missing third column stay with MX-92.

**Accessibility (MX-105).** The same journey runs axe on the screen, on the screen with the bar of
drafts and on every dialog, panel and menu of MX-101 in both themes (a surface that opens over
another is found by its own name), and the cut-off check of `ukrainian.page.ts` at 360 and 1180 px
in English and Ukrainian.

**What the guards protect.**

- The rows above the channels of the desk are `max-content` (a wrapped header lay over the bar in
  Ukrainian) and the channel area has no fixed floor of 25.5 rem but the content of a channel (see
  "Height" in [Layout](#layout-mx-90mx-93)), so the desk fits 1180 x 820.
- The state control of the rhythm card is 44 px.
- "Discard changes" has a contrast of 4.5 on the dark tint.
- The run time of one hour or more has its own row in the time card of a phone (`run-board-hours`,
  `data-hours` of `dock/RunSide.tsx`).

**Order independence (MX-106).** `pnpm e2e:visual:stability` runs the captures in different orders;
a baseline must not depend on the test before it.

## Optional analytics in the app (AN-01..AN-12, AE-01..AE-06, AR-01..AR-05)

Only an installation whose server has the analytics variables shows any of this
([ADR 0034](../adr/0034-optional-third-party-analytics.md), `docs/deployment.md`, "Optional
analytics"); with analytics off no page changes, and no baseline covers it. No page has a consent
bar (AR-01): the landing page, the setup and the run screen lay out exactly as without analytics.

- **When it is there.** The server answers `GET /api/client-config` (`{ "analytics": null }` when
  off). The app asks once, after the first render, and only an answer that switches analytics on
  makes it load the analytics chunk (`services/analytics/analytics-chunk.ts`); the landing entry
  holds only the context, the question to the server and the empty place of the About switch
  (`analytics-slots.tsx`). The switch exists only with a recorder address.
- **Recording by default (AR-02).** With a recorder address and no stored refusal every page
  (landing, picker, device pages, setup, control panel) inserts the recorder after the tracker, both
  only after the `#t=` fragment is gone (AN-05, AN-07). Nothing is written to the storage.
- **The refusal (AR-03).** `localStorage` key `openresus.analytics.replayConsent.v1`,
  `{ choice: "granted" | "denied", atMs }`, read with a Zod schema, valid for 365 days of the wall
  clock. Only `denied` counts: a stored `granted` behaves like no choice. The About switch "Screen
  recording" (`landing.about.replay.label`) is on by default; switching it off stores `denied` and
  shows "Takes effect after the page reloads." because a running recorder cannot be unloaded;
  switching it on removes the key (a store without `removeItem` gets a `granted`) and inserts the
  recorder at once.
- **About (AR-04, AN-10).** With analytics on, the dialog shows a notice below the version line:
  `landing.about.analytics` without a recorder, `landing.about.analyticsReplay` with one, followed
  by the switch. The texts say only what always holds: the visits and the use of the app are
  measured without cookies, the recorder also records the screen with the content of the fields one
  types in hidden, and the switch stops the recording only; the measurement goes on. They do not
  call the measurement anonymous: what the app shows on the screen (saved names, codes, QR codes)
  is left out of a recording only through the masks below, which the operator sets in the analytics
  instance and the app cannot check.
- **Masks (AN-09, AR-05).** `data-analytics-block` (the instructor link row, the QR codes, the PIN
  field of the device settings) and `data-analytics-mask` (session codes, typed text, and the
  free-text fields of the device settings forms: `TextField`, the entries and the add field of
  `SiteListField`, the session code field of the landing page, the scenario search and the settings
  search) carry no style and are present with analytics on or off; the recorder reads them through
  the selector the operator sets on the server. Because nobody is asked, the deployment guide
  recommends the replay mask level `strict`.

**What is measured.** Page views and the named events of AE-02 and AE-04. With every page view the
tracker also sends the screen size, the language of the browser, the page title and the referrer, and
the analytics instance derives the browser, the operating system, the kind of device and the
approximate location (country, region, city) from the request. The tracker collects errors and web
vitals only when its script tag asks for them, and `tracker-loader.ts` does not, so neither is
measured. The measurement starts with the page wherever the operator switched analytics on. No switch
of the app stops it; the switch of AR-03 stops the recording only.

| ID    | Requirement                                                                                                                                                                                                                                                                |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AN-01 | Analytics is on only when the server has `ANALYTICS_SCRIPT_URL` and `ANALYTICS_WEBSITE_ID`; `ANALYTICS_RECORDER_URL` adds the recorder and must be on the same origin as the script. An incomplete or invalid set stops the server with a message that names the variable. |
| AN-02 | `GET /api/client-config` tells the app what is on, needs no authentication and is never cached.                                                                                                                                                                            |
| AN-03 | The content security policy allows the analytics origin in `script-src` and `connect-src`, only while analytics is on, and nothing else.                                                                                                                                   |
| AN-04 | With analytics off the app downloads no analytics chunk, makes no request to another origin, writes nothing to the storage and shows no About line and no switch. The only request is the client config of its own server; a failed or invalid answer counts as off.       |
| AN-05 | With analytics on the chunk inserts one deferred tracker script with the website id, once per page load and only when the address holds no `#t=` fragment.                                                                                                                 |
| AN-06 | Every payload of the tracker is masked before it leaves (`beforeSend`): no query and no fragment, and a path with a session code or a session id becomes its pattern. A payload that still holds a token, a `#t=` fragment or a session code is dropped.                   |
| AN-07 | No request to the analytics origin holds the instructor token, and no measurement holds a session code. Only a recording carries the address of its page: the session id of the control panel, which gives no access, and the session code of a device page.               |
| AN-09 | The attributes `data-analytics-block` and `data-analytics-mask` mark what a recorder must leave out (see "Masks").                                                                                                                                                         |
| AN-12 | The container image and the Raspberry Pi image set no `ANALYTICS_` variable, so analytics is off until an operator switches it on.                                                                                                                                         |
| AE-01 | The sink of the events (`services/analytics/`) does nothing while analytics is off. With it on, it holds the events until the tracker script has run, keeps their order, drops the oldest above 100, and never fails the app.                                              |
| AE-02 | An instructor command is reported as `instructor:<type>`, a device action as `device:<type>`, an entry of the event log as `device-event:<type>` and a language choice as `instructor:locale`, each once and only after it passed its protocol schema.                     |
| AE-03 | An event carries only properties of an allowlist that decides every field of the protocol. Free text, codes, tokens, notes and the ids of sessions and device instances are never sent; the id of a custom setup profile is sent as `custom`.                              |
| AE-04 | The lifecycle events are `training-created`, `instructor-joined`, `device-joined` and `device-left`; a reconnect reports nothing.                                                                                                                                          |
| AE-05 | Every event carries the role of its page (`instructor` or `participant`) and, when the browser can compute it, `trainingRef`: a short digest of the session id that is the same for one training and different for another.                                                |
| AE-06 | Events of one name within 1000 ms are sent as one event with the last properties and their `count`; events of different names keep their order.                                                                                                                            |
