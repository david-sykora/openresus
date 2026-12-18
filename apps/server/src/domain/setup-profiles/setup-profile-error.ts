import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link SetupProfileError}.
 *
 * - `NOT_FOUND`: no profile with that id for the device model.
 * - `CONFLICT`: a built-in cannot change, or the name is taken for the model.
 * - `INVALID_PAYLOAD`: the profile values do not match the model schema.
 * - `SESSION_ENDED`: the instructor's session has ended, so they may not write.
 */
export type SetupProfileErrorCode = "NOT_FOUND" | "CONFLICT" | "INVALID_PAYLOAD" | "SESSION_ENDED";

/** A setup profile rule was violated. The HTTP layer maps the code to an `ApiError`. */
export class SetupProfileError extends AppError<SetupProfileErrorCode> {
  /** Field paths of an invalid profile, empty for other codes. */
  readonly problems: readonly string[];

  /**
   * @param code - Why the request was refused.
   * @param message - Fixed text for the client.
   * @param problems - Field paths of invalid content, when `code` is `INVALID_PAYLOAD`.
   */
  constructor(code: SetupProfileErrorCode, message: string, problems: readonly string[] = []) {
    super(code, message);
    this.problems = problems;
  }
}
