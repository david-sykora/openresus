import type { DeviceCommands, ReadonlySignal } from "@openresus/device-sdk";
import type { Clock } from "@openresus/kernel";
import {
  DEVICE_REMOVED_MESSAGE,
  PROTOCOL_VERSION,
  deviceCommandSchemaOf,
} from "@openresus/protocol";
import type {
  ClientId,
  DeviceAction,
  DeviceInstanceId,
  DeviceJoin,
  DeviceRemoved,
  DeviceId,
  EventLogEntry,
  PatientSnapshot,
  SessionCode,
  SessionInfo,
  SessionState,
} from "@openresus/protocol";

import { DEVICE_JOINED_EVENT } from "../services/analytics/event-names.js";
import { createClientSignals } from "./client-signals.js";
import { ClockSynchroniser } from "./clock-synchroniser.js";
import { createCommandBus } from "./command-bus.js";
import { initialClockOffset, requestDeviceJoin } from "./device-join.js";
import { reportDeviceStatus } from "./device-status.js";
import { subscribeIncoming } from "./incoming-messages.js";
import { createDeviceQueue, queuedDefinition } from "./message-transport.js";
import { parseOrDrop } from "./payload-validation.js";
import { ReconnectSchedule, isPassingRejoinError } from "./reconnect-schedule.js";
import { createSessionClock } from "./session-clock.js";
import { SERVER_DISCONNECT_REASON } from "./session-socket.js";
import { createSnapshotStore } from "./snapshot-store.js";

import type { AnalyticsSink } from "../services/analytics/analytics-sink.js";
import type { CommandBus } from "./command-bus.js";
import type { RequestBase } from "./message-transport.js";
import type { OutgoingQueue, QueuedEvent } from "./outgoing-queue.js";
import type { SessionLogger } from "./session-logger.js";
import type { SessionSocket } from "./session-socket.js";
import type { ConnectionState, JoinResult, SessionClient } from "./session-types.js";

/** Default time to wait for an acknowledgement, in milliseconds. */
export const DEFAULT_ACK_TIMEOUT_MS = 10_000;

/** What {@link createSessionClient} needs. */
export interface SessionClientOptions {
  /** The transport. */
  readonly socket: SessionSocket;
  /** The local clock: measures round trips and runs timers; session time is derived from it. */
  readonly clock: Clock;
  /** Identity of this tab; the same value after a reconnect keeps the device instance. */
  readonly clientId: ClientId;
  /** Receives what the client drops or refuses. */
  readonly logger: SessionLogger;
  /** Time to wait for an acknowledgement; defaults to {@link DEFAULT_ACK_TIMEOUT_MS}. */
  readonly ackTimeoutMs?: number;
  /**
   * Receives a copy of the actions and events the client sends and its first join (AE-02, AE-04);
   * nothing is reported when absent.
   */
  readonly analytics?: AnalyticsSink;
}

class DeviceSessionClient implements SessionClient {
  private readonly signals = createClientSignals();
  private readonly store = createSnapshotStore();
  readonly state: ReadonlySignal<ConnectionState> = this.signals.state;
  readonly patient: ReadonlySignal<PatientSnapshot | undefined> = this.store.snapshot;
  readonly sessionState: ReadonlySignal<SessionState | undefined> = this.signals.sessionState;
  readonly session: ReadonlySignal<SessionInfo | undefined> = this.signals.session;
  readonly deviceInstanceId: ReadonlySignal<DeviceInstanceId | undefined> =
    this.signals.deviceInstanceId;
  readonly removed: ReadonlySignal<boolean> = this.signals.removed;
  readonly timeOffsetMs: ReadonlySignal<number> = this.signals.timeOffsetMs;
  readonly clock: Clock;
  readonly commands: DeviceCommands;

  private readonly ackTimeoutMs: number;
  private readonly analytics: AnalyticsSink | undefined;
  private readonly commandBus: CommandBus;
  private readonly queue: OutgoingQueue;
  private joinRequest: DeviceJoin | undefined;
  private resolveFirstJoin: ((result: JoinResult) => void) | undefined;
  private hasJoined = false;
  /** Changes with every connection event; work started in an older epoch is abandoned. */
  private epoch = 0;
  /** The connection attempts the client starts itself. */
  private readonly reconnects: ReconnectSchedule;
  private readonly synchroniser: ClockSynchroniser;

