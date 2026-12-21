import { DataCodegenError } from "./errors.js";
import { planAll } from "./plan-all.js";

import type { SourceFormatter } from "./generate.js";
import type { FullPlanReady } from "./plan-all.js";
import type { GeneratedFile, PlanProblems } from "./plan.js";
import type { SystemAccess } from "./system.js";

/** Process exit codes: 0 = done or clean, 1 = problems found, 2 = usage error. */
export type ExitCode = 0 | 1 | 2;

/** Inputs of one run of the command. */
export interface CliInput {
  readonly args: readonly string[];
  readonly system: SystemAccess;
  /** Formats generated TypeScript source with the repository's Prettier options. */
  readonly format: SourceFormatter;
  /** Formats generated Markdown with the repository's Prettier options. */
  readonly formatMarkdown: SourceFormatter;
  readonly writeOut: (line: string) => void;
}

const USAGE = "Usage: data-codegen gen|check";
const REGENERATE_HINT = "run `pnpm data:gen`";

function reportProblems(input: CliInput, plan: PlanProblems): ExitCode {
  for (const problem of plan.problems) {
    input.writeOut(`data-codegen: ${problem}`);
  }
  input.writeOut(`data-codegen: ${String(plan.problems.length)} problem(s)`);
  return 1;
}

function reportWarnings(input: CliInput, plan: FullPlanReady): void {
  for (const warning of plan.warnings) {
    input.writeOut(`data-codegen: warning: ${warning}`);
  }
}

function runGenerate(input: CliInput, plan: FullPlanReady): ExitCode {
  reportWarnings(input, plan);
  for (const file of plan.files) {
    input.system.writeTextFile(file.path, file.source);
    input.writeOut(`data-codegen: wrote ${file.path}`);
  }
  return 0;
}

function staleProblem(input: CliInput, file: GeneratedFile): string | undefined {
  const actual = input.system.readTextFile(file.path);
  if (actual === undefined) {
    return `${file.path}: missing; ${REGENERATE_HINT}`;
  }
  return actual === file.source ? undefined : `${file.path}: stale; ${REGENERATE_HINT}`;
}

function runCheck(input: CliInput, plan: FullPlanReady): ExitCode {
  reportWarnings(input, plan);
  const stale = plan.files
    .map((file) => staleProblem(input, file))
    .filter((problem): problem is string => problem !== undefined);
  if (stale.length > 0) {
    return reportProblems(input, { kind: "problems", problems: stale });
  }
  input.writeOut(
    `data-codegen: clean (${String(plan.rhythmCount)} rhythm(s), ${String(plan.presetCount)} preset(s), ${String(plan.scenarioCount)} scenario(s))`,
  );
  return 0;
}

/**
 * Runs `gen` (validates the YAML data of the catalogue and the scenarios and writes the generated modules) or
 * `check` (fails when a generated module is stale or missing, or the data is
 * invalid) and returns the process exit code.
 */
export async function runCli(input: CliInput): Promise<ExitCode> {
  try {
    const [command, ...extra] = input.args;
    if (extra.length > 0 || (command !== "gen" && command !== "check")) {
      throw new DataCodegenError(USAGE);
    }
    const plan = await planAll(input.system, input.format, input.formatMarkdown);
    if (plan.kind === "problems") {
      return reportProblems(input, plan);
    }
    return command === "gen" ? runGenerate(input, plan) : runCheck(input, plan);
  } catch (error: unknown) {
    // Usage problems are reported as a readable message with exit code 2;
    // anything else is a defect in the tool and is rethrown.
    if (error instanceof DataCodegenError) {
      input.writeOut(`data-codegen: ${error.message}`);
      return 2;
    }
    throw error;
  }
}
