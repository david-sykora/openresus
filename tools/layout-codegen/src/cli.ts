import { LayoutCodegenError } from "./errors.js";
import { planDevices } from "./plan.js";

import type { SourceFormatter } from "./generate.js";
import type { DevicePlan, PlanReady } from "./plan.js";
import type { SystemAccess } from "./system.js";

/** Process exit codes: 0 = done or clean, 1 = problems found, 2 = usage or configuration error. */
export type ExitCode = 0 | 1 | 2;

/** Inputs of one run of the command. */
export interface CliInput {
  readonly args: readonly string[];
  readonly system: SystemAccess;
  /** Formats generated TypeScript source with the repository's Prettier options. */
  readonly format: SourceFormatter;
  readonly writeOut: (line: string) => void;
}

const USAGE = "Usage: layout-codegen gen|check";
const REGENERATE_HINT = "run `pnpm layout:gen`";

function ready(plans: readonly DevicePlan[]): readonly PlanReady[] {
  return plans.filter((plan): plan is PlanReady => plan.kind === "ready");
}

/** Prints what is wrong with the plans and returns the exit code, or undefined when all plans are ready. */
function reportPlanProblems(input: CliInput, plans: readonly DevicePlan[]): ExitCode | undefined {
  let count = 0;
  let configError = false;
  for (const plan of plans) {
    if (plan.kind === "config-error") {
      configError = true;
      count += 1;
      input.writeOut(`layout-codegen: ${plan.message}`);
    } else if (plan.kind === "problems") {
      for (const problem of plan.problems) {
        count += 1;
        input.writeOut(`layout-codegen: devices/${plan.device}: ${problem}`);
      }
    }
  }
  if (count === 0) {
    return undefined;
  }
  input.writeOut(`layout-codegen: ${String(count)} problem(s)`);
  return configError ? 2 : 1;
}

async function runGenerate(input: CliInput): Promise<ExitCode> {
  const plans = await planDevices(input.system, input.format);
  const failure = reportPlanProblems(input, plans);
  if (failure !== undefined) {
    return failure;
  }
  for (const plan of ready(plans)) {
    input.system.writeTextFile(plan.outputPath, plan.source);
    input.writeOut(
      `layout-codegen: wrote ${plan.outputPath} (${String(plan.elementCount)} element(s))`,
    );
  }
  return 0;
}

function staleProblem(input: CliInput, plan: PlanReady): string | undefined {
  const actual = input.system.readTextFile(plan.outputPath);
  if (actual === undefined) {
    return `${plan.outputPath}: missing; ${REGENERATE_HINT}`;
  }
  return actual === plan.source ? undefined : `${plan.outputPath}: stale; ${REGENERATE_HINT}`;
}

async function runCheck(input: CliInput): Promise<ExitCode> {
  const plans = await planDevices(input.system, input.format);
  const failure = reportPlanProblems(input, plans);
  if (failure !== undefined) {
    return failure;
  }
  const stale = ready(plans)
    .map((plan) => staleProblem(input, plan))
    .filter((problem): problem is string => problem !== undefined);
  for (const problem of stale) {
    input.writeOut(`layout-codegen: ${problem}`);
  }
  if (stale.length > 0) {
    input.writeOut(`layout-codegen: ${String(stale.length)} problem(s)`);
    return 1;
  }
  input.writeOut(`layout-codegen: clean (${String(plans.length)} device(s))`);
  return 0;
}

/**
 * Runs `gen` (writes the generated layout file of every device with a
 * `layout.config.json`) or `check` (fails when a generated file is stale or missing, or
 * a declared element cannot be measured) and returns the process exit code.
 */
export async function runCli(input: CliInput): Promise<ExitCode> {
  try {
    const [command, ...extra] = input.args;
    if (extra.length > 0 || (command !== "gen" && command !== "check")) {
      throw new LayoutCodegenError(USAGE);
    }
    return command === "gen" ? await runGenerate(input) : await runCheck(input);
  } catch (error: unknown) {
    // Usage and configuration problems are reported as a readable message with
    // exit code 2; anything else is a defect in the tool and is rethrown.
    if (error instanceof LayoutCodegenError) {
      input.writeOut(`layout-codegen: ${error.message}`);
      return 2;
    }
    throw error;
  }
}
