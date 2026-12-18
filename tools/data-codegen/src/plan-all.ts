import { NUMERIC_VITAL_SHAPE } from "@openresus/protocol";

import { planCatalogue } from "./plan.js";
import { planScenarios } from "./scenarios.js";

import type { SourceFormatter } from "./generate.js";
import type { GeneratedFile, PlanProblems } from "./plan.js";
import type { SystemAccess } from "./system.js";

/** Everything the command writes or checks, and what it found. */
export interface FullPlanReady {
  readonly kind: "ready";
  readonly files: readonly GeneratedFile[];
  readonly rhythmCount: number;
  readonly presetCount: number;
  readonly scenarioCount: number;
  /** One text per warning of the scenarios. */
  readonly warnings: readonly string[];
}

/** The plan of the whole command. */
export type FullPlan = FullPlanReady | PlanProblems;

/** The names of the numeric vitals a patient condition of a scenario can use. */
const VITAL_NAMES: readonly string[] = Object.keys(NUMERIC_VITAL_SHAPE);

/**
 * Plans the physiology catalogue and the built-in scenarios. The scenarios are checked against
 * the rhythm ids of the catalogue, so they are only looked at when the catalogue is valid.
 *
 * @param system - File system access.
 * @param format - Formatter for the generated source.
 * @returns The files to write, or the problems found.
 */
export async function planAll(system: SystemAccess, format: SourceFormatter): Promise<FullPlan> {
  const catalogue = await planCatalogue(system, format);
  if (catalogue.kind === "problems") {
    return catalogue;
  }
  const scenarios = await planScenarios(system, format, {
    rhythmIds: catalogue.rhythmIds,
    vitalNames: VITAL_NAMES,
    perfusingRhythmIds: catalogue.perfusingRhythmIds,
  });
  if (scenarios.kind === "problems") {
    return scenarios;
  }
  return {
    kind: "ready",
    files: [...catalogue.files, scenarios.file],
    rhythmCount: catalogue.rhythmCount,
    presetCount: catalogue.presetCount,
    scenarioCount: scenarios.scenarioCount,
    warnings: scenarios.warnings,
  };
}
