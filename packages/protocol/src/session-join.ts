import { z } from "zod";

import { AckFailureSchema, ackSuccessSchema } from "./errors.js";
import {
  ClientIdSchema,
  DeviceIdSchema,
  DeviceInstanceIdSchema,
  InstructorTokenSchema,
  ProtocolVersionSchema,
  SessionCodeSchema,
  SessionIdSchema,
  SessionTimeMsSchema,
} from "./identifiers.js";
import { TextLocaleSchema } from "./localized-text.js";
import { PatientSnapshotSchema } from "./patient-snapshot.js";
import { SessionInfoSchema } from "./session.js";

/** Join request of a device: it knows the session code only. */
export const DeviceJoinSchema = z.strictObject({
  protocolVersion: ProtocolVersionSchema,
  role: z.literal("device"),
  sessionCode: SessionCodeSchema,
  deviceId: DeviceIdSchema,
  clientId: ClientIdSchema,
});

/**
 * Join request of an instructor: session id plus the instructor token, and the language the
 * instructor sees the scenario in (SL-06; English when absent). The language is not part of the
 * run record.
 */
export const InstructorJoinSchema = z.strictObject({
  protocolVersion: ProtocolVersionSchema,
  role: z.literal("instructor"),
  sessionId: SessionIdSchema,
  instructorToken: InstructorTokenSchema,
  locale: TextLocaleSchema.optional(),
});

/**
 * Payload of the `session:join` event, discriminated by `role`. A socket joins
 * exactly one session with one role. The protocol version is checked by the
 * server, not by this schema.
 */
export const SessionJoinSchema = z.discriminatedUnion("role", [
  DeviceJoinSchema,
  InstructorJoinSchema,
]);

/** Join request of a device. */
export type DeviceJoin = z.infer<typeof DeviceJoinSchema>;

/** Join request of an instructor. */
export type InstructorJoin = z.infer<typeof InstructorJoinSchema>;

/** Join request of a device or an instructor. */
export type SessionJoin = z.infer<typeof SessionJoinSchema>;

/**
 * Success payload of the `session:join` acknowledgement for a device: the
 * session, the server's current session time, the initial patient snapshot and
 * the `deviceInstanceId` the server assigned. The same
 * `(sessionId, clientId, deviceId)` always gets the same id, so a reconnecting
 * tab keeps its identity.
 */
export const DeviceJoinAckSchema = z.strictObject({
  role: z.literal("device"),
  session: SessionInfoSchema,
  sessionTimeMs: SessionTimeMsSchema,
  snapshot: PatientSnapshotSchema,
  deviceInstanceId: DeviceInstanceIdSchema,
});

/**
 * Success payload of the `session:join` acknowledgement for an instructor:
 * the session, the server's current session time and the initial patient
 * snapshot.
 */
export const InstructorJoinAckSchema = z.strictObject({
  role: z.literal("instructor"),
  session: SessionInfoSchema,
  sessionTimeMs: SessionTimeMsSchema,
  snapshot: PatientSnapshotSchema,
});

/** Success payload of a join acknowledgement, discriminated by `role` like the join request. */
export const SessionJoinAckSchema = z.discriminatedUnion("role", [
  DeviceJoinAckSchema,
  InstructorJoinAckSchema,
]);

/** Acknowledgement payload of a successful device join. */
export type DeviceJoinAck = z.infer<typeof DeviceJoinAckSchema>;

/** Acknowledgement payload of a successful instructor join. */
export type InstructorJoinAck = z.infer<typeof InstructorJoinAckSchema>;

/** Acknowledgement payload of a successful join. */
export type SessionJoinAck = z.infer<typeof SessionJoinAckSchema>;

/**
 * Complete acknowledgement of `session:join`: `{ ok: true, role, ... }` (the
 * success branch is {@link SessionJoinAckSchema} with `ok: true` added) or the
 * shared failure branch `{ ok: false, error, message? }`.
 */
export const SessionJoinAckResultSchema = z.discriminatedUnion("ok", [
  z.discriminatedUnion("role", [
    ackSuccessSchema(DeviceJoinAckSchema),
    ackSuccessSchema(InstructorJoinAckSchema),
  ]),
  AckFailureSchema,
]);

/** Acknowledgement of `session:join`: success for the joining role, or a failure. */
export type SessionJoinAckResult = z.infer<typeof SessionJoinAckResultSchema>;
