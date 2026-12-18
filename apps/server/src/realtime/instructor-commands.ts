import { SOCKET_EVENTS } from "@openresus/protocol";
import type {
  AckFailure,
  DeviceInstanceId,
  InstructorCommand,
  SessionTimeMs,
} from "@openresus/protocol";

import { deviceRoom, emitDeviceRemoved, emitSessionState, emitTrends } from "./broadcast.js";
import { trendsForClients } from "./client-time.js";
import {
  refuseUnknownBatteryWell,
  refuseUnknownDevice,
  routeInstructorCommand,
} from "./device-commands.js";
import { instructorCommandEntry, rhythmAnalysedByInstructorEntry } from "./event-entry.js";
import { isLogFull, LOG_FULL, recordEntry } from "./record-entry.js";
import { isRunRecordCommand, refuseRunRecordCommand } from "./run-record-commands.js";
import {
  followRunCommand,
  handleScenarioCommand,
  isScenarioCommand,
} from "./scenario/scenario-commands.js";
import { endSession } from "./session-end.js";
import { isRunCommand } from "./session-run.js";
import { refuseSetupProfileCommand, storeSetupProfileChange } from "./setup-profile-routing.js";
import { armShockOutcome, isShockOutcomeCommand } from "./shock-outcome.js";

import type { AckReply, AckSuccessReply } from "./ack.js";
import type { GatewayContext } from "./gateway-context.js";
import type { AfterReply, ReceiveSpec } from "./receive.js";
import type { JoinedClient, JoinedInstructor } from "./socket-types.js";

const ACCEPTED: AckSuccessReply = { ok: true };

const selectInstructor = (joined: JoinedClient): JoinedInstructor | undefined =>
  joined.role === "instructor" ? joined : undefined;

/**
 * Refusals that depend on the session: a device it does not have, a battery well the model of the
 * device does not have, a monitor model that cannot change now, a run in the wrong phase, an entry
 * of the run record that names something the session does not have.
 */
function refuseCommand(
  context: GatewayContext,
  instructor: JoinedInstructor,
  command: InstructorCommand,
): AckFailure | undefined {
  const unknownDevice = refuseUnknownDevice(context, instructor.sessionId, command);
  if (unknownDevice !== undefined) {
    return unknownDevice;
  }
  const unknownWell = refuseUnknownBatteryWell(context, instructor.sessionId, command);
  if (unknownWell !== undefined) {
    return unknownWell;
  }
  const unknownProfile = refuseSetupProfileCommand(context, instructor.sessionId, command);
  if (unknownProfile !== undefined) {
    return unknownProfile;
  }
  if (isRunCommand(command)) {
    return instructor.active.run.refusalFor(command.type);
  }
  return isRunRecordCommand(command)
    ? refuseRunRecordCommand(context, instructor, command)
    : undefined;
}

/**
 * What is stored for an accepted device command, in the transaction of its log entry: the label,
 * or the removal. The caller has checked that the device is part of the session.
 */
function storeDeviceChange(
  context: GatewayContext,
  instructor: JoinedInstructor,
  command: InstructorCommand,
): void {
  const { sessionDevices } = context.storage;
  if (command.type === "setDeviceLabel") {
    sessionDevices.setLabel(instructor.sessionId, command.deviceInstanceId, command.label);
  } else if (command.type === "removeDevice") {
    sessionDevices.markRemoved(instructor.sessionId, command.deviceInstanceId);
  } else {
    storeSetupProfileChange(context, instructor.sessionId, command);
  }
}

/** Forgets a removed device's kept conditions and last status and closes its sockets after the answer. */
function dropDevice(
  context: GatewayContext,
  instructor: JoinedInstructor,
  deviceInstanceId: DeviceInstanceId,
  after: AfterReply,
): void {
  const { sessionId } = instructor;
  const { conditions, statuses } = context.deviceState.forSession(sessionId);
  conditions.drop(deviceInstanceId);
  statuses.drop(deviceInstanceId);
  after(() => {
    // The device is told first (the notice is queued before the close), so it does not take the
    // close for a lost connection. The sockets' disconnect handlers mark the device not connected
    // and send the state again.
    emitDeviceRemoved(context, sessionId, deviceInstanceId);
    context.nsp.in(deviceRoom(sessionId, deviceInstanceId)).disconnectSockets(true);
  });
}

/** The in-memory effect of an accepted command that changes what `session:state` carries. */
function changeSessionState(
  context: GatewayContext,
  instructor: JoinedInstructor,
  command: InstructorCommand,
  at: SessionTimeMs,
  after: AfterReply,
): void {
  if (isRunCommand(command)) {
    instructor.active.run.apply(command.type, at);
    if (command.type === "resumeRun" || command.type === "endRun") {
      // The pause that is over moves every converted time: publish the snapshot and the trends again.
      const { simulation, runtime } = instructor.active;
      runtime.republish();
      emitTrends(context, instructor.sessionId, trendsForClients(simulation, runtime.trends()));
    }
  } else if (command.type === "removeDevice") {
    dropDevice(context, instructor, command.deviceInstanceId, after);
  } else if (
    command.type !== "setDeviceLabel" &&
    command.type !== "setDeviceSetupProfile" &&
    command.type !== "setDefaultSetupProfile"
  ) {
    return;
  }
  emitSessionState(context, instructor.sessionId);
}

/** How `instructor:command` is handled. */
export function instructorCommandSpec(
  context: GatewayContext,
): ReceiveSpec<InstructorCommand, JoinedInstructor> {
  return {
    event: "instructor:command",
    schema: SOCKET_EVENTS.clientToServer["instructor:command"].payload,
    selectRole: selectInstructor,
    handle: (instructor, command, after): AckReply => {
      if (command.type !== "endSession" && isLogFull(context, instructor.sessionId)) {
        // Every other command logs an entry; ending the session must stay possible.
        return LOG_FULL;
      }
      if (isScenarioCommand(command)) {
        // The scenario commands are no entries of the run record; the entries of the engine are.
        return handleScenarioCommand(context, instructor, command);
      }
      const refusal = refuseCommand(context, instructor, command);
      if (refusal !== undefined) {
        return refusal;
      }
      const at = instructor.active.time.now();
      const result = instructor.active.runtime.handleInstructorCommand(command);
      if (!result.ok) {
        // A refused command changes nothing and is neither logged nor counted as activity.
        return result;
      }
      const entry = instructorCommandEntry({ sessionTimeMs: at }, command);
      recordEntry(context, instructor, entry, () => {
        storeDeviceChange(context, instructor, command);
      });
      if (command.type === "restartCycle") {
        // A new cycle starts with the analysis of the rhythm (RP-04); the entry above stays for compatibility.
        recordEntry(context, instructor, rhythmAnalysedByInstructorEntry({ sessionTimeMs: at }));
      }
      routeInstructorCommand(context, instructor.sessionId, command);
      if (isShockOutcomeCommand(command)) {
        armShockOutcome(context, instructor, command);
      }
      changeSessionState(context, instructor, command, at, after);
      if (isRunCommand(command)) {
        followRunCommand(context, instructor, command, at);
      }
      if (command.type === "endSession") {
        // Same path as the expiry job, but only after the instructor has its answer.
        context.storage.sessions.updateStatus(instructor.sessionId, "ended");
        after(() => {
          endSession(context, instructor.sessionId);
        });
      }
      return ACCEPTED;
    },
  };
}
