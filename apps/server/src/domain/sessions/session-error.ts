import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link SessionError}.
 *
 * - `SESSION_NOT_FOUND`: no active session has the code.
 * - `UNAUTHORIZED`: the instructor token is missing or wrong, or the session
 *   does not exist. The two cases are deliberately not told apart.
 * - `CODE_SPACE_EXHAUSTED`: no free session code was found within the allowed
 *   number of attempts.
 */
export type SessionErrorCode = "SESSION_NOT_FOUND" | "UNAUTHORIZED" | "CODE_SPACE_EXHAUSTED";

/** A session rule was violated. The HTTP layer maps the code to an `ApiError`. */
export class SessionError extends AppError<SessionErrorCode> {}
