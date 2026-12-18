import { SweepError } from "./sweep-error.js";

import type { StageSize } from "../stage/stage-transform.js";

/** The factors between the logical size of a canvas and its backing store. */
export interface BackingFactors {
  /** Scale of the fixed stage (stage px to CSS px). */
  readonly stageScale: number;
  /** Scale of the sub-stage the canvas is in (surface px to stage px). */
  readonly subStageScale: number;
  /** Device pixels per CSS px. */
  readonly devicePixelRatio: number;
}

/** The size of a canvas backing store in whole pixels, and the exact scale it gives to logical px. */
export interface BackingSize {
  /** Backing store width in px (the canvas `width` attribute). */
  readonly width: number;
  /** Backing store height in px (the canvas `height` attribute). */
  readonly height: number;
  /** Backing px per logical px, horizontally (`width` divided by the logical width). */
  readonly scaleX: number;
  /** Backing px per logical px, vertically (`height` divided by the logical height). */
  readonly scaleY: number;
}

function isPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/**
 * Backing store size of a canvas: logical size x stage scale x sub-stage scale
 * x device pixel ratio, rounded to whole pixels (at least 1). The returned
 * scales are the exact ratios of the rounded size to the logical size, so
 * logical px map onto the backing store edge to edge.
 *
 * @throws SweepError `INVALID_SCALE` when the size or a factor is not positive and finite.
 */
export function computeBackingSize(logical: StageSize, factors: BackingFactors): BackingSize {
  const { stageScale, subStageScale, devicePixelRatio } = factors;
  if (!isPositive(logical.width) || !isPositive(logical.height)) {
    throw new SweepError(
      "INVALID_SCALE",
      `The logical canvas size must be positive, got ${String(logical.width)} by ${String(logical.height)}`,
    );
  }
  if (!isPositive(stageScale) || !isPositive(subStageScale) || !isPositive(devicePixelRatio)) {
    throw new SweepError(
      "INVALID_SCALE",
      `Scale factors must be positive, got ${JSON.stringify(factors)}`,
    );
  }
  const factor = stageScale * subStageScale * devicePixelRatio;
  const width = Math.max(1, Math.round(logical.width * factor));
  const height = Math.max(1, Math.round(logical.height * factor));
  return { width, height, scaleX: width / logical.width, scaleY: height / logical.height };
}
