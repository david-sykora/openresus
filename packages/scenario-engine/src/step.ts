import type { Checklist } from "@openresus/protocol";
import type { CriterionEvaluation } from "@openresus/timeline";

import { applyEntry } from "./apply-entry.js";
import { trackBreaches } from "./breaches.js";
import { applyCommand } from "./commands.js";
import { enterPhase } from "./phase-entry.js";
import { manualPatientCommandOf, scenarioEntryOf } from "./recorded-entry.js";
import { record, scenarioMsAt, unchanged } from "./step-result.js";
import { evaluateTransitions } from "./transitions.js";

import type {
  CommandInput,
  EngineInput,
  EngineState,
  EntryInput,
  StartedInput,
  StepResult,
  TickInput,
} from "./engine-types.js";
import type { ScenarioDefinition } from "./schema.js";

/** The ids of the tasks that are met, among the criteria of the compiled checklist. */
function metTaskIds(
  checklist: Checklist,
  evaluations: readonly CriterionEvaluation[],
): ReadonlySet<string> {
  const known = new Set(checklist.items.map((item) => item.id));
  return new Set(
    evaluations
      .filter((evaluation) => evaluation.state === "met" && known.has(evaluation.criterionId))
      .map((evaluation) => evaluation.criterionId),
  );
}

function start(
  definition: ScenarioDefinition,
  state: EngineState,
  input: StartedInput,
): StepResult {
  return state.status === "selected"
    ? enterPhase(
        definition,
        unchanged({ ...state, startedAtMs: input.simulationMs }),
        0,
        "start",
        input.simulationMs,
      )
    : unchanged(state);
}

function tick(
  definition: ScenarioDefinition,
  checklist: Checklist,
  state: EngineState,
  input: TickInput,
): StepResult {
  if (state.status !== "running") {
    return unchanged(state);
  }
  const tracked = trackBreaches(definition, state, input.vitals, input.simulationMs);
  return evaluateTransitions(definition, unchanged(tracked), {
    nowMs: input.simulationMs,
    metTasks: metTaskIds(checklist, input.evaluations),
    item: undefined,
  });
}

function entryStep(
  definition: ScenarioDefinition,
  checklist: Checklist,
  state: EngineState,
  input: EntryInput,
): StepResult {
  const fact = scenarioEntryOf(input.item.entry);
  if (fact !== undefined) {
    // An entry of the engine itself comes from the run record (a replay): it is a fact, applied
    // without effects and without new entries.
    return unchanged(applyEntry(definition, state, fact));
  }
  if (state.status !== "running") {
    return unchanged(state);
  }
  const command = state.overridden ? undefined : manualPatientCommandOf(input.item.entry);
  const marked =
    command === undefined
      ? unchanged(state)
      : record(definition, unchanged(state), [
          {
            type: "scenarioPatientOverridden",
            payload: { command, scenarioMs: scenarioMsAt(state, input.simulationMs) },
          },
        ]);
  return evaluateTransitions(definition, marked, {
    nowMs: input.simulationMs,
    metTasks: metTaskIds(checklist, input.evaluations),
    item: input.item,
  });
}

function commandStep(
  definition: ScenarioDefinition,
  checklist: Checklist,
  state: EngineState,
  input: CommandInput,
): StepResult {
  const applied = applyCommand(definition, state, input.command, input.simulationMs);
  return applied.refusal !== undefined || applied.state.status !== "running"
    ? applied
    : evaluateTransitions(definition, applied, {
        nowMs: input.simulationMs,
        metTasks: metTaskIds(checklist, input.evaluations),
        item: undefined,
      });
}

/**
 * The scenario engine as a pure reducer (ADR 0014): from the scenario, its compiled
 * checklist, the state and one input, it returns the new state, the patient commands to apply
 * (`effects`) and the entries to append to the run record (`entries`). It reads no clock and no
 * random source, never mutates its arguments and never throws for valid inputs.
 *
 * - `started` enters the first phase (cause `start`).
 * - `tick` follows the vitals of the patient and the time, with the evaluation of the checklist.
 * - `entry` brings a new item of the run with the evaluation of the compiled checklist; a manual
 *   change of the patient marks the phase as overridden, and the monitor and task conditions are
 *   looked at. An entry of the engine itself (from a replay) is applied as a fact.
 * - `command` is an instructor command of the scenario, with the evaluation of the checklist.
 *
 * On every input while the scenario runs, the transitions are evaluated in the order of
 * `evaluateTransitions`.
 *
 * @param definition - The scenario.
 * @param checklist - The checklist the scenario compiles to; only its criteria count as tasks.
 * @param state - The state before the input.
 * @param input - The input.
 * @returns The new state, the effects, the entries and, for a command that does not apply, the refusal.
 */
export function step(
  definition: ScenarioDefinition,
  checklist: Checklist,
  state: EngineState,
  input: EngineInput,
): StepResult {
  switch (input.type) {
    case "started":
      return start(definition, state, input);
    case "tick":
      return tick(definition, checklist, state, input);
    case "entry":
      return entryStep(definition, checklist, state, input);
    case "command":
      return commandStep(definition, checklist, state, input);
    default: {
      const unexpected: never = input;
      return unexpected;
    }
  }
}
