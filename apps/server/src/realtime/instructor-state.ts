import { conditionsEnvelopeFromView } from "@openresus/protocol";
import type { DeviceConditionsEnvelope, DeviceInstanceId, SessionId } from "@openresus/protocol";

import { emitDeviceConditions } from "./broadcast.js";
import { trendsForClients } from "./client-time.js";

import type { SessionDeviceRecord } from "../storage/index.js";
import type { GatewayContext } from "./gateway-context.js";
import type { JoinedInstructor, SessionSocket } from "./socket-types.js";

/**
 * Builds the `device:conditions` envelope of a device of the session.
 *
 * @param context - The gateway.
 * @param device - The stored device.
 * @returns The conditions the instructor has set for it; empty conditions for a device the instructor never changed.
 */
function conditionsEnvelopeOf(
  context: GatewayContext,
  device: Pick<SessionDeviceRecord, "sessionId" | "deviceInstanceId" | "deviceId">,
): DeviceConditionsEnvelope {
  const { conditions } = context.deviceState.forSession(device.sessionId);
  return conditionsEnvelopeFromView(
    device.deviceInstanceId,
    device.deviceId,
    conditions.conditionsOf(device.deviceInstanceId),
  );
}

/**
 * Sends the instructors the conditions of one device. Does nothing for a device the
 * session does not have (or no longer has).
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param instanceId - The device instance whose conditions changed.
 */
export function emitConditionsOf(
  context: GatewayContext,
  sessionId: SessionId,
  instanceId: DeviceInstanceId,
): void {
  const device = context.storage.sessionDevices.findByInstance(sessionId, instanceId);
  if (device?.removedAt === null) {
    emitDeviceConditions(context, sessionId, conditionsEnvelopeOf(context, device));
  }
}

/**
 * Sends an instructor that has just joined what it needs to show the devices and the patient,
 * to its socket only, after the join acknowledgement and `session:state`, in this
 * order: the `scenario:progress` of the session's scenario if it has one, the kept
 * `device:status` of every device, the `device:conditions` of every device that was not removed,
 * `patient:trends` and `shock:state` (SO-04).
 *
 * @param context - The gateway.
 * @param socket - The joined instructor's socket.
 * @param instructor - What the server knows about that socket.
 */
export function replayInstructorState(
  context: GatewayContext,
  socket: SessionSocket,
  instructor: JoinedInstructor,
): void {
  const { sessionId } = instructor;
  const scenario = context.scenarios.find(sessionId);
  if (scenario !== undefined) {
    // Right after `session:state`: the whole view of the scenario in the language of this instructor.
    socket.emit(
      "scenario:progress",
      scenario.viewFor(context.presence.instructorLocale(sessionId, socket.id), socket.id),
    );
  }
  for (const status of context.deviceState.forSession(sessionId).statuses.list()) {
    socket.emit("device:status", status);
  }
  for (const device of context.storage.sessionDevices.listBySession(sessionId)) {
    socket.emit("device:conditions", conditionsEnvelopeOf(context, device));
  }
  socket.emit("patient:trends", {
    trends: [...trendsForClients(instructor.active.simulation, instructor.active.runtime.trends())],
  });
  socket.emit("shock:state", { nextOutcome: instructor.active.shockOutcome.next() });
}
