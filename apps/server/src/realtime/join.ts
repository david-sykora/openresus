import { DEVICE_REMOVED_MESSAGE, PROTOCOL_VERSION, SOCKET_EVENTS } from "@openresus/protocol";
import type {
  AckFailure,
  DeviceInstanceId,
  EventLogEntry,
  InstructorJoin,
  DeviceJoin,
  SessionJoin,
  SessionJoinAckResult,
  TextLocale,
} from "@openresus/protocol";

import { resolveScenario } from "../domain/scenarios/scenario-resolver.js";
import { SessionError } from "../domain/sessions/session-error.js";
import { authenticateInstructor, toSessionInfo } from "../domain/sessions/session-service.js";
import { rejection, sendAck } from "./ack.js";
import {
  deviceRoom,
  devicesRoom,
  emitEventLogged,
  emitSessionState,
  instructorLocaleRoom,
  instructorRoom,
  sessionRoom,
} from "./broadcast.js";
import { resolveClientAddress } from "./client-address.js";
import { snapshotForClients } from "./client-time.js";
import { replayConditions } from "./device-commands.js";
import { deriveDeviceInstanceId } from "./device-instance-id.js";
import { replayInstructorState } from "./instructor-state.js";
import { joinLockRefusal } from "./monitor-model.js";
import { activateSession } from "./session-activation.js";
import { startIfIdle } from "./session-start.js";
import { applySessionDefaultIfNeeded, replaySetupProfileIfAny } from "./setup-profile-routing.js";

import type { SessionRecord } from "../storage/index.js";
import type { GatewayContext } from "./gateway-context.js";
import type { SessionSocket } from "./socket-types.js";

const JOIN_EVENT = "session:join";

/** The language of an instructor that names none: English, the primary language of the scenarios. */
const DEFAULT_INSTRUCTOR_LOCALE: TextLocale = "en";
const JoinSchema = SOCKET_EVENTS.clientToServer["session:join"].payload;

interface DeviceAdmission {
  readonly ok: true;
  readonly role: "device";
  readonly record: SessionRecord;
  readonly join: DeviceJoin;
  readonly deviceInstanceId: DeviceInstanceId;
}

interface InstructorAdmission {
  readonly ok: true;
  readonly role: "instructor";
  readonly record: SessionRecord;
  /** The language the instructor sees the scenario in (SL-06). */
  readonly locale: TextLocale;
}

type Admission = DeviceAdmission | InstructorAdmission;

function admitDevice(context: GatewayContext, join: DeviceJoin): Admission | AckFailure {
  const record = context.storage.sessions.findActiveByCode(join.sessionCode);
  if (record === undefined) {
    return rejection("notFound", "Session not found");
  }
  if (!record.allowedDevices.includes(join.deviceId)) {
    return rejection("unauthorized", "This device is not allowed in the session");
  }
  const deviceInstanceId = deriveDeviceInstanceId(record.id, join.clientId, join.deviceId);
  const known = context.storage.sessionDevices.findByInstance(record.id, deviceInstanceId);
  if (known !== undefined && known.removedAt !== null) {
    // The instructor removed this tab's device: it joins as a new instance only from another tab.
    return rejection("conflict", DEVICE_REMOVED_MESSAGE);
  }
  // A known instance that rejoins (a reload, a lost connection) is not a late join; a new one is (MP-06).
  const locked =
    known === undefined
      ? joinLockRefusal(record.scenarioId, join.deviceId, (scenarioId) =>
          resolveScenario(context.storage.eventLog, record.id, scenarioId),
        )
      : undefined;
  if (locked !== undefined) {
    return locked;
  }
  const { maxDevicesPerSession } = context.limits;
  if (!context.presence.canAddDevice(record.id, deviceInstanceId, maxDevicesPerSession)) {
    return rejection("conflict", "The session has no room for another device");
  }
  return { ok: true, role: "device", record, join, deviceInstanceId };
}

