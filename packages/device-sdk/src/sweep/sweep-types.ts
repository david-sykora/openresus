import type { LayoutRect } from "../layout.js";

/**
 * Returns `count` consecutive samples of a waveform. Sample `j` of the result
 * belongs to the time `t0Ms + j * 1000 / sampleRateHz`; `t0Ms` is on the same
 * time line as the `nowMs` given to `planSweep` (the injected clock). The
 * sweep only ever asks for times on the sample grid (`k * 1000 / sampleRateHz`
 * for a whole number `k`), so the function can be a pure lookup. The result
 * has exactly `count` finite numbers (waveform units, for example mV).
 */
export type SweepSampler = (t0Ms: number, count: number) => readonly number[];

/**
 * How a waveform value becomes a vertical position. The position is
 * `baselineY - value * gainPxPerUnit`, limited to `minY..maxY`; all three are
 * measured in px from the top edge of the sweep rectangle.
 */
export interface SweepValueMapping {
  /** Pixels per waveform unit; positive values move the trace up. */
  readonly gainPxPerUnit: number;
  /** Rest line of the channel, px from the top of the rectangle. */
  readonly baselineY: number;
  /** Highest position the trace may reach (smallest y), px from the top of the rectangle. */
  readonly minY: number;
  /** Lowest position the trace may reach (largest y), px from the top of the rectangle. */
  readonly maxY: number;
}

/** A dash pattern in logical px. */
export interface DashPattern {
  /** Length of one dash. */
  readonly dashPx: number;
  /** Length of the gap after a dash. */
  readonly gapPx: number;
}

/** Look of the dashed baseline drawn for a disconnected source. */
export interface SweepBaselineStyle {
  /** Dash pattern; see `disconnectedDash` and `zeroLineDash`. */
  readonly dash: DashPattern;
  /** Line width in logical px. */
  readonly lineWidth: number;
  /** CSS colour of the line. */
  readonly colour: string;
}

/** A small filled triangle pointing down, for example a sense marker above an R wave. */
export interface TriangleDownGlyph {
  readonly kind: "triangleDown";
  /** Width of the base in whole logical px. */
  readonly widthPx: number;
  /** Height from the base to the tip in whole logical px. */
  readonly heightPx: number;
  /** Gap between the tip and the highest point of the trace within 40 ms of the marker, in whole logical px (0 or more). */
  readonly offsetAboveTracePx: number;
}

/** A line one px wide, for example a pace marker. */
export interface VerticalLineGlyph {
  readonly kind: "verticalLine";
  /** Height in whole logical px. */
  readonly heightPx: number;
  /**
   * `true` centres the line on the trace at the time of the marker; `false`
   * runs it from `mapping.baselineY` upward by `heightPx`.
   */
  readonly centredOnTrace: boolean;
}

/** A filled bar centred on the trace at the time of the marker. */
export interface BarGlyph {
  readonly kind: "bar";
  /** Width in whole logical px. */
  readonly widthPx: number;
  /** Height in whole logical px. */
  readonly heightPx: number;
}

/** The shape of a sweep marker. The size of every glyph is part of it; the SDK has no defaults. */
export type SweepGlyph = TriangleDownGlyph | VerticalLineGlyph | BarGlyph;

/**
 * A mark that belongs to a moment in time. The sweep draws it once, where the
 * trace is at `atMs`, when the write point passes that time; the erase bar
 * removes it with the trace.
 */
export interface SweepMarker {
  /** Time (clock ms, the line of `originMs`) the marker belongs to. */
  readonly atMs: number;
  /** Shape and size. */
  readonly glyph: SweepGlyph;
  /** CSS colour of the filled glyph. */
  readonly colour: string;
}

/**
 * Returns the markers with `fromMs <= atMs < toMs` (like `beatsBetween`),
 * built from recorded event times and never from the current state, so the
 * same range always gives the same markers and a full redraw reproduces them.
 * A marker outside the range, or a glyph whose half-width is not smaller than
 * `eraseGapPx`, is an error (`INVALID_MARKER`).
 */
