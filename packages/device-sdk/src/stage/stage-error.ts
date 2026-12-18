import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link StageError}.
 *
 * - `INVALID_VIEWPORT`: a viewport width or height is negative or not finite.
 * - `INVALID_STAGE_SIZE`: a stage or sub-stage surface width or height is not a positive finite number.
 * - `INVALID_AREA`: the rectangle a sub-stage is placed into has no positive finite size or position.
 * - `MISSING_STAGE`: a component needs a `FixedStage` or `SubStage` ancestor and has none.
 */
export type StageErrorCode =
  "INVALID_VIEWPORT" | "INVALID_STAGE_SIZE" | "INVALID_AREA" | "MISSING_STAGE";

/**
 * Error thrown by the stage helpers and components when they are used incorrectly.
 *
 * Extends the kernel's `AppError` (TS-21). Branch on {@link StageError.code},
 * never on the message text.
 */
export class StageError extends AppError<StageErrorCode> {}
