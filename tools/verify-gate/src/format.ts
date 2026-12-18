/** How a gate command ended: it passed, it failed, or the gate stopped it. */
export type CommandStatus = "passed" | "failed" | "stopped";

/** What a finished gate command left behind. */
export interface CommandResult {
  readonly name: string;
  readonly status: CommandStatus;
  readonly command: string;
  readonly exitCode: number;
  readonly durationMs: number;
  readonly logPath: string;
  readonly output: string;
}

const MS_PER_SECOND = 1000;
/** Lines of a command's output printed in its block; the whole output is in the log file. */
export const BLOCK_TAIL_LINES = 15;

/** Duration as seconds with one decimal, for example `12.3s`. */
export function formatDuration(durationMs: number): string {
  return `${(durationMs / MS_PER_SECOND).toFixed(1)}s`;
}

/** Whether the command passed (a stopped command did not pass). */
export function passed(result: CommandResult): boolean {
  return result.status === "passed";
}

function describeStatus(result: CommandResult): string {
  switch (result.status) {
    case "passed":
      return "passed";
    case "failed":
      return `FAILED (exit ${String(result.exitCode)})`;
    case "stopped":
      return "STOPPED by the gate";
  }
}

const STATUS_LABELS: Readonly<Record<CommandStatus, string>> = {
  passed: "PASS",
  failed: "FAIL",
  stopped: "STOP",
};

/**
 * One command as a single block: a header, the last lines of its output (each prefixed with the
 * command name, so blocks of commands that ran at the same time never mix) and the log path.
 */
export function formatBlock(result: CommandResult): string {
  const header = `[${result.name}] ${describeStatus(result)} in ${formatDuration(result.durationMs)}`;
  const trimmed = result.output.trimEnd();
  const lines = trimmed === "" ? [] : trimmed.split("\n");
  const tail = lines.slice(-BLOCK_TAIL_LINES).map((line) => `[${result.name}] ${line}`);
  const footer = `[${result.name}] full output: ${result.logPath}`;
  return `${[header, ...tail, footer].join("\n")}\n`;
}

function names(results: readonly CommandResult[], status: CommandStatus): string {
  return results
    .filter((result) => result.status === status)
    .map((result) => result.name)
    .join(", ");
}

function verdict(results: readonly CommandResult[], totalMs: number): string {
  const duration = formatDuration(totalMs);
  const failed = results.filter((result) => result.status === "failed");
  const stopped = results.filter((result) => result.status === "stopped");
  const stoppedPart = stopped.length === 0 ? "" : ` Stopped: ${names(results, "stopped")}.`;
  if (failed.length > 0) {
    return `gate: ${String(failed.length)} of ${String(results.length)} commands failed in ${duration}: ${names(results, "failed")}.${stoppedPart}`;
  }
  if (stopped.length > 0) {
    return `gate: interrupted after ${duration}.${stoppedPart}`;
  }
  return `gate: all ${String(results.length)} commands passed in ${duration}.`;
}

/** One line per command with pass, fail or stop and its duration, then the verdict. */
export function formatSummary(results: readonly CommandResult[], totalMs: number): string {
  const width = Math.max(...results.map((result) => result.name.length));
  const lines = results.map(
    (result) =>
      `${STATUS_LABELS[result.status]}  ${result.name.padEnd(width)}  ${formatDuration(result.durationMs)}`,
  );
  return `\n${["gate summary", ...lines, verdict(results, totalMs)].join("\n")}\n`;
}
