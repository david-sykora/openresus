import type { InstructorCommand, SessionId } from "@openresus/protocol";

import { emitDeviceCommandToInstance } from "./device-command-emit.js";
import { emitConditionsOf } from "./instructor-state.js";

import type { GatewayContext } from "./gateway-context.js";
import type { JoinedDevice } from "./socket-types.js";

/** The instructor commands that fail a NIBP measurement of one device. */
interface NibpFailureCommandTag {
  readonly type: "setNextNibpFailure" | "failNibpNow";
}

/** `setNextNibpFailure` or `failNibpNow`. */
export type NibpFailureCommand = Extract<InstructorCommand, NibpFailureCommandTag>;

/**
 * Tells whether an instructor command arms or triggers a NIBP failure.
 *
 * @param command - A validated command.
 * @returns `true` for `setNextNibpFailure` and `failNibpNow`.
 */
export function isNibpFailureCommand(command: InstructorCommand): command is NibpFailureCommand {
  return command.type === "setNextNibpFailure" || command.type === "failNibpNow";
}

/**
 * Routes an accepted NIBP failure command to the device it names, and only to it. The caller has
 * checked that the device is part of the session and has logged the command.
 *
 * - `setNextNibpFailure` keeps the kind in the conditions of that device (`null` clears it),
 *   sends the device command of the same name to that instance and tells the instructors the
 *   new conditions; a device that joins later gets it with its other conditions.
 * - `failNibpNow` sends the device command to that instance. Nothing is kept, and the server does not
 *   check whether the device is measuring: the device ignores the command when idle.
 *
 * @param context - The gateway.
 * @param sessionId - The instructor's session.
 * @param command - The accepted command.
 */
export function routeNibpFailureCommand(
  context: GatewayContext,
  sessionId: SessionId,
  command: NibpFailureCommand,
): void {
  if (command.type === "failNibpNow") {
    const { deviceInstanceId, kind } = command;
    emitDeviceCommandToInstance(context, sessionId, deviceInstanceId, {
      type: "failNibpNow",
      kind,
    });
    return;
  }
  const { deviceInstanceId, kind } = command;
  const { conditions } = context.deviceState.forSession(sessionId);
  conditions.setNextNibpFailure(deviceInstanceId, kind);
  emitDeviceCommandToInstance(context, sessionId, deviceInstanceId, {
    type: "setNextNibpFailure",
    kind,
  });
  emitConditionsOf(context, sessionId, deviceInstanceId);
}

/**
 * Clears the failure armed for a device when that device reports a failed measurement:
 * any `nibpFailed` does, also one caused by `failNibpNow`. The device clears its own copy, so it is
 * sent no command; the instructors are told the new conditions. Nothing happens for a device that
 * has no armed failure. `nibpMeasured` never calls this.
 *
 * @param context - The gateway.
 * @param device - The device that sent `nibpFailed`.
 */
export function consumeNibpFailure(context: GatewayContext, device: JoinedDevice): void {
  const { conditions } = context.deviceState.forSession(device.sessionId);
  if (conditions.conditionsOf(device.deviceInstanceId).nextNibpFailure === undefined) {
    return;
  }
  conditions.setNextNibpFailure(device.deviceInstanceId, null);
  emitConditionsOf(context, device.sessionId, device.deviceInstanceId);
}
