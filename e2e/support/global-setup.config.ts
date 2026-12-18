import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Repository root. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..", "..");

/** Largest build output kept for the failure message. */
const MAX_BUILD_OUTPUT_BYTES = 64 * 1024 * 1024;

/** Text a failed child process carries: its standard output and error. */
function outputOf(error: unknown): string {
  if (error instanceof Error && "stdout" in error && "stderr" in error) {
    return `${String(error.stdout)}${String(error.stderr)}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * Builds the web app once per Playwright run. The preview server of every worker serves
 * this one build read-only. A failed build fails the run with the build output.
 *
 * It is a default export because Playwright loads a global setup that way.
 */
export default async function globalSetup(): Promise<void> {
  try {
    await execFileAsync("pnpm", ["--filter", "@openresus/web", "build"], {
      cwd: REPOSITORY_ROOT,
      maxBuffer: MAX_BUILD_OUTPUT_BYTES,
    });
  } catch (error: unknown) {
    // Report the build output: without it the failure of a whole run would say nothing.
    throw new Error(`The web app build failed:\n${outputOf(error)}`, { cause: error });
  }
}