  constructor(private readonly options: SessionClientOptions) {
    this.clock = createSessionClock(options.clock, this.signals.timeOffsetMs);
    this.ackTimeoutMs = options.ackTimeoutMs ?? DEFAULT_ACK_TIMEOUT_MS;
    this.reconnects = new ReconnectSchedule(
      options.clock,
      () => {
        options.socket.connect();
      },
      () => this.state() === "closed",
    );
    this.analytics = options.analytics;
    this.commandBus = createCommandBus(options.logger);
    this.commands = this.commandBus.commands;
    this.queue = createDeviceQueue(() => this.requestBase());
    this.synchroniser = new ClockSynchroniser({
      base: (): RequestBase => this.requestBase(),
      ackTimeoutMs: this.ackTimeoutMs,
      epoch: (): number => this.epoch,
      isConnected: (): boolean => this.state() === "connected",
      onOffset: this.signals.setTimeOffset,
    });
    this.subscribe();
  }

  joinAsDevice(code: SessionCode, deviceId: DeviceId): Promise<JoinResult> {
    if (this.joinRequest !== undefined) {
      return Promise.resolve({ ok: false, error: "conflict" });
    }
    this.joinRequest = {
      protocolVersion: PROTOCOL_VERSION,
      role: "device",
      sessionCode: code,
      deviceId,
      clientId: this.options.clientId,
    };
    this.signals.setState("connecting");
    // Everything this page reports from now on is a participant's (AE-05).
    this.analytics?.setContext({ role: "participant" });
    return new Promise((resolve) => {
      this.resolveFirstJoin = resolve;
      this.options.socket.connect();
    });
  }

  sendAction(action: DeviceAction): void {
    if (this.enqueue("device:action", action)) {
      this.analytics?.forward("device", action);
    }
  }

  logEvent(entry: EventLogEntry): void {
    if (this.enqueue("device:event", entry)) {
      this.analytics?.forward("device-event", entry);
    }
  }

  reportStatus(status: unknown): void {
    reportDeviceStatus(
      {
        deviceInstanceId: this.deviceInstanceId(),
        deviceId: this.joinRequest?.deviceId,
        connected: this.state() === "connected",
        base: this.requestBase(),
        logger: this.options.logger,
      },
      status,
    );
  }

  leave(): void {
    this.close();
    this.options.socket.disconnect();
  }

  private subscribe(): void {
    const { socket, logger } = this.options;
    subscribeIncoming(socket, logger, {
      onSnapshot: (snapshot) => {
        this.store.offer(snapshot);
      },
      onSessionState: this.signals.setSessionState,
      commandSchema: () =>
        this.joinRequest === undefined
          ? undefined
          : deviceCommandSchemaOf(this.joinRequest.deviceId),
      onCommand: (command) => {
        this.commandBus.publish(command);
      },
      onRemoved: (notice) => {
        this.handleRemoved(notice);
      },
    });
    socket.onConnect(() => {
      void this.handleConnect();
    });
    socket.onDisconnect((reason) => {
      this.handleDisconnect(reason);
    });
    socket.onConnectError(() => {
      if (!this.hasJoined && this.resolveFirstJoin !== undefined) {
        this.options.logger.warn("The first connection attempt failed");
        this.close({ ok: false, error: "unavailable" });
        socket.disconnect();
      }
    });
  }

  /**
   * The instructor removed this device. The client closes for good, so the server's
   * disconnect that follows is not taken for a lost connection and no join is tried again.
   */
  private handleRemoved(notice: DeviceRemoved): void {
    const own = this.deviceInstanceId();
    if (own === undefined || own !== notice.deviceInstanceId || this.state() === "closed") {
      this.options.logger.warn("Ignored a removal notice that is not for this device");
      return;
    }
    this.options.logger.warn("The instructor removed this device");
    this.signals.setRemoved(true);
    this.close({ ok: false, error: "conflict", message: DEVICE_REMOVED_MESSAGE });
    this.options.socket.disconnect();
  }

