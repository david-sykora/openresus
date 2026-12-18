# 0026 The device stage is the rectangle of the device art

Status: accepted (2026-11-30), partly superseded by 0029 (the stage of a device
without front art: a screen stage in landscape and portrait; everything else stands)

Supersedes: 0003 in part (the fixed 1920 x 1080 scene size)

## Context

ADR 0003 fixed every device scene at 1920 x 1080 px, scaled uniformly by `FixedStage` and
letterboxed. The devices drawn since then are not 16:9: their art is mapped onto a rectangle of
full height, centred in the 1920 x 1080 box (MonitorL15 1744.17, MonitorC3 1521.35, MonitorB8
1153.85, MonitorD3 1301.20 stage px wide). The empty bars left and right of the art belong to the
stage, so `FixedStage` fits the whole 16:9 box and not the device: on every display narrower than
16:9 the device is smaller than it could be.

Share of the display height that MonitorD3 uses, measured:

| Display         | 1920 x 1080 stage | Stage of the art's own size |
| --------------- | ----------------- | --------------------------- |
| 16:10           | 90 %              | 100 %                       |
| 3:2             | 84 %              | 100 %                       |
| 4:3             | 75 %              | 100 %                       |
| portrait tablet | 42 %              | 62 %                        |

On 16:9 and wider displays nothing changes, because the height limits the scale either way.

Only two things in the code depend on the 1920 width: the 12-lead sheet of the shared view (1820 x
924 stage px, centred in the device stage, with the Records button in the bar beside the art) and
the tests and journeys that pin the centring. The SDK, the codegen, the pointer mapping, the
canvases, the protocol and the server do not.

## Decision

- The stage of a device is the bounding rectangle of its art: the layout view box mapped onto
  `{ x: 0, y: 0, width }` by `layout.config.json`, with the height following from the view box
  (1080 for every device drawn so far). `manifest.stage` is derived from the generated
  `deviceLayout.stage` and never typed by hand.
- `FixedStage`, the uniform scale `min(vw / stage.width, vh / stage.height)`, the centring with
  letterbox bars, the sub-stage of the screen, the generated hotspots, `px`-only device CSS and the
  physical speeds stay as ADR 0003 states them. 1920 x 1080 remains the default stage size of the
  SDK (`fixedStageSize`), of the device template and of the 12-lead overlay.
- The shared 12-lead view leaves the device stage. The sheet is drawn in its own overlay
  `FixedStage` of 1920 x 1080 over the device stage (transparent, so it scales with the viewport
  independently of the device). The scrim covers the whole device page. The Records button and its
  list sit in the bottom-right corner of the page in CSS px, outside every stage. On a 1920 x 1080
  viewport this is pixel-identical to the previous layout.
- Device specifications state the stage of their device (the view box, the mapped rectangle, the
  screen position in that stage) and refer to this ADR.

## Consequences

- A device is as large as the display allows on any aspect ratio. The look at 16:9 does not
  change, and the visual baselines (full-page captures at a 1920 x 1080 viewport) stay
  byte-identical.
- The 12-lead sheet keeps its 7 px per mm and the same size on every model, and no longer depends
  on the device stage; on a narrow display it is scaled to the page while the device fills the
  height.
- The centring numbers of the specifications (stage origin, screen x) change; the screen scales do
  not.
- The journey that proves the stage scaling asserts the formula with the art width, and gains a
  case for a 4:3 display.
- Rejected alternatives:
  - keeping the sheet in the device stage and shrinking it to fit (a different sheet size per
    model, every 12-lead baseline changes);
  - one overlay stage for sheet, scrim and button (the scrim would not cover the device on narrow
    displays and the button would lie on the art);
  - rotating the stage on portrait phones (a small gain for a rotated control panel);
  - a screen-only view mode (useful for projection, a separate decision).
