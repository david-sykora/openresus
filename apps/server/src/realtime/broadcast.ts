import type {
  DeviceConditionsEnvelope,
  DeviceInstanceId,
  DeviceStatusEnvelope,
  EventLogEntry,
  PatientSnapshot,
  PatientTrend,
  ScenarioProgress,
  SessionId,
  SessionState,
  ShockState,
  TextLocale,
} from "@openresus/protocol";

import { PREPARATION_RUN } from "./session-run.js";

import type { SessionRecord } from "../storage/session-record.js";
import type { GatewayContext } from "./gateway-context.js";

/**
 * Room of every socket of a session (devices and instructors).
 *
 * @param sessionId - The session.
 * @returns The room name.
 */
export function sessionRoom(sessionId: SessionId): string {
  return `session:${sessionId}`;
}

/**
 * Room of the instructor sockets of a session: the audience of `device:status` and `event:logged`.
 *
 * @param sessionId - The session.
 * @returns The room name.
 */
export function instructorRoom(sessionId: SessionId): string {
  return `session:${sessionId}:instructors`;
}

/**
 * Room of the instructor sockets of a session that see the scenario in one language: the audience
 * of `scenario:progress` in that language.
 *
 * @param sessionId - The session.
 * @param locale - The language.
 * @returns The room name.
 */
export function instructorLocaleRoom(sessionId: SessionId, locale: TextLocale): string {
  return `session:${sessionId}:instructors:${locale}`;
}

/**
 * Room of the device sockets of a session: the audience of the `device:command` that concerns every device.
 *
 * @param sessionId - The session.
 * @returns The room name.
 */
export function devicesRoom(sessionId: SessionId): string {
  return `session:${sessionId}:devices`;
}

/**
 * Room of the sockets of one device instance: the audience of a `device:command` addressed to it.
 *
 * @param sessionId - The session.
 * @param instanceId - The device instance.
 * @returns The room name.
 */
export function deviceRoom(sessionId: SessionId, instanceId: DeviceInstanceId): string {
  return `session:${sessionId}:device:${instanceId}`;
}

/** The fields of `session:state` that come from the stored session; an unknown session counts as ended. */
type StoredStateFields = Pick<SessionState, "status" | "defaultSetupProfiles">;

function storedFieldsOf(session: SessionRecord | undefined): StoredStateFields {
  return {
    status: session?.status ?? "ended",
    defaultSetupProfiles: session?.defaultSetupProfiles ?? {},
  };
}

/**
 * Describes a session as `session:state` carries it: the stored status (an
 * unknown session counts as ended, because only a purge removes one), the run
 * (`preparation` for a session without a runtime), every device that was not
 * removed with its label and whether a socket of it is connected now, the
 * pending override of the next shock advisory decision, the selected
 * checklist (`null` for a session without a runtime or without a selection). The session has no
 * monitor model (ADR 0028).
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @returns The state.
 */
export function buildSessionState(context: GatewayContext, sessionId: SessionId): SessionState {
  const devices = context.storage.sessionDevices.listBySession(sessionId).map((device) => ({
    deviceInstanceId: device.deviceInstanceId,
    deviceId: device.deviceId,
    connected: context.presence.isDeviceConnected(sessionId, device.deviceInstanceId),
    label: device.label,
    setupProfileId: device.setupProfile?.profileId ?? null,
  }));
  return {
    ...storedFieldsOf(context.storage.sessions.findById(sessionId)),
    run: context.registry.find(sessionId)?.run.state() ?? PREPARATION_RUN,
    devices,
    nextAnalysisOverride: context.deviceState.forSession(sessionId).conditions.pendingOverride(),
    checklistId: context.registry.find(sessionId)?.checklist.id() ?? null,
    scenario: context.scenarios.find(sessionId)?.summary() ?? null,
  };
}

/**
 * Sends `session:state` to every socket of the session.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 */
export function emitSessionState(context: GatewayContext, sessionId: SessionId): void {
  context.nsp
    .to(sessionRoom(sessionId))
    .emit("session:state", buildSessionState(context, sessionId));
}

/**
 * Sends `patient:snapshot` to every socket of the session.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param snapshot - The snapshot to send.
 */
export function emitSnapshot(
  context: GatewayContext,
  sessionId: SessionId,
  snapshot: PatientSnapshot,
): void {
  context.nsp.to(sessionRoom(sessionId)).emit("patient:snapshot", snapshot);
}

/**
 * Sends `event:logged` to the instructors of the session only.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param entry - The stored log entry.
 */
export function emitEventLogged(
  context: GatewayContext,
  sessionId: SessionId,
  entry: EventLogEntry,
): void {
  context.nsp.to(instructorRoom(sessionId)).emit("event:logged", entry);
}

/**
 * Sends `device:status` to the instructors of the session only.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param envelope - The device's status.
 */
export function emitDeviceStatus(
  context: GatewayContext,
  sessionId: SessionId,
  envelope: DeviceStatusEnvelope,
): void {
  context.nsp.to(instructorRoom(sessionId)).emit("device:status", envelope);
}

/**
 * Sends `device:conditions` to the instructors of the session only.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param envelope - The device's conditions.
 */
export function emitDeviceConditions(
  context: GatewayContext,
  sessionId: SessionId,
  envelope: DeviceConditionsEnvelope,
): void {
  context.nsp.to(instructorRoom(sessionId)).emit("device:conditions", envelope);
}

/**
 * Sends `patient:trends` to the instructors of the session only; devices never get it.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param trends - The active trends, empty when every vital holds.
 */
export function emitTrends(
  context: GatewayContext,
  sessionId: SessionId,
  trends: readonly PatientTrend[],
): void {
  context.nsp.to(instructorRoom(sessionId)).emit("patient:trends", { trends: [...trends] });
}

/**
 * Sends `scenario:progress` to the instructors of the session that see the scenario in one language;
 * devices get the small summary in `session:state` and nothing else of the scenario.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param locale - The language of the instructors that get it.
 * @param progress - The view of the scenario in that language.
 * @param exceptSocketId - A socket that already has the view and is left out; none for everyone.
 */
export function emitScenarioProgress(
  context: GatewayContext,
  sessionId: SessionId,
  locale: TextLocale,
  progress: ScenarioProgress,
  exceptSocketId?: string,
): void {
  const audience = context.nsp.to(instructorLocaleRoom(sessionId, locale));
  (exceptSocketId === undefined ? audience : audience.except(exceptSocketId)).emit(
    "scenario:progress",
    progress,
  );
}

/**
 * Sends `shock:state` to the instructors of the session only; devices never get it (SO-04).
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param state - The outcome the next shock applies, `null` when nothing is armed.
 */
export function emitShockState(
  context: GatewayContext,
  sessionId: SessionId,
  state: ShockState,
): void {
  context.nsp.to(instructorRoom(sessionId)).emit("shock:state", state);
}

/**
 * Sends `device:removed` to the sockets of one device instance only. The caller closes
 * the sockets right after it, so the device can tell the removal from a lost connection.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param instanceId - The device instance that was removed.
 */
export function emitDeviceRemoved(
  context: GatewayContext,
  sessionId: SessionId,
  instanceId: DeviceInstanceId,
): void {
  context.nsp
    .to(deviceRoom(sessionId, instanceId))
    .emit("device:removed", { deviceInstanceId: instanceId });
}
