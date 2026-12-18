import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link ScenarioEngineError}.
 *
 * - `EMPTY_SCENARIO`: the scenario has no phase, which the validator never lets through.
 */
export type ScenarioEngineErrorCode = "EMPTY_SCENARIO";

/** Error thrown when the engine is given a scenario that did not pass the validator. */
export class ScenarioEngineError extends AppError<ScenarioEngineErrorCode> {}
