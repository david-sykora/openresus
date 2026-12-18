import type { Checklist } from "@openresus/protocol";
import type { TimelineItem } from "@openresus/timeline";

import { initialState } from "./initial-state.js";
import { scenarioEntryOf } from "./recorded-entry.js";
import { step } from "./step.js";

import type { EngineState } from "./engine-types.js";
import type { ScenarioDefinition } from "./schema.js";

function bySeq(left: TimelineItem, right: TimelineItem): number {
  return left.seq - right.seq;
}

/** The state with its times moved from the scenario base to the base of the caller. */
function shifted(state: EngineState, offsetMs: number): EngineState {
  return state.startedAtMs === null
    ? state
    : {
        ...state,
        startedAtMs: state.startedAtMs + offsetMs,
        phaseEnteredAtMs: state.phaseEnteredAtMs + offsetMs,
        pending:
          state.pending === null
            ? null
            : { ...state.pending, dueAtMs: state.pending.dueAtMs + offsetMs },
      };
}

/**
 * Rebuilds the state of a scenario from the run record (ADR 0014): the items are folded in
 * `seq` order through `step`. Only the entries of the engine count, and they are facts: a phase
 * change is never decided again, and the pending transition, the proposal, the suppressed
 * transitions, the mode and the manual change come from their entries. The effects are
 * discarded. A `scenarioSelected` item of this scenario starts the fold again, one of another
 * scenario switches it off until this one is selected again.
 *
 * The record holds scenario times (`scenarioMs`, counted from the start), so the replayed state is
 * on the base of the caller only when it says where its base is: `startSimulationMs` is the time
 * of the start on that base (the `simulationMs` it gave to `started`), and the start, the
 * entry of the phase and the due time of a pending transition are moved by it. `vitalBreaches` is
 * empty, as the record holds no ticks.
 *
 * @param definition - The scenario.
 * @param checklist - The checklist it compiles to.
 * @param items - The timeline of the run from `foldTimeline`, in any order.
 * @param startSimulationMs - The time of the start of the scenario on the base the caller uses for
 *   its inputs (0 when it counts from the start).
 * @returns The state after the last item.
 */
export function replay(
  definition: ScenarioDefinition,
  checklist: Checklist,
  items: readonly TimelineItem[],
  startSimulationMs = 0,
): EngineState {
  let state = initialState(definition);
  let active = true;
  for (const item of [...items].sort(bySeq)) {
    const { entry } = item;
    if (entry.type === "scenarioSelected") {
      active = entry.payload.scenarioId === definition.id;
      state = active ? initialState(definition) : state;
    } else if (active && scenarioEntryOf(entry) !== undefined) {
      state = step(definition, checklist, state, {
        type: "entry",
        item,
        evaluations: [],
        simulationMs: 0,
      }).state;
    }
  }
  return startSimulationMs === 0 ? state : shifted(state, startSimulationMs);
}
