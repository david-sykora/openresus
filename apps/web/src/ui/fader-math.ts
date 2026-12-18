/**
 * How long the fill and the handle of a fader take to move from one snapshot value to the next (MX-118):
 * the interval between two snapshots of the patient, 250 ms. The style sheet of the fader names the
 * same time as `--fader-glide`; a test keeps the two equal.
 */
export const FADER_GLIDE_MS = 250;

/** Which way a {@link Fader} runs: the value grows upwards or to the right (MX-01). */
export type FaderOrientation = "vertical" | "horizontal";

/** The range and the grid of a fader. */
export interface FaderScale {
  /** The lowest value. */
  readonly min: number;
  /** The highest value. */
  readonly max: number;
  /** The distance between two values on the grid that starts at `min`. Zero or less: no grid. */
  readonly step: number;
  /** Decimal places of a value; a snapped value is rounded to them. */
  readonly decimals: number;
}

/** The box of a track on the screen, in CSS pixels (a `DOMRect` has this shape). */
export interface TrackRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** A point of the pointer, in CSS pixels of the viewport. */
export interface TrackPoint {
  readonly x: number;
  readonly y: number;
}

/** Keeps `value` between `min` and `max`. A broken range (`max` below `min`) gives `min`. */
export function clampToScale(scale: FaderScale, value: number): number {
  if (scale.max <= scale.min) {
    return scale.min;
  }
  return Math.min(scale.max, Math.max(scale.min, value));
}

/** Rounds to the decimal places of the scale; keeps the sums of a step such as 0.1 clean. */
function roundToDecimals(scale: FaderScale, value: number): number {
  return Number(value.toFixed(Math.max(0, scale.decimals)));
}

/**
 * Puts a value on the grid of the scale: clamped, rounded to the nearest step from `min`, rounded to
 * the decimal places and clamped again (the last step may not reach `max`).
 */
export function snapToScale(scale: FaderScale, value: number): number {
  const clamped = clampToScale(scale, value);
  if (!(scale.step > 0)) {
    return clampToScale(scale, roundToDecimals(scale, clamped));
  }
  const steps = Math.round((clamped - scale.min) / scale.step);
  return clampToScale(scale, roundToDecimals(scale, scale.min + steps * scale.step));
}

/** Where a value stands in the range, from 0 (`min`) to 1 (`max`); a broken range gives 0. */
export function fractionOfValue(scale: FaderScale, value: number): number {
  if (scale.max <= scale.min) {
    return 0;
  }
  return (clampToScale(scale, value) - scale.min) / (scale.max - scale.min);
}

/**
 * Where a point stands on the track, from 0 (the min end: the bottom, or the left) to 1 (the max
 * end), clamped. A track without a size gives 0.
 */
export function fractionAtPoint(
  orientation: FaderOrientation,
  rect: TrackRect,
  point: TrackPoint,
): number {
  const length = orientation === "vertical" ? rect.height : rect.width;
  if (!(length > 0)) {
    return 0;
  }
  const offset =
    orientation === "vertical" ? rect.top + rect.height - point.y : point.x - rect.left;
  return Math.min(1, Math.max(0, offset / length));
}

/** The value at a point of the track: position to value, snapped and clamped (MX-01). */
export function valueAtPoint(
  scale: FaderScale,
  orientation: FaderOrientation,
  rect: TrackRect,
  point: TrackPoint,
): number {
  const fraction = fractionAtPoint(orientation, rect, point);
  return snapToScale(scale, scale.min + fraction * (scale.max - scale.min));
}

/**
 * The value a key leads to, or `undefined` for a key the fader does not answer: arrows one step,
 * PageUp and PageDown one large step, Home and End the limits. Up and right raise the
 * value in both orientations.
 */
export function valueForKey(
  scale: FaderScale,
  largeStep: number,
  key: string,
  current: number,
): number | undefined {
  switch (key) {
    case "ArrowUp":
    case "ArrowRight":
      return snapToScale(scale, current + scale.step);
    case "ArrowDown":
    case "ArrowLeft":
      return snapToScale(scale, current - scale.step);
    case "PageUp":
      return snapToScale(scale, current + largeStep);
    case "PageDown":
      return snapToScale(scale, current - largeStep);
    case "Home":
      return scale.min;
    case "End":
      return scale.max;
    default:
      return undefined;
  }
}
