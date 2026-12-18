import { TRANSITION_HOLD_MS } from "@openresus/protocol";

import type { EngineState, EntryOfType, ScenarioEntry } from "./engine-types.js";
import type { ScenarioDefinition } from "./schema.js";

/** The scenario time of an entry on the base of the state. */
function timeOf(state: EngineState, entry: ScenarioEntry): number {
  return (state.startedAtMs ?? 0) + entry.payload.scenarioMs;
}

function withSuppressed(state: EngineState, index: number): readonly number[] {
  return state.suppressed.includes(index)
    ? state.suppressed
    : [...state.suppressed, index].sort((left, right) => left - right);
}

function enterPhase(
  definition: ScenarioDefinition,
  state: EngineState,
  entry: EntryOfType<"scenarioPhaseEntered">,
): EngineState {
  const phaseIndex = definition.phases.findIndex((phase) => phase.id === entry.payload.toPhaseId);
  if (phaseIndex === -1) {
    return state;
  }
  const at = timeOf(state, entry);
  return {
    ...state,
    status: state.status === "selected" ? "running" : state.status,
    phaseId: entry.payload.toPhaseId,
    phaseIndex,
    phaseEnteredAtMs: at,
    startedAtMs: entry.payload.cause === "start" ? (state.startedAtMs ?? at) : state.startedAtMs,
    pending: null,
    proposal: null,
    suppressed: [],
    vitalBreaches: {},
    overridden: false,
  };
}

function propose(
  state: EngineState,
  entry: EntryOfType<"scenarioTransitionProposed">,
): EngineState {
  const { transitionIndex, reason, source, mode } = entry.payload;
  return mode === "auto"
    ? {
        ...state,
        pending: {
          transitionIndex,
          reason,
          source,
          dueAtMs: timeOf(state, entry) + TRANSITION_HOLD_MS,
        },
        proposal: null,
      }
    : { ...state, pending: null, proposal: { transitionIndex, reason, source } };
}

function dismiss(
  state: EngineState,
  entry: EntryOfType<"scenarioTransitionDismissed">,
): EngineState {
  const { transitionIndex, cause } = entry.payload;
  return {
    ...state,
    pending: state.pending?.transitionIndex === transitionIndex ? null : state.pending,
    proposal: state.proposal?.transitionIndex === transitionIndex ? null : state.proposal,
    suppressed: cause === "replaced" ? state.suppressed : withSuppressed(state, transitionIndex),
  };
}

/** A pending transition becomes a proposal in `ask`, a proposal becomes pending in `auto` with a new hold. */
function changeMode(state: EngineState, entry: EntryOfType<"scenarioModeChanged">): EngineState {
  const { mode } = entry.payload;
  if (mode === "ask" && state.pending !== null) {
    const { transitionIndex, reason, source } = state.pending;
    return { ...state, mode, pending: null, proposal: { transitionIndex, reason, source } };
  }
  if (mode === "auto" && state.proposal !== null) {
    return {
      ...state,
      mode,
      proposal: null,
      pending: { ...state.proposal, dueAtMs: timeOf(state, entry) + TRANSITION_HOLD_MS },
    };
  }
  return { ...state, mode };
}

/**
 * Applies an entry of the engine to the state. This is the only place that changes the state of a
 * scenario: `step` produces entries and applies them here, and a replay applies the entries of the
 * run record here, so the live state and the replayed state cannot drift apart.
 *
 * @param definition - The scenario.
 * @param state - The state before the entry.
 * @param entry - A fact: something the engine decided and the record keeps.
 * @returns The state after the entry.
 */
export function applyEntry(
  definition: ScenarioDefinition,
  state: EngineState,
  entry: ScenarioEntry,
): EngineState {
  switch (entry.type) {
    case "scenarioPhaseEntered":
      return enterPhase(definition, state, entry);
    case "scenarioTransitionProposed":
      return propose(state, entry);
    case "scenarioTransitionDismissed":
      return dismiss(state, entry);
    case "scenarioModeChanged":
      return changeMode(state, entry);
    case "scenarioPatientOverridden":
      return { ...state, overridden: true };
    case "scenarioPatientReapplied":
      return { ...state, overridden: false };
    case "scenarioEnded":
      return {
        ...state,
        status: "ended",
        endCause: entry.payload.cause,
        pending: entry.payload.cause === "stopped" ? null : state.pending,
        proposal: entry.payload.cause === "stopped" ? null : state.proposal,
      };
    default: {
      const unexpected: never = entry;
      return unexpected;
    }
  }
}
