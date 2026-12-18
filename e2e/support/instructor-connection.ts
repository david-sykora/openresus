import { io } from "socket.io-client";

import {
  EventLogEntrySchema,
  PROTOCOL_VERSION,
  PatientSnapshotSchema,
  SOCKET_EVENTS,
  SessionStateSchema,
} from "@openresus/protocol";
import type {
  AckFailure,
  CreateSessionResponse,
  DeviceInstanceId,
  EventLogEntry,
  EventLogEntryType,
  InstructorCommand,
  PatientSnapshot,
  SessionDevice,
} from "@openresus/protocol";

import type { WorkerServers } from "./worker-servers.js";
import type { Socket } from "socket.io-client";

/** Namespace of the session gateway. */
const SESSION_NAMESPACE = "/session";

/** Time the server gets to answer one request of the connection. */
const ACK_TIMEOUT_MS = 10_000;

/**
 * Period of the patient tick of the session server, in milliseconds. The server
 * publishes a changed patient with its next tick (4 Hz), and its clock is fake.
 */
export const PATIENT_TICK_MS = 250;

/**
 * What a connection needs from the test's server control: the origins of the worker's servers and
 * the fake clock. `ServerControl` has both; naming only this keeps the two modules from importing
 * each other (a cycle for `pnpm deps:check`, which a tool that imports the helpers reaches).
 */
export interface InstructorControl {
  /** The session server and clock control of the test's worker. */
  readonly servers: WorkerServers;
  /** Moves the fake clock of the session server forward. */
  readonly advanceClock: (ms: number) => Promise<void>;
}

/** The one property that tells the entries of the event log apart. */
interface TypedEntry<TType extends EventLogEntryType> {
  readonly type: TType;
}

/** The entry of the event log that has the type `TType`, with its payload. */
export type LoggedEntry<TType extends EventLogEntryType> = Extract<
  EventLogEntry,
  TypedEntry<TType>
>;

/** An instructor of a session, connected from the test process with `socket.io-client`. */
export class InstructorConnection {
  private readonly socket: Socket;
  private readonly control: InstructorControl;
  private latest: PatientSnapshot | undefined;
  private devices: readonly SessionDevice[] = [];
  private readonly logged: EventLogEntry[] = [];

  private constructor(socket: Socket, control: InstructorControl) {
    this.socket = socket;
    this.control = control;
  }

  /**
   * Connects and joins the session as an instructor.
   *
   * @throws {Error} When the join is refused or not answered.
   */
  public static async join(
    session: CreateSessionResponse,
    control: InstructorControl,
  ): Promise<InstructorConnection> {
    const socket = io(`${control.servers.apiOrigin}${SESSION_NAMESPACE}`, {
      transports: ["websocket"],
      timeout: ACK_TIMEOUT_MS,
    });
    const connection = new InstructorConnection(socket, control);
    socket.on("patient:snapshot", (payload: unknown) => {
      connection.latest = PatientSnapshotSchema.parse(payload);
    });
    socket.on("session:state", (payload: unknown) => {
      connection.devices = SessionStateSchema.parse(payload).devices;
    });
    socket.on("event:logged", (payload: unknown) => {
      connection.logged.push(EventLogEntrySchema.parse(payload));
    });
    const ack = SOCKET_EVENTS.clientToServer["session:join"].ack.parse(
      await socket.timeout(ACK_TIMEOUT_MS).emitWithAck("session:join", {
        protocolVersion: PROTOCOL_VERSION,
        role: "instructor",
        sessionId: session.sessionId,
        instructorToken: session.instructorToken,
      }),
    );
    if (!ack.ok) {
      socket.close();
      throw new Error(`The instructor join was refused: ${ack.error}.`);
    }
    if (ack.role === "instructor") {
      connection.latest = ack.snapshot;
    }
    return connection;
  }

  /**
   * Joins when the fixed session is still running. A missing or ended session
   * returns `undefined` so the caller can create a new one with the same identity.
   */
  public static async tryJoin(
    session: CreateSessionResponse,
    control: InstructorControl,
  ): Promise<InstructorConnection | undefined> {
    try {
      return await InstructorConnection.join(session, control);
    } catch (error: unknown) {
      // notFound, unauthorized and sessionEnded mean there is no running session to end.
      if (
        error instanceof Error &&
        (error.message.includes("notFound") ||
          error.message.includes("unauthorized") ||
          error.message.includes("sessionEnded"))
      ) {
        return undefined;
      }
      throw error;
    }
  }

  /** The latest patient snapshot the server sent. */
  public snapshot(): PatientSnapshot | undefined {
    return this.latest;
  }

  /** The instance ID of the first device of the session the server has told about, if any. */
  public deviceInstanceId(): DeviceInstanceId | undefined {
    return this.devices[0]?.deviceInstanceId;
  }

  /** The devices of the latest `session:state`, in the order the server sent them. */
  public joinedDevices(): readonly SessionDevice[] {
    return this.devices;
  }

  /** Every entry the server logged since this connection joined, in the order it sent them (`event:logged`). */
  public events(): readonly EventLogEntry[] {
    return this.logged;
  }

  /** The logged entries of one type, in the order of the log. */
  public eventsOfType<TType extends EventLogEntryType>(type: TType): readonly LoggedEntry<TType>[] {
    return this.logged.filter((entry): entry is LoggedEntry<TType> => entry.type === type);
  }

  /**
   * Sends an instructor command, waits for the answer and lets the server run
   * one patient tick, so that the changed patient is published to the devices.
   *
   * @throws {Error} When the server refuses the command.
   */
  public async command(command: InstructorCommand): Promise<void> {
    const ack = SOCKET_EVENTS.clientToServer["instructor:command"].ack.parse(
      await this.socket.timeout(ACK_TIMEOUT_MS).emitWithAck("instructor:command", command),
    );
    if (!ack.ok) {
      throw new Error(`The command ${command.type} was refused: ${ack.error}.`);
    }
    await this.control.advanceClock(PATIENT_TICK_MS);
  }

  /**
   * Sends an instructor command the server may refuse and returns the refusal, so that a test can
   * check the error code and the message (NT-12). An accepted command lets the server run one
   * patient tick, as {@link InstructorConnection.command} does.
   *
   * @returns The refusal, or `undefined` when the server accepted the command.
   */
  public async commandRefusal(command: InstructorCommand): Promise<AckFailure | undefined> {
    const ack = SOCKET_EVENTS.clientToServer["instructor:command"].ack.parse(
      await this.socket.timeout(ACK_TIMEOUT_MS).emitWithAck("instructor:command", command),
    );
    if (ack.ok) {
      await this.control.advanceClock(PATIENT_TICK_MS);
      return undefined;
    }
    return ack;
  }

  /** Closes the connection. */
  public close(): void {
    this.socket.close();
  }
}
