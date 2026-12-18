import type { PhaseEntryCause } from "@openresus/protocol";

import { currentPhase } from "./current-phase.js";
import { record, scenarioMsAt } from "./step-result.js";

import type { EngineState, ScenarioEffect, ScenarioEntry, StepResult } from "./engine-types.js";
import type { ScenarioDefinition, ScenarioPhase } from "./schema.js";

/**
 * The patient commands of a phase, in the order the server applies them: the rhythm (with its
 * rate), then the hemodynamic state, then the vitals the phase sets, then the vitals while pacing
 * captures (`setPacingResponse` with `pacedVitals`). `setHemodynamics` moves every vital of its
 * preset except the heart rate, so the explicit vitals come after it and win; the vitals the phase
 * does not set keep the values of the preset (SC-OQ-39). Only the fields the phase sets are
 * present, and every change is immediate (no trend). The paced vitals stay for later phases that
 * set none.
 *
 * @param phase - A phase.
 * @returns The effects.
 */
export function phaseEffects(phase: ScenarioPhase): readonly ScenarioEffect[] {
  const { rhythmId, rateBpm, vitals, hemodynamics, pacedVitals } = phase.patient;
  return [
    { type: "setRhythm", rhythmId, ...(rateBpm === undefined ? {} : { rateBpm }) },
    ...(hemodynamics === undefined
      ? []
      : [
          {
            type: "setHemodynamics",
            value: hemodynamics,
            transitionMs: 0,
          } satisfies ScenarioEffect,
        ]),
    ...(vitals === undefined || Object.keys(vitals).length === 0
      ? []
      : [{ type: "setVitals", vitals, transitionMs: 0 } satisfies ScenarioEffect]),
    ...(pacedVitals === undefined
      ? []
      : [{ type: "setPacingResponse", pacedVitals } satisfies ScenarioEffect]),
  ];
}

/**
 * Enters a phase: the entry `scenarioPhaseEntered` (which clears the pending transition, the
 * proposal, the suppressed transitions and the manual change of the patient), the effects of the
 * phase, and, when the phase has no transition, the entry `scenarioEnded` with the cause
 * `finished` (the card still shows the phase; ending the scenario hides it).
 *
 * @param definition - The scenario.
 * @param from - What has been decided so far.
 * @param targetIndex - The index of the phase to enter.
 * @param cause - Why it is entered.
 * @param nowMs - Time of the input.
 * @returns The result; unchanged when the scenario has no such phase.
 */
export function enterPhase(
  definition: ScenarioDefinition,
  from: StepResult,
  targetIndex: number,
  cause: PhaseEntryCause,
  nowMs: number,
): StepResult {
  const target = definition.phases.at(targetIndex);
  if (target === undefined) {
    return from;
  }
  const state: EngineState = from.state;
  const scenarioMs = scenarioMsAt(state, nowMs);
  const entered: ScenarioEntry = {
    type: "scenarioPhaseEntered",
    payload: {
      fromPhaseId: cause === "start" ? null : currentPhase(definition, state).id,
      toPhaseId: target.id,
      cause,
      scenarioMs,
    },
  };
  const ended: readonly ScenarioEntry[] =
    target.transitions.length === 0
      ? [{ type: "scenarioEnded", payload: { cause: "finished", scenarioMs } }]
      : [];
  return record(definition, from, [entered, ...ended], phaseEffects(target));
}
