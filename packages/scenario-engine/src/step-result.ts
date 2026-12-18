import type { ScenarioRefusalReason } from "@openresus/protocol";

import { applyEntry } from "./apply-entry.js";

import type { EngineState, ScenarioEffect, ScenarioEntry, StepResult } from "./engine-types.js";
import type { ScenarioDefinition } from "./schema.js";

/**
 * A result that changes nothing.
 *
 * @param state - The state, returned as it is.
 * @returns No effects, no entries.
 */
export function unchanged(state: EngineState): StepResult {
  return { state, effects: [], entries: [] };
}

/**
 * A command that does not apply: the state is unchanged and the reason is named.
 *
 * @param state - The state, returned as it is.
 * @param refusal - Why the command was refused.
 * @returns The result with the refusal.
 */
export function refused(state: EngineState, refusal: ScenarioRefusalReason): StepResult {
  return { state, effects: [], entries: [], refusal };
}

/**
 * Adds entries (and the effects that go with them) to a result and applies the entries to its
 * state, in order.
 *
 * @param definition - The scenario.
 * @param result - What has been decided so far.
 * @param entries - The new entries.
 * @param effects - The patient commands that go with them.
 * @returns The result with the new state.
 */
export function record(
  definition: ScenarioDefinition,
  result: StepResult,
  entries: readonly ScenarioEntry[],
  effects: readonly ScenarioEffect[] = [],
): StepResult {
  return {
    state: entries.reduce((state, entry) => applyEntry(definition, state, entry), result.state),
    effects: [...result.effects, ...effects],
    entries: [...result.entries, ...entries],
  };
}

/**
 * The scenario time of a moment on the base of the state: the time since the start, never
 * negative, in whole milliseconds. It is 0 before the scenario starts.
 *
 * @param state - The state.
 * @param nowMs - The time of the input.
 * @returns The `scenarioMs` of an entry written now.
 */
export function scenarioMsAt(state: EngineState, nowMs: number): number {
  return Math.max(0, Math.floor(nowMs - (state.startedAtMs ?? nowMs)));
}
