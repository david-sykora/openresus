import { NUMERIC_VITAL_SHAPE } from "@openresus/protocol";

import { planCatalogue } from "./plan.js";
import { planFormatPage } from "./scenario-format-page.js";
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
 * Plans the physiology catalogue, the built-in scenarios and the page of the scenario format. The
 * scenarios are checked against the rhythm ids of the catalogue, so they are only looked at when
 * the catalogue is valid; the page lists its rhythms.
 *
 * @param system - File system access.
 * @param format - Formatter for the generated source.
 * @param formatMarkdown - Formatter for the generated Markdown.
 * @returns The files to write, or the problems found.
 */
export async function planAll(
  system: SystemAccess,
  format: SourceFormatter,
  formatMarkdown: SourceFormatter,
): Promise<FullPlan> {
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
  const page = await planFormatPage(system, formatMarkdown, catalogue.rhythms);
  if (page.kind === "problems") {
    return page;
  }
  return {
    kind: "ready",
    files: [...catalogue.files, scenarios.file, page.file],
    rhythmCount: catalogue.rhythmCount,
    presetCount: catalogue.presetCount,
    scenarioCount: scenarios.scenarioCount,
    warnings: scenarios.warnings,
  };
}
