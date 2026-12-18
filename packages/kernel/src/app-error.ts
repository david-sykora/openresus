/**
 * Base class of every project error (TS-21): an `Error` with a typed,
 * machine-readable `code`.
 *
 * Subclasses fix `TCode` to a string literal union and pass their own codes to
 * the constructor. `name` is set to the name of the subclass, so
 * `error.name` and the stack trace identify it.
 *
 * Branch on {@link AppError.code}, never on the message text.
 */
export abstract class AppError<TCode extends string> extends Error {
  /** Machine-readable reason of the failure. */
  readonly code: TCode;

  /**
   * @param code - Machine-readable reason of the failure.
   * @param message - Human-readable description (English, for developers).
   */
  constructor(code: TCode, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}
