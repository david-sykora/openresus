import { currentPhase } from "./current-phase.js";

import type { EngineState, TickVitals } from "./engine-types.js";
import type { ScenarioDefinition } from "./schema.js";

/** The value of a vital; `undefined` when the tick has none (absent or `null`). */
function vitalValue(vitals: TickVitals, name: string): number | undefined {
  const value: unknown = Object.hasOwn(vitals, name) ? Reflect.get(vitals, name) : undefined;
  return typeof value === "number" ? value : undefined;
}

/**
 * Since when a vital has been beyond the bound of the transition at an index.
 *
 * @param state - The state.
 * @param index - Index of a `patient` transition of the current phase.
 * @returns The time the stretch began; `undefined` when the vital is not beyond its bound.
 */
export function breachSince(state: EngineState, index: number): number | undefined {
  return Object.entries(state.vitalBreaches).find(([key]) => key === String(index))?.[1];
}

/**
 * Tracks how long each vital has been beyond the bound of a `patient` transition of the current
 * phase. A vital that is back inside its bound, or has no value, ends the stretch.
 *
 * @param definition - The scenario.
 * @param state - The state.
 * @param vitals - The numeric vitals of the snapshot.
 * @param nowMs - Time of the tick.
 * @returns The state with the updated stretches.
 */
export function trackBreaches(
  definition: ScenarioDefinition,
  state: EngineState,
  vitals: TickVitals,
  nowMs: number,
): EngineState {
  const breaches = currentPhase(definition, state).transitions.flatMap(
    (transition, index): readonly (readonly [string, number])[] => {
      if (transition.source !== "patient") {
        return [];
      }
      const { vital, below, above } = transition.condition;
      const value = vitalValue(vitals, vital);
      const beyond =
        value !== undefined &&
        (below === undefined ? value > (above ?? Number.POSITIVE_INFINITY) : value < below);
      return beyond ? [[String(index), breachSince(state, index) ?? nowMs]] : [];
    },
  );
  return { ...state, vitalBreaches: Object.fromEntries(breaches) };
}
