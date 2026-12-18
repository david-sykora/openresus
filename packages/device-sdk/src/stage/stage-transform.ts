import { StageError } from "./stage-error.js";

/** Width of the default stage in stage px: the SDK default, the template stage and the 12-lead overlay stage (ADR 0026). */
export const STAGE_WIDTH = 1920;

/** Height of the default stage in stage px; the art rectangle of a device has the same full height (ADR 0026). */
export const STAGE_HEIGHT = 1080;

/** A width and a height in px. */
export interface StageSize {
  readonly width: number;
  readonly height: number;
}

/** The size of the box a stage is fitted into, in CSS px. */
export interface Viewport {
  readonly width: number;
  readonly height: number;
}

/**
 * How a stage is placed into its viewport: scaled uniformly by `scale` and
 * moved by the offsets (CSS px) so that it is centred.
 */
export interface StageTransform {
  /** Uniform scale factor from stage px to CSS px. */
  readonly scale: number;
  /** Distance in CSS px between the viewport's left edge and the stage's left edge. */
  readonly offsetX: number;
  /** Distance in CSS px between the viewport's top edge and the stage's top edge. */
  readonly offsetY: number;
}

/**
 * Which of the two stages of a device without art is in force (ADR 0029): the landscape stage (the
 * `stage` of its manifest) or the portrait stage (its `portraitStage`).
 */
export type StageOrientation = "landscape" | "portrait";

/** The default stage size, 1920 by 1080 stage px; a device declares the rectangle of its own art instead (ADR 0026). */
export const fixedStageSize: StageSize = { width: STAGE_WIDTH, height: STAGE_HEIGHT };

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/**
 * Checks that a stage or surface size is positive and finite.
 *
 * @throws StageError `INVALID_STAGE_SIZE` when it is not.
 */
export function assertStageSize(size: StageSize): void {
  if (!isPositiveFinite(size.width) || !isPositiveFinite(size.height)) {
    throw new StageError(
      "INVALID_STAGE_SIZE",
      `A stage size must be positive and finite, got ${String(size.width)} x ${String(size.height)}`,
    );
  }
}

function assertViewport(viewport: Viewport): void {
  const valid = (value: number): boolean => Number.isFinite(value) && value >= 0;
  if (!valid(viewport.width) || !valid(viewport.height)) {
    throw new StageError(
      "INVALID_VIEWPORT",
      `A viewport must have a non-negative finite size, got ${String(viewport.width)} x ${String(viewport.height)}`,
    );
  }
}

/**
 * Fits a stage into a viewport: `scale = min(vw / stageWidth, vh / stageHeight)`,
 * centred, so the free space becomes equal bars on both sides of the longer axis.
 *
 * @param viewport - Size of the box the stage is fitted into, in CSS px (may be 0).
 * @param stage - Stage size in stage px; defaults to {@link fixedStageSize}.
 * @throws StageError `INVALID_VIEWPORT` or `INVALID_STAGE_SIZE` for unusable sizes.
 */
export function computeStageTransform(
  viewport: Viewport,
  stage: StageSize = fixedStageSize,
): StageTransform {
  assertViewport(viewport);
  assertStageSize(stage);
  const scale = Math.min(viewport.width / stage.width, viewport.height / stage.height);
  return {
    scale,
    offsetX: (viewport.width - stage.width * scale) / 2,
    offsetY: (viewport.height - stage.height * scale) / 2,
  };
}

/**
 * The orientation of a host: `portrait` when it is taller than it is wide (height greater than
 * width), otherwise `landscape`. A square host and a host of size 0 x 0 are landscape (ADR 0029,
 * point 3).
 *
 * @param viewport - Size of the box a stage is fitted into, in CSS px.
 * @returns The orientation of that box.
 */
export function chooseStageOrientation(viewport: Viewport): StageOrientation {
  return viewport.height > viewport.width ? "portrait" : "landscape";
}

/**
 * Puts the centring offset of a stage on a whole CSS px. The browser places a transformed box on a
 * whole pixel anyway and positions what is inside it from there, so a fractional offset is not
 * kept: the stage box is placed where the browser would put it, and a layout that is written
 * against a stage at 87.92 px (the `stage.x` of the layouts for a 1744.17 px art) is
 * written against 88 px (ADR 0026). At a 1920 x 1080 viewport the offsets of the four art
 * rectangles are 88, 199, 383 and 309 px. The error against the exact centre is at most 0.5 px.
 *
 * @param offset - An offset of {@link StageTransform} in CSS px.
 * @returns The offset in whole px (halves up).
 */
export function roundStageOffset(offset: number): number {
  // `+ 0` turns a negative zero into zero.
  return Math.round(offset) + 0;
}

/**
 * Puts a requested bar height on a usable value: a finite number of at least 0; a negative or a
 * non-finite value is 0 (DM-20).
 *
 * @param reserve - The requested height of the free bar in CSS px, or `undefined`.
 * @returns The height of the bar in CSS px, 0 for no bar.
 */
export function normaliseStageReserve(reserve: number | undefined): number {
  return reserve !== undefined && Number.isFinite(reserve) && reserve > 0 ? reserve : 0;
}

/**
 * Fits a stage into a viewport minus a free bar at the bottom (DM-20, ADR 0031 point 3): the stage is
 * scaled and centred into the area above the bar, `s = min(vw / stageWidth, (vh - reserve) / stageHeight)`,
 * the left offset centres it in the viewport width and the top offset in the area above the bar, both put
 * on a whole px with {@link roundStageOffset}. A viewport that is lower than the bar is an area of height 0
 * (scale 0, as a 0 x 0 viewport is). The orientation is not decided here; it comes from the whole viewport.
 *
 * @param viewport - Size of the whole box in CSS px (may be 0).
 * @param stage - Stage size in stage px.
 * @param reserve - Height of the free bar at the bottom in CSS px; see {@link normaliseStageReserve}.
 * @throws StageError `INVALID_VIEWPORT` or `INVALID_STAGE_SIZE` for unusable sizes.
 */
export function computeReservedStageTransform(
  viewport: Viewport,
  stage: StageSize,
  reserve: number,
): StageTransform {
  assertViewport(viewport);
  const area = computeStageTransform(
    {
      width: viewport.width,
      height: Math.max(0, viewport.height - normaliseStageReserve(reserve)),
    },
    stage,
  );
  return {
    scale: area.scale,
    offsetX: roundStageOffset(area.offsetX),
    offsetY: roundStageOffset(area.offsetY),
  };
}
