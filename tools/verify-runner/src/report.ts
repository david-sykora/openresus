/** What a finished check left behind. */
export interface CheckResult {
  readonly name: string;
  readonly exitCode: number;
  readonly durationMs: number;
  readonly output: string;
}

const MS_PER_SECOND = 1000;

/** Duration as seconds with one decimal, for example `12.3s`. */
export function formatDuration(durationMs: number): string {
  return `${(durationMs / MS_PER_SECOND).toFixed(1)}s`;
}

/** Whether the check passed. */
export function passed(result: CheckResult): boolean {
  return result.exitCode === 0;
}

/**
 * The output of one check as a single block: a header, then every line of its output prefixed with
 * the check name, so blocks of checks that ran at the same time never mix.
 */
export function formatBlock(result: CheckResult): string {
  const status = passed(result) ? "passed" : `FAILED (exit ${String(result.exitCode)})`;
  const header = `[${result.name}] ${status} in ${formatDuration(result.durationMs)}`;
  const trimmed = result.output.trimEnd();
  const body = trimmed === "" ? [] : trimmed.split("\n").map((line) => `[${result.name}] ${line}`);
  return `${[header, ...body].join("\n")}\n`;
}

/** One line per check with pass or fail and its duration, then the verdict. */
export function formatSummary(results: readonly CheckResult[], totalMs: number): string {
  const width = Math.max(...results.map((result) => result.name.length));
  const lines = results.map(
    (result) =>
      `${passed(result) ? "PASS" : "FAIL"}  ${result.name.padEnd(width)}  ${formatDuration(result.durationMs)}`,
  );
  const failed = results.filter((result) => !passed(result));
  const verdict =
    failed.length === 0
      ? `verify: all ${String(results.length)} checks passed in ${formatDuration(totalMs)}.`
      : `verify: ${String(failed.length)} of ${String(results.length)} checks failed in ${formatDuration(totalMs)}: ${failed.map((result) => result.name).join(", ")}.`;
  return `\n${["verify summary", ...lines, verdict].join("\n")}\n`;
}
