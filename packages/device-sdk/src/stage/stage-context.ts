import { createContext, useContext } from "solid-js";

import { StageError } from "./stage-error.js";

import type { StageOrientation, StageSize, StageTransform } from "./stage-transform.js";
import type { Accessor } from "solid-js";

/** What a `FixedStage` shares with everything rendered inside it. */
export interface FixedStageContextValue {
  /** The current placement of the stage in its host; changes whenever the host is resized. */
  readonly transform: Accessor<StageTransform>;
  /** The size in stage px of the stage in force: the portrait stage while the orientation is `portrait`. */
  readonly stage: Accessor<StageSize>;
  /**
   * The orientation in force (ADR 0029). It is `portrait` only when the stage has a portrait stage
   * and the host is taller than it is wide; a stage without a portrait stage is `landscape` at
   * every size. A device with two layouts reads this and never the viewport.
   */
  readonly orientation: Accessor<StageOrientation>;
}

/** What a `SubStage` shares with everything rendered inside it. */
export interface SubStageContextValue {
  /**
   * The scale from surface px to stage px of this sub-stage (not including the stage scale): the
   * uniform scale of `contain`, the larger axis scale of `fill`. It is the scale for a canvas
   * backing store, which is then sharp on both axes.
   */
  readonly scale: Accessor<number>;
  /** The horizontal scale from surface px to stage px (equal to `scale` for `contain`). */
  readonly scaleX: Accessor<number>;
  /** The vertical scale from surface px to stage px (equal to `scale` for `contain`). */
  readonly scaleY: Accessor<number>;
  /** The logical size of the surface in surface px. */
  readonly surface: Accessor<StageSize>;
}

/** Context provided by `FixedStage`; use {@link useFixedStage}. */
export const FixedStageContext = createContext<FixedStageContextValue>();

/** Context provided by `SubStage`; use {@link useSubStage}. */
export const SubStageContext = createContext<SubStageContextValue>();

/**
 * Returns the stage transform and size of the nearest `FixedStage`.
 *
 * @throws StageError `MISSING_STAGE` when called outside a `FixedStage`.
 */
export function useFixedStage(): FixedStageContextValue {
  const value = useContext(FixedStageContext);
  if (value === undefined) {
    throw new StageError("MISSING_STAGE", "useFixedStage must be used inside a FixedStage");
  }
  return value;
}

/**
 * Returns the scales and surface size of the nearest `SubStage`.
 *
 * @throws StageError `MISSING_STAGE` when called outside a `SubStage`.
 */
export function useSubStage(): SubStageContextValue {
  const value = useContext(SubStageContext);
  if (value === undefined) {
    throw new StageError("MISSING_STAGE", "useSubStage must be used inside a SubStage");
  }
  return value;
}
