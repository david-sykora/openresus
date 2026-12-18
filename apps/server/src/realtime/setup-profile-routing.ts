import { deviceCommandSchemaOf } from "@openresus/protocol";
import type {
  AckFailure,
  DeviceCommand,
  DeviceId,
  DeviceInstanceId,
  InstructorCommand,
  SessionId,
  SetupProfileId,
  SetupProfileSnapshot,
} from "@openresus/protocol";

import { resolveSetupProfile, valuesOf } from "../domain/setup-profiles/resolve-setup-profile.js";
import { DefaultSetupProfilesSchema } from "../storage/default-setup-profiles.js";
import { rejection } from "./ack.js";
import { emitDeviceCommandToInstance } from "./device-command-emit.js";

import type { DefaultSetupProfiles } from "../storage/default-setup-profiles.js";
import type { SessionDeviceRecord } from "../storage/session-device-types.js";
import type { GatewayContext } from "./gateway-context.js";
import type { JoinedDevice, SessionSocket } from "./socket-types.js";

const UNKNOWN_PROFILE = "This setup profile does not exist for the device";

function snapshotOf(
  context: GatewayContext,
  sessionId: SessionId,
  deviceId: DeviceId,
  profileId: SetupProfileId,
): SetupProfileSnapshot | undefined {
  const resolved = resolveSetupProfile(
    context.storage.setupProfiles,
    sessionId,
    deviceId,
    profileId,
  );
  if (resolved === undefined) {
    return undefined;
  }
  const values = valuesOf(resolved);
  return { profileId: values.profileId, profile: values.profile };
}

function applyCommand(
  deviceId: DeviceId,
  snapshot: SetupProfileSnapshot,
): DeviceCommand | undefined {
  const schema = deviceCommandSchemaOf(deviceId);
  if (schema === undefined) {
    return undefined;
  }
  const parsed = schema.safeParse({
    type: "applySetupProfile",
    profileId: snapshot.profileId,
    profile: snapshot.profile,
  });
  return parsed.success ? parsed.data : undefined;
}

/**
 * Refuses a setup-profile command when the named profile does not exist for the session and
 * model.
 * Unknown devices are refused earlier.
 *
 * @param context - The gateway.
 * @param sessionId - The instructor's session.
 * @param command - The validated command.
 * @returns `notFound` when the profile is missing, otherwise `undefined`.
 */
export function refuseSetupProfileCommand(
  context: GatewayContext,
  sessionId: SessionId,
  command: InstructorCommand,
): AckFailure | undefined {
  if (command.type === "setDeviceSetupProfile") {
    const device = context.storage.sessionDevices.findByInstance(
      sessionId,
      command.deviceInstanceId,
    );
    if (device === undefined) {
      return undefined;
    }
    return snapshotOf(context, sessionId, device.deviceId, command.profileId) === undefined
      ? rejection("notFound", UNKNOWN_PROFILE)
      : undefined;
  }
  if (command.type !== "setDefaultSetupProfile") {
    return undefined;
  }
  return snapshotOf(context, sessionId, command.deviceId, command.profileId) === undefined
    ? rejection("notFound", UNKNOWN_PROFILE)
    : undefined;
}

function withSessionDefault(
  current: DefaultSetupProfiles,
  deviceId: DeviceId,
  profileId: SetupProfileId,
): DefaultSetupProfiles {
  return DefaultSetupProfilesSchema.parse({ ...current, [deviceId]: profileId });
}

/**
 * Stores the snapshot of `setDeviceSetupProfile` or the session default of
 * `setDefaultSetupProfile`.
 *
 * @param context - The gateway.
 * @param sessionId - The instructor's session.
 * @param command - The accepted command.
 */
export function storeSetupProfileChange(
  context: GatewayContext,
  sessionId: SessionId,
  command: InstructorCommand,
): void {
  if (command.type === "setDeviceSetupProfile") {
    const device = context.storage.sessionDevices.findByInstance(
      sessionId,
      command.deviceInstanceId,
    );
    const snapshot =
      device === undefined
        ? undefined
        : snapshotOf(context, sessionId, device.deviceId, command.profileId);
    if (snapshot !== undefined) {
      context.storage.sessionDevices.setSetupProfile(sessionId, command.deviceInstanceId, snapshot);
    }
  } else if (command.type === "setDefaultSetupProfile") {
    const current = context.storage.sessions.findById(sessionId)?.defaultSetupProfiles ?? {};
    context.storage.sessions.setDefaultSetupProfiles(
      sessionId,
      withSessionDefault(current, command.deviceId, command.profileId),
    );
  }
}

/**
 * Sends `applySetupProfile` to the named instance after `setDeviceSetupProfile`.
 *
 * @param context - The gateway.
 * @param sessionId - The instructor's session.
 * @param command - The accepted command.
 */
export function routeSetupProfileCommand(
  context: GatewayContext,
  sessionId: SessionId,
  command: InstructorCommand,
): void {
  if (command.type !== "setDeviceSetupProfile") {
    return;
  }
  const device = context.storage.sessionDevices.findByInstance(sessionId, command.deviceInstanceId);
  if (device === undefined) {
    return;
  }
  if (device.setupProfile === null) {
    return;
  }
  const sent = applyCommand(device.deviceId, device.setupProfile);
  if (sent !== undefined) {
    emitDeviceCommandToInstance(context, sessionId, command.deviceInstanceId, sent);
  }
}

/**
 * When a joining instance has no profile of its own, stores the session default of its model.
 * The caller sends `applySetupProfile` after the join acknowledgement.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param deviceInstanceId - The joining instance.
 */
export function applySessionDefaultIfNeeded(
  context: GatewayContext,
  sessionId: SessionId,
  deviceInstanceId: DeviceInstanceId,
): void {
  const device = context.storage.sessionDevices.findByInstance(sessionId, deviceInstanceId);
  if (device === undefined) {
    return;
  }
  if (device.setupProfile !== null) {
    return;
  }
  const profileId =
    context.storage.sessions.findById(sessionId)?.defaultSetupProfiles[device.deviceId];
  if (profileId === undefined) {
    return;
  }
  const snapshot = snapshotOf(context, sessionId, device.deviceId, profileId);
  if (snapshot !== undefined) {
    context.storage.sessionDevices.setSetupProfile(sessionId, deviceInstanceId, snapshot);
  }
}

function replaySetupProfile(socket: SessionSocket, record: SessionDeviceRecord): void {
  if (record.setupProfile === null) {
    return;
  }
  const sent = applyCommand(record.deviceId, record.setupProfile);
  if (sent !== undefined) {
    socket.emit("device:command", sent);
  }
}

/**
 * Sends `applySetupProfile` to a joining device when its instance has a snapshot.
 *
 * @param context - The gateway.
 * @param socket - The joined device's socket.
 * @param device - What the server knows about that socket.
 */
export function replaySetupProfileIfAny(
  context: GatewayContext,
  socket: SessionSocket,
  device: JoinedDevice,
): void {
  const record = context.storage.sessionDevices.findByInstance(
    device.sessionId,
    device.deviceInstanceId,
  );
  if (record !== undefined) {
    replaySetupProfile(socket, record);
  }
}
