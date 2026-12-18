import { StageError } from "./stage-error.js";
import { assertStageSize } from "./stage-transform.js";

import type { LayoutRect } from "../layout.js";
import type { StageSize } from "./stage-transform.js";

/**
 * How a surface is fitted into its area: `contain` keeps one uniform scale and letterboxes the
 * free space (the default); `fill` stretches the surface onto the whole area with one scale per
 * axis (the pixels of the surface are then not square on the stage).
 */
export type SubStageFit = "contain" | "fill";

/** Where a fixed logical surface sits inside its stage and how much it is scaled. */
export interface SubStagePlacement {
  /** Stage px position of the surface's left edge. */
  readonly x: number;
  /** Stage px position of the surface's top edge. */
  readonly y: number;
  /**
   * The scale factor from surface px to stage px: the one uniform scale of `contain`, the larger
   * of `scaleX` and `scaleY` for `fill`. Use it to size a canvas backing store, so that the canvas
   * is sharp on both axes.
   */
  readonly scale: number;
  /** Scale factor from surface px to stage px on the horizontal axis. */
  readonly scaleX: number;
  /** Scale factor from surface px to stage px on the vertical axis. */
  readonly scaleY: number;
}

/** A point in a plane, in stage px or in surface px (see {@link surfacePointOf}). */
export interface PlanePoint {
  /** Horizontal position. */
  readonly x: number;
  /** Vertical position. */
  readonly y: number;
}

function assertArea(area: LayoutRect): void {
  const valid =
    Number.isFinite(area.x) &&
    Number.isFinite(area.y) &&
    Number.isFinite(area.width) &&
    Number.isFinite(area.height) &&
    area.width > 0 &&
    area.height > 0;
  if (!valid) {
    throw new StageError(
      "INVALID_AREA",
      `A sub-stage area needs a finite position and a positive size, got ${JSON.stringify(area)}`,
    );
  }
}

/**
 * Fits a fixed logical surface (the native size of a device screen, for example 640 by 480 or
 * 1280 by 1024) into a rectangle of the stage. With `contain` (the default) the scale is uniform,
 * the surface is centred and the free space is letterboxed on the axis that is not limiting; with
 * `fill` the surface covers the whole area with one scale per axis.
 *
 * @param surface - Logical size of the surface.
 * @param area - The stage px rectangle the surface is placed into.
 * @param fit - `contain` (uniform, letterboxed) or `fill` (one scale per axis); `contain` by default.
 * @throws StageError `INVALID_STAGE_SIZE` or `INVALID_AREA` for unusable sizes.
 */
export function computeSubStagePlacement(
  surface: StageSize,
  area: LayoutRect,
  fit: SubStageFit = "contain",
): SubStagePlacement {
  assertStageSize(surface);
  assertArea(area);
  const scaleX = area.width / surface.width;
  const scaleY = area.height / surface.height;
  if (fit === "fill") {
    return { x: area.x, y: area.y, scale: Math.max(scaleX, scaleY), scaleX, scaleY };
  }
  const scale = Math.min(scaleX, scaleY);
  return {
    x: area.x + (area.width - surface.width * scale) / 2,
    y: area.y + (area.height - surface.height * scale) / 2,
    scale,
    scaleX: scale,
    scaleY: scale,
  };
}

/**
 * Maps a point of the stage (for example a pointer position in stage px) to surface px, with one
 * scale per axis. The result is not rounded and not clamped: a point in the letterbox of a
 * `contain` placement, or outside the area, maps outside the surface.
 *
 * @param placement - The placement of the surface (see {@link computeSubStagePlacement}).
 * @param point - The point in stage px.
 * @returns The point in surface px.
 */
export function surfacePointOf(placement: SubStagePlacement, point: PlanePoint): PlanePoint {
  return {
    x: (point.x - placement.x) / placement.scaleX,
    y: (point.y - placement.y) / placement.scaleY,
  };
}
