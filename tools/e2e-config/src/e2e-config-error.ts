/** A value that configures the end-to-end setup is invalid; the message says which and why. */
export class E2eConfigError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "E2eConfigError";
  }
}
