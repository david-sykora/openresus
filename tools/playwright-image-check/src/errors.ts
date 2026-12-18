/** Raised when the two versions cannot be read or do not agree (exit codes 1 and 2). */
export class PlaywrightImageCheckError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "PlaywrightImageCheckError";
  }
}
