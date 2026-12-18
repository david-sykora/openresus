import { createSignal } from "solid-js";

import type { Clock } from "@openresus/kernel";
import { SOCKET_EVENTS } from "@openresus/protocol";
import type {
  DeviceConditionsEnvelope,
  DeviceStatusEnvelope,
  EventLogEntry,
  InstructorCommand,
  InstructorJoinAck,
  PatientSnapshot,
  PatientTrends,
  ScenarioProgress,
  SessionInfo,
  SessionState,
  ShockState,
  TextLocale,
} from "@openresus/protocol";

import { requestWithAck } from "../../session/ack-request.js";
import { ClockSynchroniser } from "../../session/clock-synchroniser.js";
import { DEFAULT_ACK_TIMEOUT_MS } from "../../session/session-client.js";
import { createSessionClock } from "../../session/session-clock.js";
import { SERVER_DISCONNECT_REASON } from "../../session/session-socket.js";
import { createSnapshotStore } from "../../session/snapshot-store.js";
import { setImportedDefinitions } from "../checklist/scenario-checklist.js";
import { LanguageSync } from "./announce-locale.js";
import { bindInstructorEvents } from "./bind-events.js";
import { deviceViewHandlers } from "./device-view-handlers.js";
import { createDeviceViewStore } from "./device-view-store.js";
import { readEventHistory } from "./event-history.js";
import { createEventLogStore } from "./event-log-store.js";
import { instructorJoinPayload, reportInstructorJoined } from "./instructor-join.js";
import { initialClockOffset } from "./join-attempt.js";
import { LinkRecovery, isFinalLink } from "./link-recovery.js";
import { createRefusalListeners } from "./refusal-listeners.js";
import { createSessionScenarios } from "./scenario-catalogue.js";
import { sendInstructorCommand } from "./send-command.js";

import type { AnalyticsSink } from "../../services/analytics/analytics-sink.js";
import type { RequestBase } from "../../session/message-transport.js";
import type { CommandOutcome } from "./command-outcome.js";
import type { EventHistoryState } from "./event-log-store.js";
import type {
  InstructorLinkState,
  InstructorSessionClient,
  InstructorSessionClientOptions,
} from "./instructor-client-types.js";
import type { InstructorAnalyticsSettings } from "./instructor-join.js";
import type { JoinAttempt } from "./join-attempt.js";
import type { RefusalListener } from "./refusal-listeners.js";
import type { ImportedScenarios, ScenarioCatalogue } from "./scenario-catalogue.js";
import type { Accessor } from "solid-js";

export type {
  InstructorLinkState,
  InstructorSessionClient,
  InstructorSessionClientOptions,
} from "./instructor-client-types.js";

export type { EventHistoryState } from "./event-log-store.js";

export type { CommandAccepted, CommandOutcome, CommandRefused } from "./command-outcome.js";

export type { ScenarioCatalogue, ScenarioDetail } from "./scenario-catalogue.js";

/**
 * What {@link createInstructorSessionClient} takes: the options of the client and, optionally,
 * where the commands and the joining are reported to analytics (AE-02, AE-04). A client made without
 * it, as the developer pages and many tests do, reports nothing.
 */
export type InstructorSessionClientSettings = InstructorSessionClientOptions &
  InstructorAnalyticsSettings;

/**
 * Joins as an instructor, reconnects, and keeps the authoritative stores. Socket listeners are
 * registered once, in the constructor.
 */
export function createInstructorSessionClient(
  options: InstructorSessionClientSettings,
): InstructorSessionClient {
  const client = new InstructorSessionClientImpl(options);
  return client;
}

