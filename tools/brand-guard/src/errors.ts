/** Raised when the brand guard cannot run because it is not configured. */
export class BrandGuardConfigError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "BrandGuardConfigError";
  }
}

/**
 * Raised by the metadata readers for a file whose structure is broken or truncated. The scanner
 * reports such a file as unreadable instead of skipping it.
 */
export class MetadataFormatError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "MetadataFormatError";
  }
}

/** Raised for invalid command-line usage. */
export class BrandGuardUsageError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "BrandGuardUsageError";
  }
}
