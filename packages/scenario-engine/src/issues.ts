/** Problems that make a scenario unusable. */
export const SCENARIO_ERROR_CODES = [
  "schema",
  "unknownRhythm",
  "unknownVital",
  "duplicatePhaseId",
  "duplicateTaskId",
  "duplicateGroupId",
  "unknownPhase",
  "backwardTransition",
  "unknownTask",
  "unknownKeyTask",
  "perKgWithoutWeight",
  "emptyShockMatcher",
  "tooManyTasks",
] as const;

/** Problems that are reported but do not stop a scenario. */
export const SCENARIO_WARNING_CODES = [
  "deteriorationWithoutRecovery",
  "unreachablePhase",
  "shadowedTransition",
  "perfusingPhaseWithoutVitals",
] as const;

/** Every code the validator reports, errors first. */
export const SCENARIO_ISSUE_CODES = [...SCENARIO_ERROR_CODES, ...SCENARIO_WARNING_CODES] as const;

/** A code of an error. */
export type ScenarioErrorCode = (typeof SCENARIO_ERROR_CODES)[number];

/** A code of a warning. */
export type ScenarioWarningCode = (typeof SCENARIO_WARNING_CODES)[number];

/** A code the validator reports. */
export type ScenarioIssueCode = ScenarioErrorCode | ScenarioWarningCode;

/** The values of the parameters of an issue. */
export type IssueParamValue = string | number | boolean;

/**
 * One problem found in a scenario. It carries a code, the dotted path of the place
 * (`phases.1.transitions.0.to`) and parameters; it carries no text, so the editor or the build
 * output words it.
 */
export interface ScenarioIssue {
  readonly code: ScenarioIssueCode;
  readonly path: string;
  readonly params: Readonly<Record<string, IssueParamValue>>;
}

/**
 * Builds an issue.
 *
 * @param code - What is wrong.
 * @param path - Where, as a list of keys and indices.
 * @param params - The values the wording needs.
 * @returns The issue with the path joined by dots.
 */
export function issue(
  code: ScenarioIssueCode,
  path: readonly (string | number)[],
  params: Readonly<Record<string, IssueParamValue>> = {},
): ScenarioIssue {
  return { code, path: path.join("."), params };
}
