import { deviceCommandSchemaOf } from "@openresus/protocol";
import type { DeviceCommand, DeviceInstanceId, SessionId } from "@openresus/protocol";

import { deviceRoom } from "./broadcast.js";

import type { GatewayLogger } from "./gateway-context.js";

/** The device of the session a command is addressed to. */
interface CommandTarget {
  /** The device model, as the protocol's registries name it. */
  readonly deviceId: string;
  readonly deviceInstanceId: DeviceInstanceId;
}

/** A device of a session as the emitters read it from the storage. */
interface CommandRecord extends CommandTarget {
  /** When the device was removed; `null` while it is part of the session. */
  readonly removedAt: string | null;
}

/** Where a room's sockets are told a `device:command`. */
interface CommandRoom {
  /** Sends the command to every socket of the room. */
  emit(event: "device:command", command: DeviceCommand): unknown;
}

/** One socket the emitters tell a `device:command`. */
interface CommandSocket {
  /** Sends the command to the socket. */
  emit(event: "device:command", command: DeviceCommand): unknown;
}

/** The part of the namespace the emitters use. */
interface CommandNamespace {
  /** The sockets of one room. */
  to(room: string): CommandRoom;
}

/** The part of the device repository the emitters use. */
interface SessionDeviceLister {
  /** The devices of a session, also those that were removed. */
  listBySession(sessionId: SessionId): readonly CommandRecord[];
}

/** The part of the storage the emitters use. */
interface CommandEmitStorage {
  readonly sessionDevices: SessionDeviceLister;
}

/** The part of the gateway the emitters use; the gateway context satisfies it. */
export interface CommandEmitContext {
  readonly nsp: CommandNamespace;
  readonly storage: CommandEmitStorage;
  readonly logger: Pick<GatewayLogger, "debug">;
}

/**
 * Whether the device model accepts a command: the command passes the model's entry of
 * `DEVICE_COMMAND_SCHEMAS`. A model without an entry accepts none.
 *
 * @param deviceId - The device model.
 * @param command - The command the server would send.
 * @returns `true` when the model's schema accepts the command.
 */
export function acceptsDeviceCommand(deviceId: string, command: DeviceCommand): boolean {
  return deviceCommandSchemaOf(deviceId)?.safeParse(command).success === true;
}

/** Logs that a device was skipped, at debug level and without the payload (SE-08). */
function logSkipped(
  context: CommandEmitContext,
  target: CommandTarget,
  command: DeviceCommand,
): void {
  context.logger.debug(
    {
      event: "device:command",
      commandType: command.type,
      deviceId: target.deviceId,
      deviceInstanceId: target.deviceInstanceId,
    },
    "Skipped a device that does not accept the command",
  );
}

/**
 * Sends a `device:command` to the sockets of one device instance if its model accepts the
 * command; otherwise the device is skipped and the skip is logged.
 */
function emitIfAccepted(
  context: CommandEmitContext,
  sessionId: SessionId,
  target: CommandTarget,
  command: DeviceCommand,
): void {
  if (acceptsDeviceCommand(target.deviceId, command)) {
    context.nsp.to(deviceRoom(sessionId, target.deviceInstanceId)).emit("device:command", command);
  } else {
    logSkipped(context, target, command);
  }
}

/** The devices of the session that were not removed. */
function activeDevices(
  context: CommandEmitContext,
  sessionId: SessionId,
): readonly CommandTarget[] {
  return context.storage.sessionDevices
    .listBySession(sessionId)
    .filter((device) => device.removedAt === null);
}

/**
 * Sends `device:command` to the sockets of one device instance only, if the model of the instance
 * accepts the command. Otherwise the instance is skipped, the skip is logged at debug level and the
 * instructor sees no error.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param instanceId - The device instance the command is addressed to.
 * @param command - The command to send.
 */
export function emitDeviceCommandToInstance(
  context: CommandEmitContext,
  sessionId: SessionId,
  instanceId: DeviceInstanceId,
  command: DeviceCommand,
): void {
  const target = activeDevices(context, sessionId).find(
    (device) => device.deviceInstanceId === instanceId,
  );
  if (target !== undefined) {
    emitIfAccepted(context, sessionId, target, command);
  }
}

/**
 * Sends `device:command` to every device of the session whose model accepts the command, never to
 * an instructor. The other devices are skipped and the skip is logged at debug level.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param command - The command to send.
 */
export function emitDeviceCommandToDevices(
  context: CommandEmitContext,
  sessionId: SessionId,
  command: DeviceCommand,
): void {
  for (const target of activeDevices(context, sessionId)) {
    emitIfAccepted(context, sessionId, target, command);
  }
}

/**
 * Like {@link emitDeviceCommandToDevices}, except the sockets of one device instance, which get
 * nothing.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param exceptInstanceId - The device instance that gets nothing.
 * @param command - The command to send.
 */
export function emitDeviceCommandToOtherDevices(
  context: CommandEmitContext,
  sessionId: SessionId,
  exceptInstanceId: DeviceInstanceId,
  command: DeviceCommand,
): void {
  for (const target of activeDevices(context, sessionId)) {
    if (target.deviceInstanceId !== exceptInstanceId) {
      emitIfAccepted(context, sessionId, target, command);
    }
  }
}

/**
 * Sends a `device:command` to one socket of a device that has just joined, if the model of the
 * device accepts it; otherwise the command is skipped and the skip is logged.
 *
 * @param context - The gateway.
 * @param socket - The joined device's socket.
 * @param target - The device the socket belongs to.
 * @param command - The command to send.
 */
export function emitDeviceCommandToSocket(
  context: CommandEmitContext,
  socket: CommandSocket,
  target: CommandTarget,
  command: DeviceCommand,
): void {
  if (acceptsDeviceCommand(target.deviceId, command)) {
    socket.emit("device:command", command);
  } else {
    logSkipped(context, target, command);
  }
}
