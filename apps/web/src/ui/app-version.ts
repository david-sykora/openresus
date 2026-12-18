declare const OPENRESUS_WEB_VERSION: string;

/**
 * Reads a version, using `0.0.0` when the Vite define is absent (Vitest without
 * the define). Any other failure is rethrown.
 */
export function versionFrom(read: () => string): string {
  try {
    return read();
  } catch (error: unknown) {
    // Reading the Vite constant throws ReferenceError when the define is absent.
    if (error instanceof ReferenceError) {
      return "0.0.0";
    }
    throw error;
  }
}

/** The web package version injected by Vite, or `0.0.0` when it is absent. */
export function webVersion(): string {
  return versionFrom(() => OPENRESUS_WEB_VERSION);
}
