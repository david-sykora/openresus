/** One end of a Hermite segment: the value and the slope (per millisecond). */
export interface Knot {
  readonly value: number;
  readonly slope: number;
}

/** A smooth piece of a trace between two knots. */
export interface HermiteSegment {
  /** Time of the first knot in milliseconds. */
  readonly startMs: number;
  /** Time of the second knot in milliseconds (above `startMs`). */
  readonly endMs: number;
  /** Value and slope at `startMs`. */
  readonly from: Knot;
  /** Value and slope at `endMs`. */
  readonly to: Knot;
}

/**
 * Value of a cubic Hermite segment: it passes through both knots with their
 * slopes, so pieces that share a knot join without a jump or a corner. With
 * equal slopes that match the straight line between the knots it is that line.
 *
 * @param segment - The segment.
 * @param timeMs - Time in milliseconds (from `startMs` to `endMs`).
 * @returns The value at that time.
 */
export function hermiteValue(segment: HermiteSegment, timeMs: number): number {
  const spanMs = segment.endMs - segment.startMs;
  const share = (timeMs - segment.startMs) / spanMs;
  const square = share * share;
  const cube = square * share;
  return (
    (2 * cube - 3 * square + 1) * segment.from.value +
    (cube - 2 * square + share) * spanMs * segment.from.slope +
    (-2 * cube + 3 * square) * segment.to.value +
    (cube - square) * spanMs * segment.to.slope
  );
}
