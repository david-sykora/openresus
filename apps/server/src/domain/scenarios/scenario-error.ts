import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link ScenarioError}.
 *
 * - `NOT_FOUND`: no built-in scenario has that id.
 * - `SESSION_ENDED`: the instructor's session has ended, so a scenario cannot be imported.
 * - `CONFLICT`: the session's state does not allow the import (`wrongPhase`, `unsupportedMonitor`);
 *   the message is the reason.
 */
export type ScenarioErrorCode = "NOT_FOUND" | "SESSION_ENDED" | "CONFLICT";

/** A scenario rule was violated. The HTTP layer maps the code to an `ApiError`. */
export class ScenarioError extends AppError<ScenarioErrorCode> {}
