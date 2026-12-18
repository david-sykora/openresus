/** Raised for invalid usage or a configuration the check cannot work with (exit code 2). */
export class LicenseCheckError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "LicenseCheckError";
  }
}

/** Raised when a licence string is not a valid SPDX licence expression. */
export class SpdxSyntaxError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "SpdxSyntaxError";
  }
}