function findInstructorSession(
  context: GatewayContext,
  join: InstructorJoin,
): SessionRecord | undefined {
  try {
    return authenticateInstructor(context.storage.sessions, join.sessionId, join.instructorToken);
  } catch (error: unknown) {
    // A wrong token and an unknown session are answered alike (SE-02); other failures are not ours to hide.
    if (error instanceof SessionError) {
      return undefined;
    }
    throw error;
  }
}

function admitInstructor(context: GatewayContext, join: InstructorJoin): Admission | AckFailure {
  const record = findInstructorSession(context, join);
  if (record === undefined) {
    return rejection("unauthorized", "Missing or invalid instructor token");
  }
  if (record.status === "ended") {
    return rejection("sessionEnded", "The session has ended");
  }
  const { maxInstructorsPerSession } = context.limits;
  if (!context.presence.canAddInstructor(record.id, maxInstructorsPerSession)) {
    return rejection("conflict", "The session has no room for another instructor");
  }
  return { ok: true, role: "instructor", record, locale: join.locale ?? DEFAULT_INSTRUCTOR_LOCALE };
}

function persistDevice(context: GatewayContext, admission: DeviceAdmission): void {
  const { sessionDevices } = context.storage;
  const known = sessionDevices
    .listBySession(admission.record.id)
    .find((device) => device.deviceInstanceId === admission.deviceInstanceId);
  sessionDevices.upsert({
    sessionId: admission.record.id,
    deviceInstanceId: admission.deviceInstanceId,
    deviceId: admission.join.deviceId,
    setupProfile: known?.setupProfile ?? null,
    connected: true,
  });
}

/** What a successful join changed: the acknowledgement and the entry if the join started the session. */
interface Completed {
  readonly result: SessionJoinAckResult;
  readonly started: EventLogEntry | undefined;
}

/** Does everything a successful join changes and returns the acknowledgement. */
function complete(context: GatewayContext, socket: SessionSocket, admission: Admission): Completed {
  const { record } = admission;
  const active = activateSession(context, record);
  const started = startIfIdle(context, record, active);
  if (admission.role === "device") {
    persistDevice(context, admission);
    applySessionDefaultIfNeeded(context, record.id, admission.deviceInstanceId);
  }
  context.activity.touch(record.id);
  const base = {
    ok: true,
    session: toSessionInfo(started.record),
    sessionTimeMs: active.time.now(),
    snapshot: snapshotForClients(active.simulation, active.runtime.snapshot()),
  } as const;
  void socket.join(sessionRoom(record.id));
  if (admission.role === "device") {
    const { deviceInstanceId } = admission;
    const { deviceId } = admission.join;
    void socket.join([devicesRoom(record.id), deviceRoom(record.id, deviceInstanceId)]);
    context.presence.addDevice(record.id, deviceInstanceId, socket.id);
    socket.data.joined = {
      role: "device",
      sessionId: record.id,
      active,
      deviceId,
      deviceInstanceId,
    };
    return { result: { ...base, role: "device", deviceInstanceId }, started: started.entry };
  }
  void socket.join([instructorRoom(record.id), instructorLocaleRoom(record.id, admission.locale)]);
  context.presence.addInstructor(record.id, socket.id, admission.locale);
  socket.data.joined = { role: "instructor", sessionId: record.id, active };
  return { result: { ...base, role: "instructor" }, started: started.entry };
}

interface ValidJoin {
  readonly ok: true;
  readonly join: SessionJoin;
}

interface RefusedJoin {
  readonly ok: false;
  readonly failure: AckFailure;
  /** Paths of the invalid fields, empty when the request was refused for another reason. */
  readonly fields: readonly string[];
}

function refused(failure: AckFailure, fields: readonly string[] = []): RefusedJoin {
  return { ok: false, failure, fields };
}

function addressOf(context: GatewayContext, socket: SessionSocket): string {
  const forwarded = socket.handshake.headers["x-forwarded-for"];
  return resolveClientAddress(
    socket.handshake.address,
    Array.isArray(forwarded) ? forwarded.join(",") : forwarded,
    context.trustProxy,
  );
}

