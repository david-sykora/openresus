import type { Box } from "./layout.js";

/**
 * The perfusion meter of `spo2Block` (D3-SCR-122, D3-SPO-011, OQ-2423, OQ-2485): a column of
 * segments under the `%`, 11 px wide at x 653..663 (the widest value `100` does not touch it), 2 px
 * high on a 4 px pitch, the lowest ending at block bottom - 3, as many as fit with the top one not
 * above block top + 24. Only lit segments are drawn (no outline, no track).
 */
export const PERFUSION_LEFT = 653;
export const PERFUSION_WIDTH = 11;
export const PERFUSION_SEGMENT_HEIGHT = 2;
export const PERFUSION_PITCH = 4;
export const PERFUSION_BOTTOM_INSET = 3;
export const PERFUSION_TOP_OFFSET = 24;

/** One segment of the meter. */
export interface PerfusionSegment {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The y of the top row of the lowest segment: its two rows end at block bottom - 3. */
function lowestSegmentTopOf(box: Box): number {
  return box.bottom - PERFUSION_BOTTOM_INSET - PERFUSION_SEGMENT_HEIGHT + 1;
}

/**
 * How many segments the meter has in a block: as many as fit between the lowest one and block top + 24.
 *
 * @param box - The `spo2Block`.
 * @returns 17 in the blocks of 94 and 95 px, 22 in the block of 114 px.
 */
export function perfusionSegmentCountOf(box: Box): number {
  return (
    Math.floor((lowestSegmentTopOf(box) - (box.top + PERFUSION_TOP_OFFSET)) / PERFUSION_PITCH) + 1
  );
}

/**
 * The lit segments of the meter, lowest first: round(N x fill) of the N segments.
 *
 * @param box - The `spo2Block`.
 * @param fill - How full the meter is, 0 to 1.
 * @returns The segments to draw; none for a fill of 0.
 */
export function perfusionSegmentsOf(box: Box, fill: number): readonly PerfusionSegment[] {
  const lit = Math.round(perfusionSegmentCountOf(box) * fill);
  const lowest = lowestSegmentTopOf(box);
  return Array.from({ length: lit }, (_unused, index) => ({
    x: PERFUSION_LEFT,
    y: lowest - index * PERFUSION_PITCH,
    width: PERFUSION_WIDTH,
    height: PERFUSION_SEGMENT_HEIGHT,
  }));
}
