import type { InstructorCommand, SessionTimeMs } from "@openresus/protocol";
import type { ScenarioCommand } from "@openresus/scenario-engine";

import { refusalAck } from "./scenario-refusal.js";
import { selectScenario } from "./scenario-select.js";

import type { AckReply, AckSuccessReply } from "../ack.js";
import type { GatewayContext } from "../gateway-context.js";
import type { RunCommand } from "../session-run.js";
import type { JoinedInstructor } from "../socket-types.js";

const ACCEPTED: AckSuccessReply = { ok: true };

/** The instructor commands that belong to the scenario. */
export type ScenarioCommandType = ScenarioCommand["type"] | "selectScenario";

interface ScenarioCommandTag {
  readonly type: ScenarioCommandType;
}

/** An instructor command that belongs to the scenario. */
export type ScenarioInstructorCommand = Extract<InstructorCommand, ScenarioCommandTag>;

const SCENARIO_COMMAND_TYPES: ReadonlySet<string> = new Set<ScenarioCommandType>([
  "selectScenario",
  "confirmTransition",
  "rejectTransition",
  "fireTransition",
  "goToPhase",
  "setTransitionMode",
  "endScenario",
  "setPatientFromPhase",
]);

/**
 * Tells whether an instructor command belongs to the scenario.
 *
 * @param command - A validated command.
 * @returns `true` for `selectScenario` and the seven commands of the engine.
 */
export function isScenarioCommand(
  command: InstructorCommand,
): command is ScenarioInstructorCommand {
  return SCENARIO_COMMAND_TYPES.has(command.type);
}

/**
 * Handles an instructor command of the scenario. The commands are not entries of
 * the run record: what they change is recorded by the entries of the engine.
 *
 * @param context - The gateway.
 * @param instructor - The sender.
 * @param command - A validated scenario command.
 * @returns The acknowledgement.
 */
export function handleScenarioCommand(
  context: GatewayContext,
  instructor: JoinedInstructor,
  command: ScenarioInstructorCommand,
): AckReply {
  if (command.type === "selectScenario") {
    return selectScenario(context, instructor, command.scenarioId);
  }
  const runtime = context.scenarios.find(instructor.sessionId);
  if (runtime === undefined) {
    return refusalAck("noScenario");
  }
  const refusal = runtime.command(command);
  return refusal === undefined ? ACCEPTED : refusalAck(refusal);
}

/**
 * What an accepted run command does to the scenario: `startRun` starts it, `endRun`
 * ends it with the cause `stopped` unless it has ended.
 *
 * @param context - The gateway.
 * @param instructor - The sender.
 * @param command - The accepted run command.
 * @param at - The session time of the command.
 */
export function followRunCommand(
  context: GatewayContext,
  instructor: JoinedInstructor,
  command: RunCommand,
  at: SessionTimeMs,
): void {
  const runtime = context.scenarios.find(instructor.sessionId);
  if (command.type === "startRun") {
    runtime?.start(instructor.active.simulation.fromSessionTime(at));
  } else if (command.type === "endRun") {
    runtime?.stop();
  }
}
