import { deepFreeze } from "./deep-freeze.js";
import { issue } from "./issues.js";
import { ScenarioFileSchema } from "./schema.js";
import {
  deteriorationWithoutRecoveryIssues,
  shadowedTransitionIssues,
  unreachablePhaseIssues,
} from "./validate-graph.js";
import {
  duplicateIdIssues,
  taskCountIssues,
  transitionTargetIssues,
  unknownTaskIssues,
} from "./validate-ids.js";
import {
  emptyShockMatcherIssues,
  perKgIssues,
  perfusingPhaseVitalsIssues,
  unknownReferenceIssues,
} from "./validate-references.js";

import type { ScenarioIssue } from "./issues.js";
import type { ScenarioDefinition } from "./schema.js";
import type { ScenarioReferences } from "./validate-references.js";

/** The result of {@link validateScenario}. */
export interface ScenarioValidation {
  /** `true` when there is no error (warnings do not count). */
  readonly ok: boolean;
  /** The validated, defaulted and deep-frozen scenario; absent when there is an error. */
  readonly definition?: ScenarioDefinition;
  readonly errors: readonly ScenarioIssue[];
  readonly warnings: readonly ScenarioIssue[];
}

function semanticErrors(
  scenario: ScenarioDefinition,
  references: ScenarioReferences,
): readonly ScenarioIssue[] {
  return [
    ...unknownReferenceIssues(scenario, references),
    ...duplicateIdIssues(scenario),
    ...taskCountIssues(scenario),
    ...transitionTargetIssues(scenario),
    ...unknownTaskIssues(scenario),
    ...emptyShockMatcherIssues(scenario),
    ...perKgIssues(scenario.patient.weightKg, scenario),
  ];
}

/**
 * Validates a scenario file: the schema first, then the references to the patient model,
 * the ids, the transitions and the tasks. Warnings never stop a scenario. A pure function; the
 * returned definition is deep-frozen.
 *
 * @param input - The parsed file (for example from YAML), not yet trusted.
 * @param references - The rhythm ids and vital names that exist.
 * @returns The definition, or the errors; the warnings in both cases.
 */
export function validateScenario(
  input: unknown,
  references: ScenarioReferences,
): ScenarioValidation {
  const parsed = ScenarioFileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((zodIssue) =>
        issue(
          "schema",
          zodIssue.path.filter((key): key is string | number => typeof key !== "symbol"),
          {
            zodCode: zodIssue.code,
          },
        ),
      ),
      warnings: [],
    };
  }
  const scenario = parsed.data;
  const errors = semanticErrors(scenario, references);
  const warnings = [
    ...unreachablePhaseIssues(scenario),
    ...deteriorationWithoutRecoveryIssues(scenario),
    ...shadowedTransitionIssues(scenario),
    ...perfusingPhaseVitalsIssues(scenario, references),
  ];
  return errors.length > 0
    ? { ok: false, errors, warnings }
    : { ok: true, definition: deepFreeze(scenario), errors, warnings };
}
