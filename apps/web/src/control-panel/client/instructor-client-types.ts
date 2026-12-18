import type { Clock } from "@openresus/kernel";
import type {
  DeviceConditionsEnvelope,
  DeviceStatusEnvelope,
  EventLogEntry,
  InstructorCommand,
  InstructorToken,
  PatientSnapshot,
  PatientTrends,
  ScenarioProgress,
  SessionId,
  SessionInfo,
  SessionState,
  ShockState,
  TextLocale,
} from "@openresus/protocol";

import type { HttpGet } from "../../services/app-services.js";
import type { SessionLogger } from "../../session/session-logger.js";
import type { SessionSocket } from "../../session/session-socket.js";
import type { CommandOutcome } from "./command-outcome.js";
import type { EventHistoryState } from "./event-log-store.js";
import type { RefusalListener } from "./refusal-listeners.js";
import type { ImportedScenarios, ScenarioCatalogue } from "./scenario-catalogue.js";
import type { Accessor } from "solid-js";

/**
 * Where the instructor connection is. `reconnecting` is a lost connection that will join again;
 * `refused` (the link) and `full` (the training already has the most instructors) stop for good,
 * like `closed`.
 */
export type InstructorLinkState =
  "connecting" | "joined" | "reconnecting" | "refused" | "full" | "closed";

/** What `createInstructorSessionClient` needs. The token is never logged. */
export interface InstructorSessionClientOptions {
  readonly socket: SessionSocket;
  readonly clock: Clock;
  readonly logger: SessionLogger;
  readonly httpGet: HttpGet;
  readonly sessionId: SessionId;
  readonly token: InstructorToken;
  /** The language the instructor sees the scenario in; it travels with every join, so a reconnect keeps it (SL-06). */
  readonly locale: TextLocale;
  /** Time to wait for an acknowledgement; defaults to `DEFAULT_ACK_TIMEOUT_MS`. */
  readonly ackTimeoutMs?: number;
}

/** The instructor client of one session. */
export interface InstructorSessionClient {
  readonly state: Accessor<InstructorLinkState>;
  readonly session: Accessor<SessionInfo | undefined>;
  readonly sessionState: Accessor<SessionState | undefined>;
  readonly snapshot: Accessor<PatientSnapshot | undefined>;
  readonly statuses: Accessor<readonly DeviceStatusEnvelope[]>;
  readonly conditions: Accessor<readonly DeviceConditionsEnvelope[]>;
  readonly trends: Accessor<PatientTrends | undefined>;
  /** The armed outcome of the next shock; `undefined` until the server has sent it (SO-04). */
  readonly shockState: Accessor<ShockState | undefined>;
  /**
   * The whole view of the scenario (`scenario:progress`); `undefined` in the manual mode (it is
   * forgotten when `session:state.scenario` is `null`) and until the server has sent it, which it
   * does after every change and with the join.
   */
  readonly scenarioProgress: Accessor<ScenarioProgress | undefined>;
  /**
   * The built-in scenarios for the picker: the list and one scenario with its texts, read from the
   * server once and kept.
   */
  readonly scenarios: ScenarioCatalogue;
  /**
   * The scenarios the training imported from a file (SI-67): read when the panel joins, after an
   * import and after a reconnect, and handed to the lookups of the definitions (SI-68).
   */
  readonly imports: ImportedScenarios;
  readonly events: Accessor<readonly EventLogEntry[]>;
  /** Whether `events` holds the whole log yet. */
  readonly history: Accessor<EventHistoryState>;
  /** Session time. Timers run on the injected clock. */
  readonly clock: Clock;
  send(command: InstructorCommand): Promise<CommandOutcome>;
  /**
   * Listens to the commands this client could not get accepted: refused by the server, not sent
   * because the panel is not joined, or without an answer in time (MX-84). The run screen shows
   * them as a toast. Returns the function that removes the listener.
   */
  onRefused(listener: RefusalListener): () => void;
  /**
   * Changes the language the server sends the scenario in (`instructor:locale`, SL-06). The server
   * answers with the whole view in the new language. A client that has not joined yet joins with
   * the new language; a refused change is logged and the next join sends the language again.
   */
  setLocale(locale: TextLocale): void;
  /** Closes the connection for good. */
  leave(): void;
}