class InstructorSessionClientImpl implements InstructorSessionClient {
  readonly state: Accessor<InstructorLinkState>;
  readonly session: Accessor<SessionInfo | undefined>;
  readonly sessionState: Accessor<SessionState | undefined>;
  readonly snapshot: Accessor<PatientSnapshot | undefined>;
  readonly statuses: Accessor<readonly DeviceStatusEnvelope[]>;
  readonly conditions: Accessor<readonly DeviceConditionsEnvelope[]>;
  readonly trends: Accessor<PatientTrends | undefined>;
  readonly shockState: Accessor<ShockState | undefined>;
  readonly scenarioProgress: Accessor<ScenarioProgress | undefined>;
  readonly scenarios: ScenarioCatalogue;
  readonly imports: ImportedScenarios;
  readonly events: Accessor<readonly EventLogEntry[]>;
  readonly history: Accessor<EventHistoryState>;
  readonly clock: Clock;

  private readonly setState: (state: InstructorLinkState) => void;
  private readonly setSession: (session: SessionInfo) => void;
  private readonly setSessionState: (state: SessionState) => void;
  private readonly setTimeOffset: (offsetMs: number) => void;
  private readonly snapshots = createSnapshotStore();
  private readonly deviceView = createDeviceViewStore();
  private readonly eventLog = createEventLogStore();
  private readonly refusals = createRefusalListeners();
  private readonly ackTimeoutMs: number;
  private readonly synchroniser: ClockSynchroniser;
  private epoch = 0;
  private seenJoin = false;
  private readonly recovery: LinkRecovery;
  private readonly language: LanguageSync;
  private readonly analytics: AnalyticsSink | undefined;

  constructor(private readonly options: InstructorSessionClientSettings) {
    const [state, setState] = createSignal<InstructorLinkState>("connecting");
    const [session, setSession] = createSignal<SessionInfo | undefined>(undefined);
    const [sessionState, setSessionState] = createSignal<SessionState | undefined>(undefined);
    const [timeOffsetMs, setTimeOffset] = createSignal(0);
    this.language = new LanguageSync(options.locale);
    this.analytics = options.analytics;
    this.state = state;
    this.setState = setState;
    this.session = session;
    this.setSession = setSession;
    this.sessionState = sessionState;
    this.setSessionState = setSessionState;
    this.setTimeOffset = setTimeOffset;
    this.snapshot = this.snapshots.snapshot;
    this.statuses = this.deviceView.statuses;
    this.conditions = this.deviceView.conditions;
    this.trends = this.deviceView.trends;
    this.shockState = this.deviceView.shockState;
    this.scenarioProgress = this.deviceView.scenarioProgress;
    const { scenarios, imports } = createSessionScenarios({
      ...options,
      onDefinitions: setImportedDefinitions,
    });
    this.scenarios = scenarios;
    this.imports = imports;
    this.events = this.eventLog.entries;
    this.history = this.eventLog.history;
    this.clock = createSessionClock(options.clock, timeOffsetMs);
    this.ackTimeoutMs = options.ackTimeoutMs ?? DEFAULT_ACK_TIMEOUT_MS;
    this.recovery = new LinkRecovery({
      ...options,
      state,
      setState,
      seenJoin: (): boolean => this.seenJoin,
      ended: (): boolean => sessionState()?.status === "ended",
    });
    this.synchroniser = new ClockSynchroniser({
      base: (): RequestBase => this.requestBase(),
      ackTimeoutMs: this.ackTimeoutMs,
      epoch: (): number => this.epoch,
      isConnected: (): boolean => this.state() === "joined",
      onOffset: setTimeOffset,
    });
    this.subscribe();
    options.socket.connect();
  }

  leave(): void {
    this.epoch += 1;
    this.recovery.cancel();
    this.setState("closed");
    this.synchroniser.stop();
    this.options.socket.disconnect();
    this.imports.clear();
  }

  send(command: InstructorCommand): Promise<CommandOutcome> {
    return sendInstructorCommand(
      {
        joined: this.state() === "joined",
        base: this.requestBase(),
        logger: this.options.logger,
        onRefused: this.refusals.report,
        analytics: this.analytics,
      },
      command,
    );
  }

  onRefused(listener: RefusalListener): () => void {
    return this.refusals.subscribe(listener);
  }

  setLocale(locale: TextLocale): void {
    this.language.choose(locale);
    if (this.state() === "joined") {
      void this.language.announceUnsent(this.requestBase(), this.analytics);
    }
  }

