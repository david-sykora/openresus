import { issue } from "./issues.js";

import type { ScenarioIssue } from "./issues.js";
import type { AutoMatcher, ScenarioDefinition } from "./schema.js";

/** What a scenario refers to outside itself. */
export interface ScenarioReferences {
  /** The ids of the rhythms of the patient model. */
  readonly rhythmIds: readonly string[];
  /** The names of the numeric vitals of the patient. */
  readonly vitalNames: readonly string[];
  /**
   * The ids of the rhythms with a pulse. Without them the validator does not look for phases with
   * a pulse that leave out vitals of their own.
   */
  readonly perfusingRhythmIds?: readonly string[];
}

/**
 * The vitals a phase with a pulse writes itself; whatever it leaves out comes from the rhythm
 * catalogue, which holds the values of a healthy adult.
 */
export const PERFUSING_PHASE_VITALS = ["spo2", "systolic", "diastolic", "rr", "etco2"] as const;

/** A matcher with the place it was found at. */
interface LocatedMatcher {
  readonly matcher: AutoMatcher;
  readonly path: readonly (string | number)[];
}

function matchersOf(scenario: ScenarioDefinition): readonly LocatedMatcher[] {
  const found: LocatedMatcher[] = [];
  scenario.phases.forEach((phase, phaseIndex) => {
    phase.tasks.forEach((task, taskIndex) => {
      if (task.auto !== undefined) {
        found.push({
          matcher: task.auto,
          path: ["phases", phaseIndex, "tasks", taskIndex, "auto"],
        });
      }
    });
    phase.transitions.forEach((transition, transitionIndex) => {
      if (transition.source === "monitor") {
        found.push({
          matcher: transition.condition,
          path: ["phases", phaseIndex, "transitions", transitionIndex, "condition"],
        });
      }
    });
  });
  scenario.extraTasks.forEach((group, groupIndex) => {
    group.tasks.forEach((task, taskIndex) => {
      if (task.auto !== undefined) {
        found.push({
          matcher: task.auto,
          path: ["extraTasks", groupIndex, "tasks", taskIndex, "auto"],
        });
      }
    });
  });
  return found;
}

/**
 * The errors of a shock matcher that names no energy and no `synchronized` (it would match every
 * shock, which is what an empty matcher means: the author forgot the condition).
 *
 * @param scenario - A scenario that passed the schema.
 * @returns One issue per empty shock matcher.
 */
export function emptyShockMatcherIssues(scenario: ScenarioDefinition): readonly ScenarioIssue[] {
  return matchersOf(scenario).flatMap(({ matcher, path }): readonly ScenarioIssue[] =>
    matcher.type === "defibrillate" &&
    matcher.minEnergyJ === undefined &&
    matcher.minEnergyJPerKg === undefined &&
    matcher.synchronized === undefined
      ? [issue("emptyShockMatcher", path)]
      : [],
  );
}

/**
 * The errors of a per-kilogram energy bound in a scenario whose patient has no weight. The weight
 * is required by the schema today, so this cannot happen for a parsed file; the check stays for
 * the day the weight becomes optional.
 *
 * @param weightKg - The weight of the patient; `undefined` when the scenario has none.
 * @param scenario - A scenario that passed the schema.
 * @returns One issue per per-kilogram matcher when there is no weight, else none.
 */
export function perKgIssues(
  weightKg: number | undefined,
  scenario: ScenarioDefinition,
): readonly ScenarioIssue[] {
  if (weightKg !== undefined) {
    return [];
  }
  return matchersOf(scenario).flatMap(({ matcher, path }): readonly ScenarioIssue[] =>
    matcher.type === "defibrillate" && matcher.minEnergyJPerKg !== undefined
      ? [issue("perKgWithoutWeight", [...path, "minEnergyJPerKg"])]
      : [],
  );
}

/**
 * The errors of a rhythm or a vital that the patient model does not know.
 *
 * @param scenario - A scenario that passed the schema.
 * @param references - The rhythm ids and vital names that exist.
 * @returns One issue per unknown rhythm or vital.
 */
export function unknownReferenceIssues(
  scenario: ScenarioDefinition,
  references: ScenarioReferences,
): readonly ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  scenario.phases.forEach((phase, phaseIndex) => {
    if (!references.rhythmIds.includes(phase.patient.rhythmId)) {
      issues.push(
        issue("unknownRhythm", ["phases", phaseIndex, "patient", "rhythmId"], {
          rhythmId: phase.patient.rhythmId,
        }),
      );
    }
    phase.transitions.forEach((transition, transitionIndex) => {
      if (
        transition.source === "patient" &&
        !references.vitalNames.includes(transition.condition.vital)
      ) {
        issues.push(
          issue(
            "unknownVital",
            ["phases", phaseIndex, "transitions", transitionIndex, "condition", "vital"],
            { vital: transition.condition.vital },
          ),
        );
      }
    });
  });
  return issues;
}

/**
 * The warnings of a phase whose rhythm has a pulse, that sets no `hemodynamics` and that leaves out
 * one of {@link PERFUSING_PHASE_VITALS}: the monitor would show the value of a healthy adult there.
 * A phase with `hemodynamics` has chosen the vitals of a preset for what it leaves out.
 *
 * @param scenario - A scenario that passed the schema.
 * @param references - The rhythms with a pulse; without them there is no warning.
 * @returns One issue per such phase, with the missing vitals separated by spaces.
 */
export function perfusingPhaseVitalsIssues(
  scenario: ScenarioDefinition,
  references: ScenarioReferences,
): readonly ScenarioIssue[] {
  const perfusing = references.perfusingRhythmIds ?? [];
  return scenario.phases.flatMap((phase, phaseIndex) => {
    if (!perfusing.includes(phase.patient.rhythmId) || phase.patient.hemodynamics !== undefined) {
      return [];
    }
    const set = new Map(Object.entries(phase.patient.vitals ?? {}));
    const missing = PERFUSING_PHASE_VITALS.filter((vital) => set.get(vital) === undefined);
    return missing.length === 0
      ? []
      : [
          issue("perfusingPhaseWithoutVitals", ["phases", phaseIndex, "patient"], {
            missing: missing.join(" "),
          }),
        ];
  });
}
