import { SpdxSyntaxError } from "./errors.js";
import { exceptionApplies } from "./exceptions.js";
import { isAllowedExpression, parseSpdxExpression } from "./spdx.js";

import type { LicenceException } from "./exceptions.js";
import type { InstalledPackage } from "./inventory.js";

/** A package whose licence is not acceptable. */
export interface Violation {
  readonly name: string;
  readonly version: string;
  /** The reported licence string, empty when none is declared. */
  readonly license: string;
  readonly path: string | undefined;
  readonly reason: string;
}

/** The outcome of checking an installed dependency tree. */
export interface CheckResult {
  readonly violations: readonly Violation[];
  /** Exceptions that matched no installed package. */
  readonly unusedExceptions: readonly LicenceException[];
}

const NO_LICENCE_VALUES: ReadonlySet<string> = new Set(["", "unknown"]);

/** Why the licence of a package is rejected, or `undefined` when it is allowed. */
function rejectionReason(license: string, allowedIds: ReadonlySet<string>): string | undefined {
  if (NO_LICENCE_VALUES.has(license.toLowerCase())) {
    return "no licence information";
  }
  try {
    const expression = parseSpdxExpression(license);
    return isAllowedExpression(expression, allowedIds)
      ? undefined
      : "licence is not on the allow list";
  } catch (error: unknown) {
    // A licence string that is not a valid SPDX expression cannot be
    // evaluated; it is reported as a violation of that package, not a crash.
    if (error instanceof SpdxSyntaxError) {
      return "licence is not a valid SPDX expression";
    }
    throw error;
  }
}

/**
 * Checks every installed package. A package passes when its licence
 * expression is allowed, or when an exception covers it (same name, version in
 * range, same licence string). Exceptions that cover no package are reported
 * as unused, so stale exceptions cannot accumulate.
 */
export function checkPackages(
  packages: readonly InstalledPackage[],
  allowedIds: ReadonlySet<string>,
  exceptions: readonly LicenceException[],
): CheckResult {
  const used = new Set<LicenceException>();
  const violations: Violation[] = [];
  for (const pkg of packages) {
    const reason = rejectionReason(pkg.license, allowedIds);
    if (reason === undefined) {
      continue;
    }
    const covering = exceptions.filter((exception) => exceptionApplies(exception, pkg));
    if (covering.length > 0) {
      covering.forEach((exception) => used.add(exception));
    } else {
      violations.push({ ...pkg, reason });
    }
  }
  return {
    violations,
    unusedExceptions: exceptions.filter((exception) => !used.has(exception)),
  };
}
