import type { DeviceCommands, ReadonlySignal } from "@openresus/device-sdk";
import type { Clock } from "@openresus/kernel";
import type {
  DeviceAction,
  DeviceId,
  DeviceInstanceId,
  ErrorCode,
  EventLogEntry,
  PatientSnapshot,
  SessionCode,
  SessionInfo,
  SessionState,
} from "@openresus/protocol";

import type { LocalFailureCode } from "./ack-request.js";

/**
 * Where the client is in its life.
 *
 * - `idle`: no join was started.
 * - `connecting`: the first connection or join is in progress.
 * - `connected`: joined; messages flow.
 * - `reconnecting`: the connection was lost; the transport reconnects and the
 *   client joins again.
 * - `closed`: over for good: `leave()` was called, the server closed the
 *   connection, or a join was refused. A new client is needed.
 */
export type ConnectionState = "idle" | "connecting" | "connected" | "reconnecting" | "closed";

/** Reason a join failed: an error code of the server or one the client detected. */
export type JoinErrorCode = ErrorCode | LocalFailureCode;

/** The device joined the session. */
export interface JoinSuccess {
  readonly ok: true;
  /** The session as the server reports it. */
  readonly session: SessionInfo;
  /** The identity the server gave this tab for the device. */
  readonly deviceInstanceId: DeviceInstanceId;
}

/** The device did not join. */
export interface JoinFailure {
  readonly ok: false;
  readonly error: JoinErrorCode;
  /** The server's message of the refusal, when it gave one (only `conflict` is told apart by it). */
  readonly message?: string;
}

/** Outcome of {@link SessionClient.joinAsDevice}. */
export type JoinResult = JoinSuccess | JoinFailure;

/** A typed client of the session gateway for one device. */
export interface SessionClient {
  /** Connection state signal. */
  readonly state: ReadonlySignal<ConnectionState>;
  /** The latest patient snapshot; later snapshots only. */
  readonly patient: ReadonlySignal<PatientSnapshot | undefined>;
  /** The latest `session:state` the server sent. */
  readonly sessionState: ReadonlySignal<SessionState | undefined>;
  /** The session this client joined, once it has. */
  readonly session: ReadonlySignal<SessionInfo | undefined>;
  /** The identity the server gave this tab for the device, once joined. */
  readonly deviceInstanceId: ReadonlySignal<DeviceInstanceId | undefined>;
  /**
   * `true` once the server told this device that the instructor removed it from the session. The
   * client is then closed for good and does not join again.
   */
  readonly removed: ReadonlySignal<boolean>;
  /** Estimated offset to session time in milliseconds (session time minus base clock). */
  readonly timeOffsetMs: ReadonlySignal<number>;
  /** Clock in session time. */
  readonly clock: Clock;
  /**
   * Connects and joins the session as a device, then measures the clock
   * offset. Resolves when the join was answered; never rejects.
   */
  joinAsDevice(code: SessionCode, deviceId: DeviceId): Promise<JoinResult>;
  /** The commands of the server for the device (battery wells, auxiliary power, therapy cable, decision override). */
  readonly commands: DeviceCommands;
  /**
   * Queues a validated action (an invalid one is logged and dropped). Actions and event entries
   * go out in order, one at a time; while the client is not joined, or the connection is down,
   * they wait and are sent after the (re-)join. At most 512 wait; the oldest is dropped first.
   */
  sendAction(action: DeviceAction): void;
  /** Queues a validated event log entry; handled like {@link SessionClient.sendAction}. */
  logEvent(entry: EventLogEntry): void;
  /** Sends the device status in its envelope; an invalid one, or one sent while not connected, is logged and dropped. */
  reportStatus(status: unknown): void;
  /** Closes the connection and stops the periodic time synchronisation. */
  leave(): void;
}