  private requestBase(): RequestBase {
    const { socket, clock, logger } = this.options;
    return { socket, clock, logger, timeoutMs: this.ackTimeoutMs };
  }

  private subscribe(): void {
    const { socket, logger } = this.options;
    bindInstructorEvents(socket, logger, {
      onSnapshot: (snapshot) => {
        this.snapshots.offer(snapshot);
      },
      onSessionState: (state) => {
        this.setSessionState(state);
        this.imports.follow(state.scenario?.scenarioId);
        if (state.scenario === null) {
          // The server sends no `scenario:progress` when it drops a scenario; the summary says so.
          this.deviceView.clearScenarioProgress();
        }
      },
      ...deviceViewHandlers(this.deviceView),
      onLogged: (entry) => {
        this.eventLog.merge([entry]);
      },
      onConnect: () => {
        void this.handleConnect();
      },
      onDisconnect: (reason) => {
        this.handleDisconnect(reason);
      },
      onConnectError: () => {
        this.handleConnectError();
      },
    });
  }

  private handleConnectError(): void {
    if (isFinalLink(this.state())) {
      return;
    }
    this.options.logger.warn("The instructor connection attempt failed");
    this.setState(this.seenJoin ? "reconnecting" : "connecting");
  }

  private handleDisconnect(reason: string): void {
    this.epoch += 1;
    if (isFinalLink(this.state())) {
      return;
    }
    if (reason === SERVER_DISCONNECT_REASON) {
      this.recovery.serverClosed();
      return;
    }
    if (this.seenJoin) {
      this.setState("reconnecting");
    }
  }

  private async handleConnect(): Promise<void> {
    if (isFinalLink(this.state())) {
      return;
    }
    this.epoch += 1;
    const epoch = this.epoch;
    const afterSeq = this.eventLog.lastSeq();
    const joined = await this.requestJoin(epoch);
    if (joined === undefined || epoch !== this.epoch) {
      return;
    }
    const firstJoin = !this.seenJoin;
    this.seenJoin = true;
    this.recovery.joined();
    this.setState("joined");
    if (firstJoin) {
      // Only the first join of this panel is a join; a reconnect is not (AE-04).
      reportInstructorJoined(this.analytics, joined.session.sessionId);
    }
    void this.language.announceUnsent(this.requestBase(), this.analytics);
    this.synchroniser.startPeriodic();
    void this.synchroniser.synchronise(epoch);
    void this.backfill(epoch, afterSeq);
    void this.imports.refresh();
  }

  private async requestJoin(epoch: number): Promise<InstructorJoinAck | undefined> {
    const sentAt = this.options.clock.now();
    const ack = await requestWithAck({
      ...this.requestBase(),
      event: "session:join",
      payload: instructorJoinPayload(
        this.options.sessionId,
        this.options.token,
        this.language.forJoin(),
      ),
      ackSchema: SOCKET_EVENTS.clientToServer["session:join"].ack,
    });
    if (epoch !== this.epoch) {
      return undefined;
    }
    if (!ack.ok || ack.role !== "instructor") {
      this.recovery.joinFailed(ack.ok ? "invalidAck" : ack.error);
      return undefined;
    }
    this.applyJoin({ sentAt, receivedAt: this.options.clock.now(), ack });
    return ack;
  }

  private applyJoin(attempt: JoinAttempt): void {
    this.setSession(attempt.ack.session);
    this.snapshots.replace(attempt.ack.snapshot);
    if (!this.seenJoin) {
      this.setTimeOffset(initialClockOffset(attempt));
    }
  }

  private async backfill(epoch: number, afterSeq: number): Promise<void> {
    const entries = await readEventHistory({
      httpGet: this.options.httpGet,
      logger: this.options.logger,
      sessionId: this.options.sessionId,
      token: this.options.token,
      afterSeq,
    });
    if (epoch !== this.epoch) {
      return;
    }
    if (entries === undefined) {
      this.eventLog.readFailed();
    } else {
      this.eventLog.loaded(entries);
    }
  }
}
