import type { Violation } from "./check.js";
import type { LicenceException } from "./exceptions.js";

/** Formats a violation: `name@version [licence]: reason (path: ...)`. */
export function formatViolation(violation: Violation): string {
  const location = violation.path === undefined ? "" : ` (path: ${violation.path})`;
  return `${violation.name}@${violation.version} [${violation.license}]: ${violation.reason}${location}`;
}

/** Formats an exception that matched no installed package. */
export function formatUnusedException(exception: LicenceException): string {
  return `unused exception ${exception.name}@${exception.versionRange} [${exception.license}]: no installed package matches; remove it from the exceptions file`;
}
