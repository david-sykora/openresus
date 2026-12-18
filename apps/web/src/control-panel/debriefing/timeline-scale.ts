import type { TimelineModel } from "./timeline-model.js";

/** Width of the lane labels, in drawing units (one unit is one CSS pixel). */
export const LABEL_WIDTH = 72;
/** Room to the right of the axis. */
export const RIGHT_MARGIN = 20;
/** Approximate width of a character of a name. */
export const CHAR_WIDTH = 6.5;
/** The least drawing units for one minute of the axis; a longer run scrolls sideways. */
const MIN_UNITS_PER_MINUTE = 56;
/** The least width of the drawing, a little less than the card of a phone. */
export const MIN_WIDTH = 300;
/** The distance from a drug dot to the start of its label. */
const LABEL_GAP = 9;

/** The drawing: units for every minute, labels at the left, lanes under each other. */
export interface Scale {
  /** Minutes the axis is long, at least 2. */
  readonly minutes: number;
  /** The minutes that have a tick: the whole minutes of the run. */
  readonly ticks: number;
  readonly width: number;
  readonly x: (ms: number) => number;
}

/**
 * The scale of the drawing for the width the card has. The drawing fills `availablePx` (one drawing
 * unit is one pixel, so the type keeps its size), is at least {@link MIN_WIDTH} wide, and grows when
 * the run is long or the label of a late drug would go beyond the edge.
 *
 * @param model - The lanes.
 * @param availablePx - The width of the card's content; {@link MIN_WIDTH} while it is not measured.
 */
export function scaleOf(model: TimelineModel, availablePx: number): Scale {
  const minutes = Math.max(2, Math.ceil(model.lengthMs / 60_000));
  const unitsPerMinute = Math.max(
    MIN_UNITS_PER_MINUTE,
    (Math.max(availablePx, MIN_WIDTH) - LABEL_WIDTH - RIGHT_MARGIN) / minutes,
  );
  const x = (ms: number): number => LABEL_WIDTH + (ms / 60_000) * unitsPerMinute;
  const labelEnds = model.drugs.map(
    (mark) => x(mark.atMs) + LABEL_GAP + mark.name.length * CHAR_WIDTH + 4,
  );
  const width = Math.max(LABEL_WIDTH + minutes * unitsPerMinute + RIGHT_MARGIN, ...labelEnds);
  return { minutes, ticks: Math.floor(model.lengthMs / 60_000), width, x };
}
