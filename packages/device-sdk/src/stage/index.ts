/**
 * The fixed stage and its building blocks: `FixedStage`, `SubStage`, `Hotspot`,
 * the pure placement functions and the stage contexts. This is a subpath entry
 * (`@openresus/device-sdk/stage`) because it contains Solid components; the
 * package root stays free of JSX so tools can import its types.
 *
 * @packageDocumentation
 */
export { FixedStage } from "./FixedStage.js";
export type { FixedStageProps } from "./FixedStage.js";
export { Hotspot } from "./Hotspot.js";
export type { HotspotProps } from "./Hotspot.js";
export { SubStage } from "./SubStage.js";
export type { SubStageProps } from "./SubStage.js";
export { useFixedStage, useSubStage } from "./stage-context.js";
export type { FixedStageContextValue, SubStageContextValue } from "./stage-context.js";
export { StageError } from "./stage-error.js";
export type { StageErrorCode } from "./stage-error.js";
export { computeSubStagePlacement, surfacePointOf } from "./sub-stage-placement.js";
export type { PlanePoint, SubStageFit, SubStagePlacement } from "./sub-stage-placement.js";
export {
  STAGE_HEIGHT,
  STAGE_WIDTH,
  chooseStageOrientation,
  computeReservedStageTransform,
  computeStageTransform,
  fixedStageSize,
  normaliseStageReserve,
} from "./stage-transform.js";
export type { StageOrientation, StageSize, StageTransform, Viewport } from "./stage-transform.js";
