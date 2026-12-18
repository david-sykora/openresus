import { batterySlotOfWell } from "@openresus/protocol";
import type {
  AckFailure,
  DeviceCommand,
  DeviceInstanceId,
  InstructorCommand,
  SessionId,
} from "@openresus/protocol";

import { rejection } from "./ack.js";
import { emitSessionState } from "./broadcast.js";
import {
  emitDeviceCommandToDevices,
  emitDeviceCommandToInstance,
  emitDeviceCommandToOtherDevices,
  emitDeviceCommandToSocket,
} from "./device-command-emit.js";
import { emitConditionsOf } from "./instructor-state.js";
import { isNibpFailureCommand, routeNibpFailureCommand } from "./nibp-failure.js";
import { routeSetupProfileCommand } from "./setup-profile-routing.js";

import type { GatewayContext } from "./gateway-context.js";
import type { JoinedDevice, SessionSocket } from "./socket-types.js";

/**
 * Checks that the device an instructor command names is a device of the session, before
 * the command changes anything. Only `setBattery`, `setAuxPower`, `setTherapyCable`,
 * `setNextNibpFailure`, `failNibpNow`, `setDeviceLabel`, `removeDevice` and `setDeviceSetupProfile` name one.
 *
 * @param context - The gateway.
 * @param sessionId - The instructor's session.
 * @param command - The validated command.
 * @returns `notFound` for a device instance the session has not seen or that was removed, otherwise `undefined`.
 */
export function refuseUnknownDevice(
  context: GatewayContext,
  sessionId: SessionId,
  command: InstructorCommand,
): AckFailure | undefined {
  if (
    command.type !== "setBattery" &&
    command.type !== "setAuxPower" &&
    command.type !== "setTherapyCable" &&
    command.type !== "setNextNibpFailure" &&
    command.type !== "failNibpNow" &&
    command.type !== "setDeviceLabel" &&
    command.type !== "removeDevice" &&
    command.type !== "setDeviceSetupProfile"
  ) {
    return undefined;
  }
  const known = context.storage.sessionDevices
    .listBySession(sessionId)
    .some((device) => device.deviceInstanceId === command.deviceInstanceId);
  return known ? undefined : rejection("notFound", "This device is not part of the session");
}

/**
 * Checks that the battery well a `setBattery` names exists on the model of the device, before the
 * command changes anything (CP-04). The device is known: `refuseUnknownDevice` ran first.
 *
 * @param context - The gateway.
 * @param sessionId - The instructor's session.
 * @param command - The validated command.
 * @returns `invalidPayload` when the model has fewer slots than the well number, otherwise `undefined`.
 */
export function refuseUnknownBatteryWell(
  context: GatewayContext,
  sessionId: SessionId,
  command: InstructorCommand,
): AckFailure | undefined {
  if (command.type !== "setBattery") {
    return undefined;
  }
  const slot = slotOfCommand(context, sessionId, command.deviceInstanceId, command.well);
  return slot === undefined
    ? rejection("invalidPayload", "This device has no battery slot with that number")
    : undefined;
}

/** The battery slot of the model of a device instance that a `well` number names; `undefined` when the model has fewer slots. */
function slotOfCommand(
  context: GatewayContext,
  sessionId: SessionId,
  deviceInstanceId: DeviceInstanceId,
  well: number,
): string | undefined {
  const device = context.storage.sessionDevices.findByInstance(sessionId, deviceInstanceId);
  return device === undefined ? undefined : batterySlotOfWell(device.deviceId, well);
}

/**
 * Keeps the effect of an accepted instructor command that concerns devices and sends it as
 * `device:command`: the three condition commands and the two NIBP failure commands to the named instance only, the override to every
 * device socket of the session. The instructors are told the new conditions (`device:conditions`)
 * and, for the override, the new `session:state`. Other commands do nothing here.
 *
 * @param context - The gateway.
 * @param sessionId - The instructor's session.
 * @param command - The accepted command.
 */
export function routeInstructorCommand(
  context: GatewayContext,
  sessionId: SessionId,
  command: InstructorCommand,
): void {
  const { conditions } = context.deviceState.forSession(sessionId);
  if (command.type === "setBattery") {
    const { deviceInstanceId, well, levelPercent } = command;
    const slot = slotOfCommand(context, sessionId, deviceInstanceId, well);
    if (slot !== undefined) {
      conditions.setBattery(deviceInstanceId, slot, levelPercent);
    }
    const sent: DeviceCommand = { type: "setBattery", well, levelPercent };
    emitDeviceCommandToInstance(context, sessionId, deviceInstanceId, sent);
    emitConditionsOf(context, sessionId, deviceInstanceId);
  } else if (command.type === "setAuxPower") {
    const { deviceInstanceId, on } = command;
    conditions.setAuxPower(deviceInstanceId, on);
    emitDeviceCommandToInstance(context, sessionId, deviceInstanceId, { type: "setAuxPower", on });
    emitConditionsOf(context, sessionId, deviceInstanceId);
  } else if (command.type === "setTherapyCable") {
    const { deviceInstanceId, connected } = command;
    conditions.setTherapyCable(deviceInstanceId, connected);
    const sent: DeviceCommand = { type: "setTherapyCable", connected };
    emitDeviceCommandToInstance(context, sessionId, deviceInstanceId, sent);
    emitConditionsOf(context, sessionId, deviceInstanceId);
  } else if (isNibpFailureCommand(command)) {
    routeNibpFailureCommand(context, sessionId, command);
  } else if (command.type === "setNextAnalysisOverride") {
    const { decision } = command;
    conditions.setPendingOverride(decision);
    emitDeviceCommandToDevices(context, sessionId, { type: "setNextAnalysisOverride", decision });
    emitSessionState(context, sessionId);
  } else {
    routeSetupProfileCommand(context, sessionId, command);
  }
}

/**
 * Sends a device that has just joined the conditions the instructor set for it and the
 * pending override, to its socket only. The caller has sent the join acknowledgement already.
 *
 * @param context - The gateway.
 * @param socket - The joined device's socket.
 * @param device - What the server knows about that socket.
 */
export function replayConditions(
  context: GatewayContext,
  socket: SessionSocket,
  device: JoinedDevice,
): void {
  const { conditions } = context.deviceState.forSession(device.sessionId);
  for (const command of conditions.replayFor(device.deviceInstanceId, device.deviceId)) {
    emitDeviceCommandToSocket(context, socket, device, command);
  }
}

/**
 * Ends the override of the next decision after a device has decided (the override applies to one
 * decision, L15-AED-045): the pending override goes back to `auto`, and when one was pending, the
 * other devices of the session are told `setNextAnalysisOverride` with `auto`, so none of them
 * keeps a forced decision. The device that decided clears its own override and gets nothing. The
 * session's sockets are told the override is `auto` again (`session:state`).
 *
 * @param context - The gateway.
 * @param device - The device that sent `analysisDecided`.
 */
export function endOverrideAfterDecision(context: GatewayContext, device: JoinedDevice): void {
  const { conditions } = context.deviceState.forSession(device.sessionId);
  if (conditions.pendingOverride() === "auto") {
    return;
  }
  conditions.setPendingOverride("auto");
  emitDeviceCommandToOtherDevices(context, device.sessionId, device.deviceInstanceId, {
    type: "setNextAnalysisOverride",
    decision: "auto",
  });
  emitSessionState(context, device.sessionId);
}
