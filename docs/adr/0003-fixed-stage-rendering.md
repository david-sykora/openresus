# 0003 Fixed stage with uniform scaling for devices

Status: accepted, partly superseded by 0026 (the scene size: the stage of a device is the
rectangle of its art, not 1920 x 1080; everything else stands)

## Context

The old device UI used relative units and window-dependent calculations, so
the screen, hotspots and sweep speed differed between monitors and broke on
resize.

## Decision

- Device scenes are designed at 1920x1080 px and scaled uniformly with one
  `transform: scale` (`FixedStage`), letterboxed.
- The device display is a sub-stage at the device's native resolution
  (MonitorL15: 640x480).
- Hotspot positions are generated from named SVG elements.
- Device CSS uses `px` only and no media queries (stylelint).
- Physical speeds (mm/s) are converted with the real display's px/mm.

## Consequences

- Pixel-identical rendering on every screen; reliable screenshot tests.
- The control panel is a separate, responsive UI with its own rules.
