import type { LocalizedText } from "@openresus/protocol";
import type { ScenarioDefinition, ScenarioEntry } from "@openresus/scenario-engine";

/**
 * The title of a phase in every language the definition has it in.
 *
 * @param definition - The scenario.
 * @param phaseId - The phase.
 * @returns The title; `undefined` when the scenario has no such phase.
 */
export function phaseTitleOf(
  definition: ScenarioDefinition,
  phaseId: string,
): LocalizedText | undefined {
  return definition.phases.find((candidate) => candidate.id === phaseId)?.title;
}

/**
 * The title of the phase an entry of the engine leads to, for the run log: the phase that
 * was entered, or the target of the transition a proposal or a dismissal concerns.
 *
 * @param definition - The scenario.
 * @param currentPhaseId - The phase the scenario was in when the entry was produced.
 * @param entry - The entry of the engine.
 * @returns The title in every language; `undefined` for an entry that names no phase.
 */
export function titleOfEntry(
  definition: ScenarioDefinition,
  currentPhaseId: string,
  entry: ScenarioEntry,
): LocalizedText | undefined {
  if (entry.type === "scenarioPhaseEntered") {
    return phaseTitleOf(definition, entry.payload.toPhaseId);
  }
  if (entry.type === "scenarioTransitionProposed" || entry.type === "scenarioTransitionDismissed") {
    const phase = definition.phases.find((candidate) => candidate.id === currentPhaseId);
    const target = phase?.transitions.at(entry.payload.transitionIndex)?.to;
    return target === undefined ? undefined : phaseTitleOf(definition, target);
  }
  return undefined;
}
