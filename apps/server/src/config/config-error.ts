import { AppError } from "@openresus/kernel";

/** Machine-readable reason of a {@link ConfigError}. */
export type ConfigErrorCode = "INVALID_CONFIG";

/**
 * Error thrown by `loadConfig` when the environment is not a valid server
 * configuration. It lists every problem, not only the first one.
 *
 * Branch on {@link ConfigError.code}, never on the message text.
 */
export class ConfigError extends AppError<ConfigErrorCode> {
  /** One entry per invalid variable, formatted as `NAME: what is wrong`. */
  readonly problems: readonly string[];

  /**
   * @param problems - Every problem found, one entry per invalid variable.
   */
  constructor(problems: readonly string[]) {
    super(
      "INVALID_CONFIG",
      `Invalid server configuration:\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
    );
    this.problems = problems;
  }
}
