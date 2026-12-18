import { ALLOWED_DEVICE_ACTIONS, SOCKET_EVENTS } from "@openresus/protocol";
import type {
  AckFailure,
  DeviceAction,
  DeviceStatusEnvelope,
  EventLogEntry,
  TimeSyncRequest,
} from "@openresus/protocol";

import { rejection } from "./ack.js";
import { emitDeviceStatus } from "./broadcast.js";
import { actionLimitViolation, entryLimitViolation } from "./device-action-limits.js";
import { endOverrideAfterDecision } from "./device-commands.js";
import { deviceActionEntry, rhythmAnalysedByDeviceEntry } from "./event-entry.js";
import { instructorCommandSpec } from "./instructor-commands.js";
import { instructorLocaleSpec } from "./instructor-locale.js";
import { consumeNibpFailure } from "./nibp-failure.js";
import { receive } from "./receive.js";
import { isLogFull, LOG_FULL, recordEntry } from "./record-entry.js";
import { consumeShockOutcome } from "./shock-outcome.js";

import type { AckReply, AckSuccessReply } from "./ack.js";
import type { EntryOrigin } from "./event-entry.js";
import type { GatewayContext } from "./gateway-context.js";
import type { ReceiveSpec } from "./receive.js";
import type { JoinedClient, JoinedDevice, SessionSocket } from "./socket-types.js";

const CLIENT_EVENTS = SOCKET_EVENTS.clientToServer;

/** Action types by device model; a map, so a device id is never used as a property name. */
const ALLOWED_ACTIONS_BY_DEVICE: ReadonlyMap<string, readonly string[]> = new Map(
  Object.entries(ALLOWED_DEVICE_ACTIONS),
);

const ACCEPTED: AckSuccessReply = { ok: true };

const selectDevice = (joined: JoinedClient): JoinedDevice | undefined =>
  joined.role === "device" ? joined : undefined;
const selectAnyRole = (joined: JoinedClient): JoinedClient => joined;

function mayDeviceSend(device: JoinedDevice, type: string): boolean {
  return ALLOWED_ACTIONS_BY_DEVICE.get(device.deviceId)?.includes(type) ?? false;
}

function deviceOrigin(device: JoinedDevice): EntryOrigin {
  return { sessionTimeMs: device.active.time.now(), deviceInstanceId: device.deviceInstanceId };
}

function timeSyncSpec(): ReceiveSpec<TimeSyncRequest, JoinedClient> {
  return {
    event: "time:sync",
    schema: CLIENT_EVENTS["time:sync"].payload,
    selectRole: selectAnyRole,
    handle: (joined, request) => ({
      ok: true,
      clientSentAt: request.clientSentAt,
      sessionTimeMs: joined.active.time.now(),
    }),
  };
}

function deviceActionSpec(context: GatewayContext): ReceiveSpec<DeviceAction, JoinedDevice> {
  return {
    event: "device:action",
    schema: CLIENT_EVENTS["device:action"].payload,
    selectRole: selectDevice,
    handle: (device, action): AckReply => {
      if (!mayDeviceSend(device, action.type)) {
        return rejection("unauthorized", "This action is not allowed for this device");
      }
      const outOfRange = actionLimitViolation(device.deviceId, action);
      if (outOfRange !== undefined) {
        return rejection("invalidPayload", outOfRange);
      }
      if (isLogFull(context, device.sessionId)) {
        return LOG_FULL;
      }
      const { deviceInstanceId, deviceId } = device;
      const { actions } = context.deviceState.forSession(device.sessionId);
      if (actions.hasApplied(deviceInstanceId, action.type, action.at)) {
        // A device sends an action again when it did not see the acknowledgement: it counts once.
        return ACCEPTED;
      }
      const origin = deviceOrigin(device);
      device.active.runtime.handleDeviceAction({ deviceInstanceId, deviceId }, action);
      const stored = recordEntry(context, device, deviceActionEntry(origin, action));
      actions.remember(deviceInstanceId, action.type, action.at);
      if (action.type === "analysisDecided") {
        endOverrideAfterDecision(context, device);
      } else if (action.type === "defibrillate") {
        consumeShockOutcome(context, device, stored);
      } else if (action.type === "nibpFailed") {
        consumeNibpFailure(context, device);
      }
      if (action.type === "analysisStarted" || action.type === "defibrillate") {
        // After the entries the shock itself causes, so the outcome entry still follows the shock.
        // The monitor analysed the rhythm or delivered a shock: the panel counts from here (RP-04).
        recordEntry(context, device, rhythmAnalysedByDeviceEntry(origin, deviceInstanceId));
      }
      return ACCEPTED;
    },
  };
}