export type SweepMarkerSource = (fromMs: number, toMs: number) => readonly SweepMarker[];

/** Everything `planSweep` needs to know about one sweep channel. */
export interface SweepConfig {
  /** The channel rectangle in the coordinates commands are drawn in (logical px). */
  readonly rect: LayoutRect;
  /** Logical px per millimetre of the screen (for example `640 / 171`). */
  readonly pxPerMm: number;
  /** Sweep speed in millimetres per second (for example 25 or 12.5). */
  readonly speedMmPerS: number;
  /** Sample rate of the waveform in Hz. */
  readonly sampleRateHz: number;
  /** Source of the waveform samples. */
  readonly sample: SweepSampler;
  /** Mapping from waveform value to vertical position. */
  readonly mapping: SweepValueMapping;
  /** Width of the erase gap ahead of the write point, logical px. Must exceed twice the line width. */
  readonly eraseGapPx: number;
  /** Trace line width in logical px. */
  readonly lineWidth: number;
  /** CSS colour of the trace. */
  readonly colour: string;
  /** Time (clock ms) at which the write point is at the left edge of the rectangle. */
  readonly originMs: number;
  /** When true the channel shows the dashed baseline instead of the trace. */
  readonly disconnected: boolean;
  /** Look of the dashed baseline. */
  readonly baseline: SweepBaselineStyle;
  /**
   * Source of the markers (sense and pace marks). A channel without one
   * draws the trace alone. A marker is drawn
   * `markerDelayMs` after its time, on top of the trace; the sample function is
   * asked up to 40 ms after a marker, never past the time of the frame.
   */
  readonly markers?: SweepMarkerSource;
}

/** A point in logical px. */
export interface SweepPoint {
  readonly x: number;
  readonly y: number;
}

/** Clears a rectangle (device pixel exact, see `drawSweepCommands`). */
export interface EraseCommand {
  readonly kind: "erase";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * A run of consecutive trace points. Every segment between two neighbouring
 * points is stroked on its own, so a segment looks the same however the run
 * is split between frames.
 */
export interface PolylineCommand {
  readonly kind: "polyline";
  readonly points: readonly SweepPoint[];
  readonly lineWidth: number;
  readonly colour: string;
}

/** A horizontal dashed line, starting with a dash at `x1`. */
export interface DashedLineCommand {
  readonly kind: "dashedLine";
  readonly x1: number;
  readonly x2: number;
  readonly y: number;
  readonly dash: DashPattern;
  readonly lineWidth: number;
  readonly colour: string;
}

/**
 * A filled polygon (a marker glyph), points in the coordinates of the
 * rectangle; the canvas edges clip it. `fromX` cuts it as the erase bar would
 * have: nothing left of it is painted (rounded to a whole backing px, like an erase).
 */
export interface FillCommand {
  readonly kind: "fill";
  readonly points: readonly SweepPoint[];
  readonly colour: string;
  readonly fromX?: number;
}

/** One drawing operation produced by `planSweep`. */
export type SweepCommand = EraseCommand | PolylineCommand | DashedLineCommand | FillCommand;

/**
 * What the planner remembers between frames: the time of the last frame and
 * the last sample it accounted for. Samples are never kept.
 */
export interface SweepState {
  /** Time of the frame this state belongs to, clock ms (not before `originMs`). */
  readonly nowMs: number;
  /** Index `k` of the last sample on the grid that is drawn (sample time `k * 1000 / sampleRateHz`). */
  readonly lastIndex: number;
  /** Whether that frame drew the dashed baseline. */
  readonly disconnected: boolean;
}

/** The result of one `planSweep` call. */
export interface SweepPlan {
  /** Operations to run on the surface, in order. */
  readonly commands: readonly SweepCommand[];
  /** Pass this as `previous` to the next `planSweep` call. */
  readonly state: SweepState;
}
