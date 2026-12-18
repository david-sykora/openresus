import { DeviceActionSchema } from "./device-action.js";
import { AnyDeviceCommandSchema } from "./device-command.js";
import { DeviceConditionsEnvelopeSchema } from "./device-conditions.js";
import { DeviceRemovedSchema } from "./device-removed.js";
import { DeviceStatusEnvelopeSchema } from "./device-status.js";
import { ackResultSchema } from "./errors.js";
import { EventLogEntrySchema } from "./event-log.js";
import { EmptyPayloadSchema, InstructorCommandSchema } from "./instructor-command.js";
import { InstructorLocaleSchema } from "./instructor-locale.js";
import { PatientSnapshotSchema } from "./patient-snapshot.js";
import { PatientTrendsSchema } from "./patient-trends.js";
import { ScenarioProgressSchema } from "./scenario-progress.js";
import { SessionJoinAckResultSchema, SessionJoinSchema } from "./session-join.js";
import { SessionStateSchema } from "./session.js";
import { ShockStateSchema } from "./shock-outcome.js";
import { TimeSyncAckSchema, TimeSyncRequestSchema } from "./time-sync.js";

import type { z } from "zod";

/** Schemas of one socket event: its payload and, for acknowledged events, the acknowledgement. */
export interface SocketEventDefinition {
  /** Schema of the single payload argument. */
  readonly payload: z.ZodType;
  /** Schema of the acknowledgement; absent when the event is fire and forget. */
  readonly ack?: z.ZodType;
}

/** Events of one direction, by event name. */
export type SocketEventGroup = Readonly<Record<string, SocketEventDefinition>>;

/** Acknowledgement part of an event definition, used to detect acknowledged events. */
export interface AcknowledgedDefinition<TAck extends z.ZodType> {
  readonly ack: TAck;
}

/** Acknowledgement of an event that returns nothing: `{ ok: true }` or a failure. */
const ReceivedAckSchema = ackResultSchema(EmptyPayloadSchema);

/**
 * Every socket event of the `/session` namespace with the schemas of its
 * payload (and acknowledgement). Keys are the event names. The events a
 * device or an instructor sends (`device:action`, `device:status`,
 * `device:event`, `instructor:command`, `instructor:locale`) are acknowledged with `{ ok: true }`
 * or a failure, so the sender learns about a rejection.
 */
export const SOCKET_EVENTS = {
  /** Events a client emits to the server. */
  clientToServer: {
    "session:join": {
      payload: SessionJoinSchema,
      ack: SessionJoinAckResultSchema,
    },
    "time:sync": {
      payload: TimeSyncRequestSchema,
      ack: ackResultSchema(TimeSyncAckSchema),
    },
    "device:action": {
      payload: DeviceActionSchema,
      ack: ReceivedAckSchema,
    },
    "device:status": {
      payload: DeviceStatusEnvelopeSchema,
      ack: ReceivedAckSchema,
    },
    "device:event": {
      payload: EventLogEntrySchema,
      ack: ReceivedAckSchema,
    },
    "instructor:command": {
      payload: InstructorCommandSchema,
      ack: ReceivedAckSchema,
    },
    "instructor:locale": {
      payload: InstructorLocaleSchema,
      ack: ReceivedAckSchema,
    },
  },
  /** Events the server emits to clients. */
  serverToClient: {
    "patient:snapshot": {
      payload: PatientSnapshotSchema,
    },
    "session:state": {
      payload: SessionStateSchema,
    },
    "device:status": {
      payload: DeviceStatusEnvelopeSchema,
    },
    "event:logged": {
      payload: EventLogEntrySchema,
    },
    "scenario:progress": {
      payload: ScenarioProgressSchema,
    },
    "device:command": {
      payload: AnyDeviceCommandSchema,
    },
    "device:conditions": {
      payload: DeviceConditionsEnvelopeSchema,
    },
    "patient:trends": {
      payload: PatientTrendsSchema,
    },
    "device:removed": {
      payload: DeviceRemovedSchema,
    },
    "shock:state": {
      payload: ShockStateSchema,
    },
  },
} as const satisfies Readonly<Record<"clientToServer" | "serverToClient", SocketEventGroup>>;

/** Listener signature of one event definition: payload, plus an ack callback when acknowledged. */
export type SocketEventHandler<TDefinition extends SocketEventDefinition> =
  TDefinition extends AcknowledgedDefinition<infer TAck>
    ? (payload: z.infer<TDefinition["payload"]>, ack: (result: z.infer<TAck>) => void) => void
    : (payload: z.infer<TDefinition["payload"]>) => void;

/** Maps every event of a group to its listener signature. */
export type SocketEventHandlers<TGroup extends SocketEventGroup> = {
  readonly [TName in keyof TGroup]: SocketEventHandler<TGroup[TName]>;
};

/** Event map for the server side `Server` and client side `Socket` generics: events a client emits. */
export type ClientToServerEvents = SocketEventHandlers<typeof SOCKET_EVENTS.clientToServer>;

/** Event map for the `Server` and `Socket` generics: events the server emits. */
export type ServerToClientEvents = SocketEventHandlers<typeof SOCKET_EVENTS.serverToClient>;

/** Name of an event a client emits. */
export type ClientToServerEventName = keyof ClientToServerEvents;

/** Name of an event the server emits. */
export type ServerToClientEventName = keyof ServerToClientEvents;
