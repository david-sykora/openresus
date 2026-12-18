import { checkPlaywrightVersions } from "./check.js";
import { PlaywrightImageCheckError } from "./errors.js";
import { WORKFLOW_PATH } from "./image-tag.js";
import { PACKAGE_PATH } from "./package-version.js";

import type { SystemAccess } from "./system.js";

/** Process exit codes: 0 = versions agree, 1 = they differ or a file is unusable, 2 = usage error. */
export type ExitCode = 0 | 1 | 2;

/** Inputs of one run of the check. */
export interface CliInput {
  readonly args: readonly string[];
  readonly system: SystemAccess;
  readonly writeOut: (line: string) => void;
}

const USAGE = "Usage: playwright-image-check (takes no arguments)";

function readRequired(system: SystemAccess, path: string): string {
  const text = system.readTextFile(path);
  if (text === undefined) {
    throw new PlaywrightImageCheckError(`cannot read ${path}`);
  }
  return text;
}

/**
 * Runs the check and returns the process exit code.
 *
 * @param input - Arguments, file access and output.
 * @returns 0 when the image tag and the pinned version agree, 1 when they differ or a file
 *   cannot be used, 2 for a usage error.
 */
export function runCli(input: CliInput): ExitCode {
  if (input.args.length > 0) {
    input.writeOut(`playwright-image-check: ${USAGE}`);
    return 2;
  }
  try {
    const version = checkPlaywrightVersions(
      readRequired(input.system, WORKFLOW_PATH),
      readRequired(input.system, PACKAGE_PATH),
    );
    input.writeOut(`playwright-image-check: image and @playwright/test agree on ${version}`);
    return 0;
  } catch (error: unknown) {
    // A difference or an unusable file is reported as a readable message with
    // exit code 1; anything else is a defect in the tool and is rethrown.
    if (error instanceof PlaywrightImageCheckError) {
      input.writeOut(`playwright-image-check: ${error.message}`);
      return 1;
    }
    throw error;
  }
}
