import type { SweepMarker, SweepMarkerSource } from "@openresus/device-sdk/sweep";

import { SENSE_TRIANGLE } from "./channel-geometry.js";

/**
 * The sense markers of Sync mode on channel 1 (L15-SYN-003): a triangle above the R peak of each
 * QRS the device sensed. The source is built from the recorded times of the machine, never from the
 * current state, so a full redraw of the sweep puts the same triangles back.
 *
 * @param markersMs - The recorded session times of the R peaks, read for every request.
 * @param colour - The trace colour; the triangles are drawn in it.
 * @returns The marker source of the sweep.
 */
export function createSenseMarkerSource(
  markersMs: () => readonly number[],
  colour: string,
): SweepMarkerSource {
  return (fromMs, toMs): readonly SweepMarker[] =>
    markersMs()
      .filter((atMs) => atMs >= fromMs && atMs < toMs)
      .map((atMs) => ({
        atMs,
        colour,
        glyph: {
          kind: "triangleDown",
          widthPx: SENSE_TRIANGLE.widthPx,
          heightPx: SENSE_TRIANGLE.heightPx,
          offsetAboveTracePx: SENSE_TRIANGLE.gapAboveTracePx,
        },
      }));
}