/** The checks that need no session: attempts, one join per socket, shape, protocol version. */
function checkJoin(
  context: GatewayContext,
  socket: SessionSocket,
  payload: unknown,
): ValidJoin | RefusedJoin {
  if (context.joinLimiter.isBlocked(addressOf(context, socket))) {
    return refused(rejection("rateLimited", "Too many join attempts"));
  }
  if (socket.data.joined !== undefined) {
    return refused(rejection("conflict", "This socket has already joined a session"));
  }
  const parsed = JoinSchema.safeParse(payload);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join("."));
    return refused(rejection("invalidPayload", "Invalid join request"), fields);
  }
  if (parsed.data.protocolVersion !== PROTOCOL_VERSION) {
    const message = `This server speaks protocol version ${String(PROTOCOL_VERSION)}`;
    return refused(rejection("protocolMismatch", message));
  }
  return { ok: true, join: parsed.data };
}

function refuseJoin(
  context: GatewayContext,
  socket: SessionSocket,
  refusal: RefusedJoin,
  ack: unknown,
): void {
  const log = {
    event: JOIN_EVENT,
    error: refusal.failure.error,
    reason: refusal.failure.message ?? "",
    socketId: socket.id,
    role: undefined,
    sessionId: undefined,
    ...(refusal.fields.length === 0 ? {} : { fields: refusal.fields }),
  };
  context.guard.refuse(socket, log, "socket join refused", () => {
    sendAck(ack, refusal.failure);
  });
}

function admit(context: GatewayContext, join: SessionJoin): Admission | RefusedJoin {
  const admission =
    join.role === "device" ? admitDevice(context, join) : admitInstructor(context, join);
  return admission.ok ? admission : refused(admission);
}

/**
 * Handles `session:join`: limit of refused attempts per client address, one
 * join per socket, validation, protocol version, then the device (session
 * code) or instructor (session id and token) admission and the socket limits.
 * The first accepted join of an `idle` session starts it (`running`, `sessionStarted`).
 * The acknowledgement carries the session, the session time and the snapshot. A device whose
 * `(clientId, deviceId)` was removed by the instructor is refused with `conflict`, and a
 * model that cannot run the scenario of the session with `scenarioNeedsMonitor` when it is a new
 * instance (MP-06; a known instance rejoins). A joined
 * instructor is then sent `session:state` and its replay.
 *
 * @param context - The gateway.
 * @param socket - The joining socket.
 * @param payload - The payload as received.
 * @param ack - The acknowledgement callback as received.
 */
export function handleJoin(
  context: GatewayContext,
  socket: SessionSocket,
  payload: unknown,
  ack: unknown,
): void {
  try {
    const checked = checkJoin(context, socket, payload);
    const admission = checked.ok ? admit(context, checked.join) : checked;
    if (!admission.ok) {
      if (admission.failure.error !== "rateLimited") {
        context.joinLimiter.countRefusal(addressOf(context, socket));
      }
      refuseJoin(context, socket, admission, ack);
      return;
    }
    const { result, started } = complete(context, socket, admission);
    sendAck(ack, result);
    const { joined } = socket.data;
    if (joined?.role === "device") {
      // After the acknowledgement: applySetupProfile first, then the kept conditions.
      replaySetupProfileIfAny(context, socket, joined);
      replayConditions(context, socket, joined);
    }
    if (started !== undefined) {
      emitEventLogged(context, admission.record.id, started);
    }
    emitSessionState(context, admission.record.id);
    if (joined?.role === "instructor") {
      // After `session:state`: what the instructor needs to show the devices and the patient.
      replayInstructorState(context, socket, joined);
    }
  } catch (error: unknown) {
    // Whatever went wrong must not crash the socket: log it and tell the client `internal`.
    context.logger.error({ err: error, event: JOIN_EVENT }, "joining failed");
    sendAck(ack, rejection("internal", "Internal error"));
  }
}