  private async handleConnect(): Promise<void> {
    const request = this.joinRequest;
    if (request === undefined || this.state() === "closed") {
      return;
    }
    this.epoch += 1;
    const epoch = this.epoch;
    const result = await this.requestJoin(request);
    if (epoch !== this.epoch) {
      return;
    }
    if (!result.ok) {
      this.options.logger.warn("The join was refused", { error: result.error });
      if (this.hasJoined && isPassingRejoinError(result.error)) {
        // It passes by itself: this connection closes and the client tries again after a wait.
        this.queue.setReady(false);
        this.signals.setState("reconnecting");
        this.options.socket.disconnect();
        this.reconnects.afterRefusal();
        return;
      }
      this.close(result);
      this.options.socket.disconnect();
      return;
    }
    this.reconnects.joined();
    const firstJoin = !this.hasJoined;
    this.hasJoined = true;
    this.signals.setState("connected");
    this.queue.setReady(true);
    if (firstJoin) {
      // Only the first join is a join; a reconnect that joins again is not (AE-04).
      this.analytics?.joinTraining("participant", result.session.sessionId);
      this.analytics?.track(DEVICE_JOINED_EVENT, { deviceId: request.deviceId });
    }
    await this.synchroniser.synchronise(epoch);
    this.synchroniser.startPeriodic();
    this.settleFirstJoin(result);
  }

  private async requestJoin(request: DeviceJoin): Promise<JoinResult> {
    const joined = await requestDeviceJoin(this.requestBase(), request);
    if (!joined.ok) {
      return joined;
    }
    const { ack } = joined;
    this.store.replace(ack.snapshot);
    this.signals.setSession(ack.session);
    this.signals.setDeviceInstanceId(ack.deviceInstanceId);
    if (!this.hasJoined) {
      this.signals.setTimeOffset(initialClockOffset(joined));
    }
    return { ok: true, session: ack.session, deviceInstanceId: ack.deviceInstanceId };
  }

  private handleDisconnect(reason: string): void {
    this.epoch += 1;
    this.queue.setReady(false);
    if (this.joinRequest === undefined || this.state() === "closed") {
      return;
    }
    if (reason === SERVER_DISCONNECT_REASON) {
      this.handleServerClose();
      return;
    }
    if (this.hasJoined) {
      this.signals.setState("reconnecting");
    }
  }

  /**
   * The server closed the connection. It does so when the training ends (`session:state` with the
   * status `ended` comes first), when the instructor removes the device (the notice comes first and
   * has closed the client) and when it shuts down. Only the last passes: the transport does not
   * reconnect after a close by the server, so the client connects again itself and joins as after a
   * lost connection; a server that no longer knows the training then refuses the join.
   */
  private handleServerClose(): void {
    const { logger } = this.options;
    if (!this.hasJoined || this.sessionState()?.status === "ended") {
      logger.warn("The server closed the connection");
      this.close({ ok: false, error: "unavailable" });
      return;
    }
    logger.warn("The server closed the connection; the client connects again");
    this.signals.setState("reconnecting");
    this.reconnects.afterServerClose();
  }

  private settleFirstJoin(result: JoinResult): void {
    const resolve = this.resolveFirstJoin;
    this.resolveFirstJoin = undefined;
    resolve?.(result);
  }

  /** Ends the client for good; a pending first join is answered with `failure`. */
  private close(failure: JoinResult = { ok: false, error: "unavailable" }): void {
    this.epoch += 1;
    this.reconnects.cancel();
    this.queue.clear();
    this.signals.setState("closed");
    this.synchroniser.stop();
    this.settleFirstJoin(failure);
  }

  /**
   * Validates a message and queues it; the queue sends it once the client is joined.
   *
   * @returns Whether the message was queued: it passed its schema and the client is not closed.
   */
  private enqueue(event: QueuedEvent, payload: unknown): boolean {
    const { logger } = this.options;
    if (this.state() === "closed") {
      logger.warn("Dropped a message after the client closed", { event });
      return false;
    }
    const valid = parseOrDrop(queuedDefinition(event).payload, payload, logger, event);
    if (valid === undefined) {
      return false;
    }
    this.queue.enqueue({ event, payload: valid });
    return true;
  }

  private requestBase(): RequestBase {
    return {
      socket: this.options.socket,
      clock: this.options.clock,
      logger: this.options.logger,
      timeoutMs: this.ackTimeoutMs,
    };
  }
}

/**
 * Creates the client of the session gateway for one device: typed
 * calls, validation of every incoming payload, reconnect with re-join, a
 * connection state signal, the latest snapshot and the session clock.
 */
export function createSessionClient(options: SessionClientOptions): SessionClient {
  return new DeviceSessionClient(options);
}
