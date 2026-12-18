/** Raised for invalid usage or a configuration the check cannot work with (exit code 2). */
export class LintDisableCheckError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "LintDisableCheckError";
  }
}
