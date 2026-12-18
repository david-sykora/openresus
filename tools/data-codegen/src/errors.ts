/** Raised for invalid usage or a setup the command cannot work with (exit code 2). */
export class DataCodegenError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "DataCodegenError";
  }
}
