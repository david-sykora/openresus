import { createSignal } from "solid-js";

import type { Clock } from "@openresus/kernel";
import { InstructorCommandSchema, PROTOCOL_VERSION, SOCKET_EVENTS } from "@openresus/protocol";
import type {
  InstructorCommand,
  InstructorToken,
  PatientSnapshot,
  SessionDevice,
  SessionId,
} from "@openresus/protocol";

import { requestWithAck } from "../session/ack-request.js";
import { parseOrDrop } from "../session/payload-validation.js";
import { DEFAULT_ACK_TIMEOUT_MS } from "../session/session-client.js";

import type { SessionLogger } from "../session/session-logger.js";
import type { SessionSocket } from "../session/session-socket.js";
import type { Accessor } from "solid-js";

/**
 * Where the instructor connection is: `connecting` until the join is answered,
 * `connected` after it succeeded, `refused` when the session did not accept the
 * instructor, `unavailable` when the server cannot be reached or does not answer.
 */
export type InstructorConnectionState = "connecting" | "connected" | "refused" | "unavailable";

/** A command the session accepted. */
export interface CommandAccepted {
  readonly ok: true;
}

/** A command that was not sent or that the session refused. */
export interface CommandRefused {
  readonly ok: false;
  /** An error code of the server, or `unavailable` when the command could not be sent. */
  readonly error: string;
}

/** Result of one instructor command. */
export type CommandOutcome = CommandAccepted | CommandRefused;

/** What {@link createInstructorClient} needs. */
export interface InstructorClientOptions {
  readonly socket: SessionSocket;
  /** Runs the acknowledgement timeouts. */
  readonly clock: Clock;
  readonly logger: SessionLogger;
  readonly sessionId: SessionId;
  readonly token: InstructorToken;
  /** Time to wait for an acknowledgement; defaults to {@link DEFAULT_ACK_TIMEOUT_MS}. */
  readonly ackTimeoutMs?: number;
}

/** A minimal instructor client of one session, for the developer page. */
export interface InstructorClient {
  /** Connection state. */
  readonly state: Accessor<InstructorConnectionState>;
  /** The latest patient snapshot the server sent; later snapshots only. */
  readonly snapshot: Accessor<PatientSnapshot | undefined>;
  /** The devices of the session as the latest `session:state` lists them; empty before the first one. */
  readonly devices: Accessor<readonly SessionDevice[]>;
  /**
   * Sends a command and waits for the acknowledgement. A command that does not
   * match the protocol schema is not sent.
   */
  send(command: InstructorCommand): Promise<CommandOutcome>;
  /** Closes the connection for good. */
  leave(): void;
}

/** The fields every request of the client shares. */
interface RequestBase {
  readonly socket: SessionSocket;
  readonly clock: Clock;
  readonly logger: SessionLogger;
  readonly timeoutMs: number;
}

class SessionInstructorClient implements InstructorClient {
  readonly state: Accessor<InstructorConnectionState>;
  readonly snapshot: Accessor<PatientSnapshot | undefined>;
  readonly devices: Accessor<readonly SessionDevice[]>;

  private readonly setState: (state: InstructorConnectionState) => void;
  private readonly setSnapshot: (snapshot: PatientSnapshot) => void;
  private readonly setDevices: (devices: readonly SessionDevice[]) => void;
  private readonly ackTimeoutMs: number;
  private joined = false;

  constructor(private readonly options: InstructorClientOptions) {
    const [state, setState] = createSignal<InstructorConnectionState>("connecting");
    const [snapshot, setSnapshot] = createSignal<PatientSnapshot | undefined>(undefined);
    this.state = state;
    this.setState = setState;
    const [devices, setDevices] = createSignal<readonly SessionDevice[]>([]);
    this.snapshot = snapshot;
    this.setSnapshot = setSnapshot;
    this.devices = devices;
    this.setDevices = setDevices;
    this.ackTimeoutMs = options.ackTimeoutMs ?? DEFAULT_ACK_TIMEOUT_MS;
    this.subscribe();
    options.socket.connect();
  }

  leave(): void {
    this.options.socket.disconnect();
  }

  async send(command: InstructorCommand): Promise<CommandOutcome> {
    const valid = parseOrDrop(
      InstructorCommandSchema,
      command,
      this.options.logger,
      "instructor:command",
    );
    if (valid === undefined || this.state() !== "connected") {
      return { ok: false, error: "unavailable" };
    }
    const ack = await requestWithAck({
      ...this.requestBase(),
      event: "instructor:command",
      payload: valid,
      ackSchema: SOCKET_EVENTS.clientToServer["instructor:command"].ack,
    });
    return ack.ok ? { ok: true } : { ok: false, error: ack.error };
  }

  private requestBase(): RequestBase {
    const { socket, clock, logger } = this.options;
    return { socket, clock, logger, timeoutMs: this.ackTimeoutMs };
  }

  private subscribe(): void {
    const { socket, logger } = this.options;
    socket.onEvent("patient:snapshot", (payload) => {
      const received = parseOrDrop(
        SOCKET_EVENTS.serverToClient["patient:snapshot"].payload,
        payload,
        logger,
        "patient:snapshot",
      );
      const current = this.snapshot();
      if (received !== undefined && (current === undefined || received.seq > current.seq)) {
        this.setSnapshot(received);
      }
    });
    socket.onEvent("session:state", (payload) => {
      const state = parseOrDrop(
        SOCKET_EVENTS.serverToClient["session:state"].payload,
        payload,
        logger,
        "session:state",
      );
      if (state !== undefined) {
        this.setDevices(state.devices);
      }
    });
    socket.onConnect(() => {
      void this.join();
    });
    socket.onConnectError(() => {
      if (!this.joined) {
        this.setState("unavailable");
        socket.disconnect();
      }
    });
  }

  private async join(): Promise<void> {
    const { socket, logger, sessionId, token } = this.options;
    const ack = await requestWithAck({
      ...this.requestBase(),
      event: "session:join",
      payload: {
        protocolVersion: PROTOCOL_VERSION,
        role: "instructor",
        sessionId,
        instructorToken: token,
      },
      ackSchema: SOCKET_EVENTS.clientToServer["session:join"].ack,
    });
    if (!ack.ok) {
      logger.warn("The instructor join failed", { error: ack.error });
      this.setState(
        ack.error === "timeout" || ack.error === "unavailable" ? "unavailable" : "refused",
      );
      socket.disconnect();
    } else if (ack.role === "instructor") {
      this.joined = true;
      this.setSnapshot(ack.snapshot);
      this.setState("connected");
    } else {
      this.setState("refused");
      socket.disconnect();
    }
  }
}

/**
 * Connects to a session as its instructor. Every payload from the network is
 * validated with the protocol schemas (TS-61); the token is only sent in the
 * join and is never logged (SE-08).
 */
export function createInstructorClient(options: InstructorClientOptions): InstructorClient {
  return new SessionInstructorClient(options);
}
