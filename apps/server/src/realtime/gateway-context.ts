import type { Clock } from "@openresus/kernel";

import type { Storage } from "../storage/index.js";
import type { GatewayLogger } from "./gateway-logger.js";
import type { JoinRateLimiter } from "./join-rate-limiter.js";
import type { SessionPresence } from "./presence.js";
import type { SessionRuntimeRegistry } from "./runtime-registry.js";
import type { ScenarioStore } from "./scenario/scenario-store.js";
import type { SessionActivity } from "./session-activity.js";
import type { DeviceStateStore } from "./session-device-state.js";
import type { SocketGuard } from "./socket-guard.js";
import type { SessionNamespace } from "./socket-types.js";

export type {
  GatewayFailureLog,
  GatewayLogger,
  RejectedMessageLog,
  SkippedCommandLog,
} from "./gateway-logger.js";

/** The limits of SE-11 that apply to a session. */
export interface SocketLimits {
  /** Most device instances connected to one session. */
  readonly maxDevicesPerSession: number;
  /** Most instructor sockets connected to one session. */
  readonly maxInstructorsPerSession: number;
}

/** The repositories the gateway uses (sessions, devices, event log, setup profiles). */
export type GatewayStorage = Pick<
  Storage,
  "eventLog" | "sessionDevices" | "sessions" | "setupProfiles" | "transaction"
>;

/** Everything the gateway's handlers share. */
export interface GatewayContext {
  /** The `/session` namespace. */
  readonly nsp: SessionNamespace;
  /** The repositories the gateway uses. */
  readonly storage: GatewayStorage;
  /** One runtime per active session. */
  readonly registry: SessionRuntimeRegistry;
  /** Who is connected. */
  readonly presence: SessionPresence;
  /** The device conditions, the pending override and the applied actions of each session. */
  readonly deviceState: DeviceStateStore;
  /** The scenario of every session that has one. */
  readonly scenarios: ScenarioStore;
  /** The monotonic clock whose timers tick the scenarios. */
  readonly clock: Clock;
  /** Join attempt limiter. */
  readonly joinLimiter: JoinRateLimiter;
  /** Stores the activity of the sessions, at most once a minute each. */
  readonly activity: SessionActivity;
  /** Message rate, refusal log and refusal limit of every socket (SE-11). */
  readonly guard: SocketGuard;
  /** Device and instructor limits. */
  readonly limits: SocketLimits;
  /** `false` or the number of trusted proxy hops, as for the HTTP routes. */
  readonly trustProxy: false | number;
  /** Where the gateway logs. */
  readonly logger: GatewayLogger;
}
