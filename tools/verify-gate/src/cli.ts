import { EXIT_USAGE, runCheck } from "./check.js";
import { runGate } from "./gate.js";

import type { CheckDeps } from "./check.js";
import type { GateDeps } from "./gate.js";

/** Parsed command line. */
export type GateCommandLine = RunLine | CheckLine | UsageLine;

/** `run`: the gate. */
export interface RunLine {
  readonly kind: "run";
}

/** `check`: the stamp check with the paths allowed to differ. */
export interface CheckLine {
  readonly kind: "check";
  readonly allowDocs: readonly string[];
}

/** A command line that could not be understood. */
export interface UsageLine {
  readonly kind: "usage";
  readonly message: string;
}

const ALLOW_DOCS = "--allow-docs";

/** Usage text. */
export const USAGE = `usage: verify-gate run | check [--allow-docs <path>...]\n`;

/**
 * Parses what follows the tool name: `run`, or `check` with optional `--allow-docs` and its paths.
 * A bare `--` (added by some package manager versions) is ignored.
 */
export function parseCommandLine(args: readonly string[]): GateCommandLine {
  const [command, ...rest] = args.filter((argument) => argument !== "--");
  if (command === "run") {
    return rest.length === 0
      ? { kind: "run" }
      : { kind: "usage", message: "run takes no arguments" };
  }
  if (command !== "check") {
    return { kind: "usage", message: "expected run or check" };
  }
  if (rest.length === 0) {
    return { kind: "check", allowDocs: [] };
  }
  const [flag, ...paths] = rest;
  if (flag !== ALLOW_DOCS || paths.length === 0) {
    return {
      kind: "usage",
      message: `check takes only ${ALLOW_DOCS} followed by one or more paths`,
    };
  }
  if (paths.some((path) => path.startsWith("-"))) {
    return { kind: "usage", message: `${ALLOW_DOCS} paths must not start with "-"` };
  }
  return { kind: "check", allowDocs: paths };
}

/** What the command line edge provides. */
export interface GateCliContext {
  readonly gate: GateDeps;
  readonly check: CheckDeps;
}

/** Entry point of the tool; returns the process exit code. */
export async function gateMain(args: readonly string[], context: GateCliContext): Promise<number> {
  const parsed = parseCommandLine(args);
  switch (parsed.kind) {
    case "run":
      return runGate(context.gate);
    case "check":
      return runCheck(parsed.allowDocs, context.check);
    case "usage":
      context.check.writeError(`${parsed.message}\n${USAGE}`);
      return EXIT_USAGE;
  }
}
