import { sweepSpeedPxPerMs } from "@openresus/device-sdk/sweep";
import type {
  DashedLineCommand,
  PolylineCommand,
  SweepCommand,
  SweepConfig,
  SweepPoint,
} from "@openresus/device-sdk/sweep";

import { invalidSpansIn } from "../monitoring/ecg-trace.js";

import type { Trace } from "../monitoring/ecg-trace.js";

/**
 * The dashed line of an ECG row without a valid signal, written by the sweep from the write position
 * on (D3-ECG-027, D3-SCR-036, OQ-2414): the sweep draws the trace of every time and this module
 * takes the trace out of the times at which the row had no valid signal and writes the dashes
 * there instead. The dashes sit on a fixed grid of the trace band (13 px dash, 13 px gap from its
 * left edge, as the SDK's dashed baseline starts), so a dash does not move from one sweep to the next.
 */

/** A range of columns of the trace band, in px from its left edge: `from <= x < to`. */
export interface ColumnRange {
  readonly from: number;
  readonly to: number;
}

/** What the planner needs to know about the frame. */
export interface DashFrame {
  /** The sweep of the row. */
  readonly config: SweepConfig;
  /** The history of the row. */
  readonly trace: Trace;
  /** The time of the previous frame, or `undefined` when the frame redraws the whole sweep. */
  readonly previousMs: number | undefined;
  /** The time of this frame. */
  readonly nowMs: number;
  /** The size of one device pixel of the canvas in logical px (1 over the backing scale); when it is not given, the columns are not rounded. */
  readonly pixelPx?: number;
}

/**
 * The columns the times `fromMs` to `toMs` cover (the write point at a time is
 * `((t - origin) * speed) mod width`): one range, two when the span crosses the right edge, the
 * whole band for a span of a sweep or more.
 *
 * @param config - The sweep of the row.
 * @param fromMs - The start of the span.
 * @param toMs - The end of the span.
 * @returns The ranges, in px from the left edge of the band.
 */
export function columnsOfSpan(
  config: SweepConfig,
  fromMs: number,
  toMs: number,
): readonly ColumnRange[] {
  const { width } = config.rect;
  const speed = sweepSpeedPxPerMs(config);
  const start = (fromMs - config.originMs) * speed;
  const end = (toMs - config.originMs) * speed;
  if (end - start >= width) {
    return [{ from: 0, to: width }];
  }
  const lap = Math.floor(start / width);
  const from = start - lap * width;
  const to = end - lap * width;
  return to <= width
    ? [{ from, to }]
    : [
        { from, to: width },
        { from: 0, to: to - width },
      ];
}

/**
 * The window of times a frame draws: from the previous frame, or the visible sweep for a full
 * redraw; nothing is written before the origin of the row, as the SDK counts a time before it as the origin.
 */
function windowOf(frame: DashFrame): readonly [number, number] {
  const { config, nowMs, previousMs } = frame;
  const visibleMs = (config.rect.width - config.eraseGapPx) / sweepSpeedPxPerMs(config);
  return [Math.max(config.originMs, previousMs ?? nowMs - visibleMs), nowMs];
}

/**
 * The columns of the frame's window in which the row has no valid signal.
 *
 * @param frame - The frame.
 * @returns The ranges in px from the left edge of the band.
 */
export function invalidColumnsOf(frame: DashFrame): readonly ColumnRange[] {
  const [from, to] = windowOf(frame);
  return invalidSpansIn(frame.trace, from, to).flatMap(([spanFrom, spanTo]) =>
    columnsOfSpan(frame.config, spanFrom, spanTo),
  );
}

/** Whether a point lies in one of the ranges (`x` in px from the left edge of the band). */
function isInside(x: number, ranges: readonly ColumnRange[]): boolean {
  return ranges.some((range) => x >= range.from && x < range.to);
}

/** Cuts the points inside the ranges out of a polyline; the runs that stay are polylines of their own. */
function cutPolyline(
  command: PolylineCommand,
  left: number,
  ranges: readonly ColumnRange[],
): readonly PolylineCommand[] {
  const runs: PolylineCommand[] = [];
  let run: SweepPoint[] = [];
  const flush = (): void => {
    if (run.length > 1) {
      runs.push({ ...command, points: run });
    }
    run = [];
  };
  for (const point of command.points) {
    if (isInside(point.x - left, ranges)) {
      flush();
    } else {
      run.push(point);
    }
  }
  flush();
  return runs;
}

/**
 * The column rounded down to a whole device pixel. The pieces of two frames meet at the write
 * position; at a fractional device pixel each would cover part of the column and the antialiased
 * edges would leave a dimmer seam, so both end on the same device pixel edge.
 */
function onDevicePixel(column: number, pixelPx: number | undefined): number {
  if (pixelPx === undefined) {
    return column;
  }
  return Math.floor(column / pixelPx + 1e-6) * pixelPx;
}

/** The dashes of a range: the cells `[26 k, 26 k + 13)` of the band cut to the range, each as a dashed line of one dash. */
function dashesOf(
  config: SweepConfig,
  range: ColumnRange,
  pixelPx: number | undefined,
): readonly DashedLineCommand[] {
  const { dashPx, gapPx } = config.baseline.dash;
  const pitch = dashPx + gapPx;
  const { x: left } = config.rect;
  const y = config.rect.y + config.mapping.baselineY;
  const cells = Array.from(
    { length: Math.floor((range.to - 1e-9) / pitch) - Math.floor(range.from / pitch) + 1 },
    (_unused, index) => Math.floor(range.from / pitch) + index,
  );
  return cells.flatMap((cell) => {
    const from = Math.max(onDevicePixel(range.from, pixelPx), cell * pitch);
    const to = Math.min(onDevicePixel(range.to, pixelPx), cell * pitch + dashPx);
    return to > from
      ? [
          {
            kind: "dashedLine" as const,
            x1: left + from,
            x2: left + to,
            y,
            dash: config.baseline.dash,
            lineWidth: config.baseline.lineWidth,
            colour: config.baseline.colour,
          },
        ]
      : [];
  });
}

/**
 * The commands of a frame with the dashed line (D3-ECG-027): the polylines of the trace lose what
 * lies in the columns of the times without a valid signal, and the dashes of those columns follow
 * the other commands. A frame without such a time returns its commands unchanged.
 *
 * @param commands - The commands the SDK planned for the frame (the trace and the erase bar).
 * @param frame - The sweep, the history of the row and the times of the frame.
 * @returns The commands to draw.
 */
export function withDashes(
  commands: readonly SweepCommand[],
  frame: DashFrame,
): readonly SweepCommand[] {
  const ranges = invalidColumnsOf(frame);
  if (ranges.length === 0) {
    return commands;
  }
  const { x: left } = frame.config.rect;
  return [
    ...commands.flatMap((command): readonly SweepCommand[] =>
      command.kind === "polyline" ? cutPolyline(command, left, ranges) : [command],
    ),
    ...ranges.flatMap((range) => dashesOf(frame.config, range, frame.pixelPx)),
  ];
}
