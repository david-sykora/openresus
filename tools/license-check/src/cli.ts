import { ALLOWED_LICENSES_PATH, parseAllowedLicenses } from "./allowed-licenses.js";
import { checkPackages } from "./check.js";
import { LicenseCheckError } from "./errors.js";
import { EXCEPTIONS_PATH, parseExceptions } from "./exceptions.js";
import { parseInventory } from "./inventory.js";
import { formatUnusedException, formatViolation } from "./report.js";

import type { SystemAccess } from "./system.js";

/** Inputs of one licence check run. */
export interface CliInput {
  readonly args: readonly string[];
  readonly system: SystemAccess;
  readonly writeOut: (line: string) => void;
}

/** Process exit codes of the licence check. */
export type ExitCode = 0 | 1 | 2;

const USAGE = "Usage: license-check (takes no arguments)";

function readRequiredFile(system: SystemAccess, path: string): string {
  const text = system.readTextFile(path);
  if (text === undefined) {
    throw new LicenseCheckError(`${path} does not exist`);
  }
  return text;
}

/**
 * Runs the licence check and returns the process exit code:
 * 0 = every installed package is acceptable and every exception is used,
 * 1 = violations or unused exceptions, 2 = usage or configuration error.
 */
export function runCli(input: CliInput): ExitCode {
  try {
    if (input.args.length > 0) {
      throw new LicenseCheckError(USAGE);
    }
    const { system } = input;
    const allowed = parseAllowedLicenses(
      ALLOWED_LICENSES_PATH,
      readRequiredFile(system, ALLOWED_LICENSES_PATH),
    );
    const exceptions = parseExceptions(EXCEPTIONS_PATH, readRequiredFile(system, EXCEPTIONS_PATH));
    const packages = parseInventory(
      "output of pnpm licenses list --json",
      system.listLicenses(),
      system.repositoryRoot,
    );
    const result = checkPackages(packages, allowed, exceptions);
    result.violations.forEach((violation) => {
      input.writeOut(formatViolation(violation));
    });
    result.unusedExceptions.forEach((exception) => {
      input.writeOut(formatUnusedException(exception));
    });
    const problems = result.violations.length + result.unusedExceptions.length;
    if (problems > 0) {
      input.writeOut(
        `license-check: ${String(problems)} problem(s) in ${String(packages.length)} installed package version(s). Licences must be GPL-3.0 compatible (docs/adr/0009-gpl-3.md).`,
      );
      return 1;
    }
    input.writeOut(`license-check: ${String(packages.length)} installed package version(s) ok`);
    return 0;
  } catch (error: unknown) {
    // Configuration and usage problems are reported, not crashed on, so that
    // CI and hooks show a readable message. Anything else is unexpected and rethrown.
    if (error instanceof LicenseCheckError) {
      input.writeOut(`license-check: ${error.message}`);
      return 2;
    }
    throw error;
  }
}