/** Compares the model names as text: today there is one model, so the typed comparison would be constant. */
function isSameModel(reported: string, own: string): boolean {
  return reported === own;
}

function isOwnStatus(device: JoinedDevice, envelope: DeviceStatusEnvelope): boolean {
  return (
    envelope.deviceInstanceId === device.deviceInstanceId &&
    isSameModel(envelope.deviceId, device.deviceId)
  );
}

function deviceStatusSpec(
  context: GatewayContext,
): ReceiveSpec<DeviceStatusEnvelope, JoinedDevice> {
  return {
    event: "device:status",
    schema: CLIENT_EVENTS["device:status"].payload,
    selectRole: selectDevice,
    handle: (device, envelope): AckReply => {
      if (!isOwnStatus(device, envelope)) {
        return rejection("unauthorized", "A device may only report its own status");
      }
      context.deviceState.forSession(device.sessionId).statuses.keep(envelope);
      emitDeviceStatus(context, device.sessionId, envelope);
      return ACCEPTED;
    },
  };
}

function rejectForeignEntry(device: JoinedDevice, entry: EventLogEntry): AckFailure | undefined {
  if (entry.source !== "device") {
    return rejection("unauthorized", "A device may only log device events");
  }
  if (entry.deviceInstanceId !== undefined && entry.deviceInstanceId !== device.deviceInstanceId) {
    return rejection("unauthorized", "A device may only log its own events");
  }
  if (!mayDeviceSend(device, entry.type)) {
    return rejection("unauthorized", "This event type is not allowed for this device");
  }
  const outOfRange = entryLimitViolation(device.deviceId, entry);
  return outOfRange === undefined ? undefined : rejection("invalidPayload", outOfRange);
}

function deviceEventSpec(context: GatewayContext): ReceiveSpec<EventLogEntry, JoinedDevice> {
  return {
    event: "device:event",
    schema: CLIENT_EVENTS["device:event"].payload,
    selectRole: selectDevice,
    handle: (device, entry): AckReply => {
      const refusal = rejectForeignEntry(device, entry);
      if (refusal !== undefined) {
        return refusal;
      }
      if (isLogFull(context, device.sessionId)) {
        return LOG_FULL;
      }
      const { events } = context.deviceState.forSession(device.sessionId);
      if (events.hasLogged(device.deviceInstanceId, entry)) {
        // A device sends an entry again when it did not see the acknowledgement: it is logged once.
        return ACCEPTED;
      }
      // The server's session time and the sender's identity replace what the client wrote.
      const stamped = { ...entry, sessionTimeMs: device.active.time.now() };
      recordEntry(context, device, { ...stamped, deviceInstanceId: device.deviceInstanceId });
      events.remember(device.deviceInstanceId, entry);
      return ACCEPTED;
    },
  };
}

/**
 * Connects the six client events after `session:join` to the checks and
 * handlers: `time:sync`, `device:action`, `device:status`,
 * `device:event`, `instructor:command` and `instructor:locale`.
 *
 * @param context - The gateway.
 * @param socket - The socket to listen on.
 */
export function registerMessageHandlers(context: GatewayContext, socket: SessionSocket): void {
  socket.on("time:sync", (payload: unknown, ack?: unknown): void => {
    receive(context, socket, timeSyncSpec(), { payload, ack });
  });
  socket.on("device:action", (payload: unknown, ack?: unknown): void => {
    receive(context, socket, deviceActionSpec(context), { payload, ack });
  });
  socket.on("device:status", (payload: unknown, ack?: unknown): void => {
    receive(context, socket, deviceStatusSpec(context), { payload, ack });
  });
  socket.on("device:event", (payload: unknown, ack?: unknown): void => {
    receive(context, socket, deviceEventSpec(context), { payload, ack });
  });
  socket.on("instructor:command", (payload: unknown, ack?: unknown): void => {
    receive(context, socket, instructorCommandSpec(context), { payload, ack });
  });
  socket.on("instructor:locale", (payload: unknown, ack?: unknown): void => {
    receive(context, socket, instructorLocaleSpec(context, socket), { payload, ack });
  });
}
