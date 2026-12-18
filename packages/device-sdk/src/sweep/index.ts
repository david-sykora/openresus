/**
 * The erase-bar sweep waveform renderer: the pure planner `planSweep`, the
 * canvas component `SweepCanvas` and their helpers. This is a subpath entry
 * (`@openresus/device-sdk/sweep`) because it contains a Solid component; the
 * package root stays free of JSX so tools can import its types.
 *
 * @packageDocumentation
 */
export { SweepCanvas } from "./SweepCanvas.js";
export type { SweepCanvasProps } from "./SweepCanvas.js";
export { computeBackingSize } from "./backing-size.js";
export type { BackingFactors, BackingSize } from "./backing-size.js";
export { disconnectedDash, zeroLineDash } from "./baseline-dash.js";
export { drawSweepCommands } from "./draw-commands.js";
export type { SweepContext, SweepView } from "./draw-commands.js";
export { createBrowserFrameScheduler } from "./frame-scheduler.js";
export type { FrameScheduler } from "./frame-scheduler.js";
export { planSweep } from "./plan-sweep.js";
export { SweepError } from "./sweep-error.js";
export type { SweepErrorCode } from "./sweep-error.js";
export { markerDelayMs } from "./sweep-markers.js";
export { createSweepPainter } from "./sweep-painter.js";
export type { SweepPaintInputs, SweepPainter } from "./sweep-painter.js";
export { sweepPeriodMs, sweepSpeedPxPerMs, writePositionPx } from "./sweep-math.js";
export type {
  BarGlyph,
  DashPattern,
  DashedLineCommand,
  EraseCommand,
  FillCommand,
  PolylineCommand,
  SweepBaselineStyle,
  SweepCommand,
  SweepConfig,
  SweepGlyph,
  SweepMarker,
  SweepMarkerSource,
  SweepPlan,
  SweepPoint,
  SweepSampler,
  SweepState,
  SweepValueMapping,
  TriangleDownGlyph,
  VerticalLineGlyph,
} from "./sweep-types.js";
