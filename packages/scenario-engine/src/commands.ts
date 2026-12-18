import type { ScenarioRefusalReason } from "@openresus/protocol";

import { currentPhase } from "./current-phase.js";
import { enterPhase, phaseEffects } from "./phase-entry.js";
import { record, refused, scenarioMsAt, unchanged } from "./step-result.js";
import { targetIndexOf } from "./transitions.js";

import type { CommandOfType, EngineState, ScenarioCommand, StepResult } from "./engine-types.js";
import type { ScenarioDefinition } from "./schema.js";

/**
 * Why a command cannot apply to the state at all: the scenario has ended (`scenarioEnded`) or has
 * not started (`wrongPhase`). `undefined` when it is running.
 */
function stateRefusal(state: EngineState): ScenarioRefusalReason | undefined {
  if (state.status === "ended") {
    return "scenarioEnded";
  }
  return state.status === "selected" ? "wrongPhase" : undefined;
}

function confirm(definition: ScenarioDefinition, state: EngineState, nowMs: number): StepResult {
  const { proposal } = state;
  if (proposal === null) {
    return refused(state, "notPending");
  }
  const target = targetIndexOf(definition, state, proposal.transitionIndex);
  return enterPhase(definition, unchanged(state), target, "confirmed", nowMs);
}

function reject(definition: ScenarioDefinition, state: EngineState, nowMs: number): StepResult {
  const open = state.pending ?? state.proposal;
  if (open === null) {
    return refused(state, "notPending");
  }
  return record(definition, unchanged(state), [
    {
      type: "scenarioTransitionDismissed",
      payload: {
        transitionIndex: open.transitionIndex,
        cause: state.pending === null ? "rejected" : "cancelled",
        scenarioMs: scenarioMsAt(state, nowMs),
      },
    },
  ]);
}

function fire(
  definition: ScenarioDefinition,
  state: EngineState,
  command: CommandOfType<"fireTransition">,
  nowMs: number,
): StepResult {
  const { transitionIndex } = command;
  if (currentPhase(definition, state).transitions.at(transitionIndex) === undefined) {
    return refused(state, "unknownTransition");
  }
  const open = state.pending ?? state.proposal;
  const replaced =
    open === null || open.transitionIndex === transitionIndex
      ? unchanged(state)
      : record(definition, unchanged(state), [
          {
            type: "scenarioTransitionDismissed",
            payload: {
              transitionIndex: open.transitionIndex,
              cause: "replaced",
              scenarioMs: scenarioMsAt(state, nowMs),
            },
          },
        ]);
  return enterPhase(
    definition,
    replaced,
    targetIndexOf(definition, state, transitionIndex),
    "forced",
    nowMs,
  );
}

function jump(
  definition: ScenarioDefinition,
  state: EngineState,
  command: CommandOfType<"goToPhase">,
  nowMs: number,
): StepResult {
  const target = definition.phases.findIndex((phase) => phase.id === command.phaseId);
  return target === -1
    ? refused(state, "unknownPhase")
    : enterPhase(definition, unchanged(state), target, "jump", nowMs);
}

function changeMode(
  definition: ScenarioDefinition,
  state: EngineState,
  command: CommandOfType<"setTransitionMode">,
  nowMs: number,
): StepResult {
  return command.mode === state.mode
    ? unchanged(state)
    : record(definition, unchanged(state), [
        {
          type: "scenarioModeChanged",
          payload: { mode: command.mode, scenarioMs: scenarioMsAt(state, nowMs) },
        },
      ]);
}

function reapply(definition: ScenarioDefinition, state: EngineState, nowMs: number): StepResult {
  return record(
    definition,
    unchanged(state),
    [{ type: "scenarioPatientReapplied", payload: { scenarioMs: scenarioMsAt(state, nowMs) } }],
    phaseEffects(currentPhase(definition, state)),
  );
}

function stop(definition: ScenarioDefinition, state: EngineState, nowMs: number): StepResult {
  return state.status === "ended" && state.endCause === "stopped"
    ? refused(state, "scenarioEnded")
    : record(definition, unchanged(state), [
        {
          type: "scenarioEnded",
          payload: { cause: "stopped", scenarioMs: scenarioMsAt(state, nowMs) },
        },
      ]);
}

/** The commands that need a running scenario. */
type RunningCommand = Exclude<ScenarioCommand, CommandOfType<"setTransitionMode" | "endScenario">>;

function runningCommand(
  definition: ScenarioDefinition,
  state: EngineState,
  command: RunningCommand,
  nowMs: number,
): StepResult {
  switch (command.type) {
    case "confirmTransition":
      return confirm(definition, state, nowMs);
    case "rejectTransition":
      return reject(definition, state, nowMs);
    case "fireTransition":
      return fire(definition, state, command, nowMs);
    case "goToPhase":
      return jump(definition, state, command, nowMs);
    case "setPatientFromPhase":
      return reapply(definition, state, nowMs);
    default: {
      const unexpected: never = command;
      return unexpected;
    }
  }
}

/**
 * Applies an instructor command of the scenario. A command that does not apply returns a
 * refusal with the reason of the table in `protocol.md` and an unchanged state.
 *
 * - `confirmTransition` fires the proposal (cause `confirmed`); `rejectTransition` drops the
 *   pending transition (`cancelled`) or the proposal (`rejected`) and suppresses it for the phase.
 * - `fireTransition` fires a listed transition at once (`forced`); another pending or proposed
 *   transition is dismissed as `replaced`. `goToPhase` enters any phase (`jump`), also an earlier
 *   one.
 * - `setTransitionMode` changes the mode (a pending transition becomes a proposal and the other
 *   way round, with a new hold); `endScenario` ends it (`stopped`) and also ends one that
 *   finished; `setPatientFromPhase` returns the patient commands of the phase again.
 *
 * @param definition - The scenario.
 * @param state - The state.
 * @param command - The command.
 * @param nowMs - Time of the command.
 * @returns The result.
 */
export function applyCommand(
  definition: ScenarioDefinition,
  state: EngineState,
  command: ScenarioCommand,
  nowMs: number,
): StepResult {
  if (command.type === "setTransitionMode") {
    return state.status === "ended"
      ? refused(state, "scenarioEnded")
      : changeMode(definition, state, command, nowMs);
  }
  if (command.type === "endScenario") {
    return stop(definition, state, nowMs);
  }
  const refusal = stateRefusal(state);
  return refusal === undefined
    ? runningCommand(definition, state, command, nowMs)
    : refused(state, refusal);
}
