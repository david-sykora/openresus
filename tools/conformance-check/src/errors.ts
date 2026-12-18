/** Raised for invalid command-line usage or a repository the check cannot analyse. */
export class ConformanceCheckError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ConformanceCheckError";
  }
}
