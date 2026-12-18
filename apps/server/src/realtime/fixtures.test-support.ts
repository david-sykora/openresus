import { io } from "socket.io-client";
import { z } from "zod";

import {
  ClientIdSchema,
  CreateSessionResponseSchema,
  PROTOCOL_VERSION,
  SOCKET_EVENTS,
} from "@openresus/protocol";
import type {
  ClientId,
  CreateSessionResponse,
  DeviceId,
  SessionJoinAckResult,
  TextLocale,
} from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createTestServer } from "../http/fixtures.test-support.js";

import type { TestServer, TestServerOptions } from "../http/fixtures.test-support.js";
import type { Socket } from "socket.io-client";

/** The device model that the realtime tests join as (see `FIXTURE_DEVICE_ID`). */
export const TEST_DEVICE_ID: DeviceId = FIXTURE_DEVICE_ID;

/** Client identifiers of tests: one per simulated browser tab. */
export const FIRST_CLIENT_ID = ClientIdSchema.parse("00000003-0000-4000-8000-000000000001");
export const SECOND_CLIENT_ID = ClientIdSchema.parse("00000003-0000-4000-8000-000000000002");

/** An event the client received. */
export interface ReceivedEvent {
  /** The event name. */
  readonly event: string;
  /** The arguments as they arrived. */
  readonly args: readonly unknown[];
}

/** What a test client may be given for its connection. */
export interface ConnectOptions {
  /** Request headers of the connection (for example `Origin`, `X-Forwarded-For`). */
  readonly headers?: Readonly<Record<string, string>>;
}

/** A Socket.IO client of the `/session` namespace that remembers what it received (tests only). */
export class TestClient {
  readonly socket: Socket;
  private readonly received: ReceivedEvent[] = [];
  private readonly consumed = new Map<string, number>();
  private readonly arrivals: (() => void)[] = [];
  private disconnectReason: string | undefined;

  constructor(socket: Socket) {
    this.socket = socket;
    socket.onAny((event: string, ...args: unknown[]): void => {
      this.received.push({ event, args });
      this.notify();
    });
    socket.on("disconnect", (reason: string): void => {
      this.disconnectReason = reason;
      this.notify();
    });
  }

  private notify(): void {
    for (const arrival of this.arrivals.splice(0)) {
      arrival();
    }
  }

  private async arrived(): Promise<void> {
    await new Promise<void>((resolve) => {
      this.arrivals.push(resolve);
    });
  }

  /**
   * Every payload of an event received so far, oldest first.
   *
   * @param event - The event name.
   * @returns The first argument of each occurrence.
   */
  payloads(event: string): readonly unknown[] {
    return this.received.filter((entry) => entry.event === event).map((entry) => entry.args[0]);
  }

  /**
   * Waits for the next payload of an event that no earlier call returned.
   *
   * @param event - The event name.
   * @returns The first argument of that occurrence.
   */
  async next(event: string): Promise<unknown> {
    const taken = this.consumed.get(event) ?? 0;
    for (;;) {
      const [found] = this.payloads(event).slice(taken, taken + 1);
      const isNew = this.payloads(event).length > taken;
      if (isNew) {
        this.consumed.set(event, taken + 1);
        return found;
      }
      await this.arrived();
    }
  }

  /**
   * Waits until an event has arrived a number of times.
   *
   * @param event - The event name.
   * @param count - How many occurrences to wait for.
   * @returns Every payload of the event received so far.
   */
  async waitForCount(event: string, count: number): Promise<readonly unknown[]> {
    while (this.payloads(event).length < count) {
      await this.arrived();
    }
    return this.payloads(event);
  }

  /** Skips what has been received of an event, so that `next` waits for a new one. */
  skipReceived(event: string): void {
    this.consumed.set(event, this.payloads(event).length);
  }

  /**
   * Sends an event and waits for its acknowledgement.
   *
   * @param event - The event name (any text, so tests can send what a client must not).
   * @param payload - The payload (anything).
   * @returns The acknowledgement as it arrived.
   */
  async request(event: string, payload: unknown): Promise<unknown> {
    return new Promise<unknown>((resolve) => {
      this.socket.emit(event, payload, resolve);
    });
  }

  /** Sends an event without an acknowledgement callback. */
  send(event: string, payload: unknown): void {
    this.socket.emit(event, payload);
  }

  /**
   * Waits until the server has handled and answered everything this client sent so
   * far, and everything the server emitted to this client before that has arrived
   * (the connection delivers in order). The client must have joined.
   */
  async roundTrip(): Promise<void> {
    await this.request("time:sync", { clientSentAt: 0 });
  }

  /**
   * Joins a session and returns the typed acknowledgement.
   *
   * @param payload - The join request (anything, so tests can send invalid ones).
   * @returns The acknowledgement, checked against the protocol schema.
   */
  async join(payload: unknown): Promise<SessionJoinAckResult> {
    const ack = await this.request("session:join", payload);
    return SOCKET_EVENTS.clientToServer["session:join"].ack.parse(ack);
  }

  /**
   * Waits until the connection is closed.
   *
   * @returns The reason Socket.IO reports.
   */
  async closed(): Promise<string> {
    while (this.disconnectReason === undefined) {
      await this.arrived();
    }
    return this.disconnectReason;
  }

  /** Closes the connection from the client side. */
  close(): void {
    this.socket.disconnect();
  }
}

/** A server that listens on an ephemeral port, with a session factory and clients (tests only). */
export interface GatewayHarness extends TestServer {
  /** Base address of the listening server. */
  readonly address: string;
  /** Creates a session through the HTTP API; it allows the device models given, the fixture model by default. */
  readonly createSession: (allowedDevices?: readonly DeviceId[]) => Promise<CreateSessionResponse>;
  /** Opens a connection to the `/session` namespace and waits until it is connected. */
  readonly connect: (options?: ConnectOptions) => Promise<TestClient>;
  /** Opens a connection that is expected to be refused; resolves with the error text. */
  readonly connectRefused: (options?: ConnectOptions) => Promise<string>;
  /** Joins a session as a device of a model (the fixture model by default) with a new connection. */
  readonly joinDevice: (
    session: CreateSessionResponse,
    clientId?: ClientId,
    deviceId?: DeviceId,
  ) => Promise<TestClient>;
  /** Joins a session as an instructor with a new connection, in a language (English when none is given). */
  readonly joinInstructor: (
    session: CreateSessionResponse,
    locale?: TextLocale,
  ) => Promise<TestClient>;
}

/**
 * Join request of a device.
 *
 * @param session - The session to join.
 * @param clientId - The simulated browser tab.
 * @param deviceId - The device model that joins.
 * @returns The payload of `session:join`.
 */
export function deviceJoin(
  session: CreateSessionResponse,
  clientId: ClientId,
  deviceId: DeviceId = TEST_DEVICE_ID,
): object {
  return {
    protocolVersion: PROTOCOL_VERSION,
    role: "device",
    sessionCode: session.sessionCode,
    deviceId,
    clientId,
  };
}

/**
 * Join request of an instructor.
 *
 * @param session - The session to join.
 * @param locale - The language the instructor sees the scenario in; none for the default (English).
 * @returns The payload of `session:join`.
 */
export function instructorJoin(session: CreateSessionResponse, locale?: TextLocale): object {
  return {
    protocolVersion: PROTOCOL_VERSION,
    role: "instructor",
    sessionId: session.sessionId,
    instructorToken: session.instructorToken,
    ...(locale === undefined ? {} : { locale }),
  };
}

/** Opens test clients of one server and closes them all at the end. */
class ClientPool {
  private readonly clients: TestClient[] = [];

  constructor(private readonly address: string) {}

  private open(options: ConnectOptions): TestClient {
    const socket = io(`${this.address}/session`, {
      forceNew: true,
      reconnection: false,
      transports: ["websocket"],
      extraHeaders: { ...options.headers },
    });
    const client = new TestClient(socket);
    this.clients.push(client);
    return client;
  }

  async connect(options: ConnectOptions = {}): Promise<TestClient> {
    const client = this.open(options);
    await new Promise<void>((resolve, reject) => {
      client.socket.once("connect", resolve);
      client.socket.once("connect_error", reject);
    });
    return client;
  }

  async connectRefused(options: ConnectOptions = {}): Promise<string> {
    const client = this.open(options);
    return new Promise<string>((resolve, reject) => {
      client.socket.once("connect", () => {
        reject(new Error("the connection was accepted"));
      });
      client.socket.once("connect_error", (error: Error) => {
        resolve(error.message);
      });
    });
  }

  async joinAs(payload: object): Promise<TestClient> {
    const client = await this.connect();
    const result = await client.join(payload);
    if (!result.ok) {
      throw new Error(`the join was refused: ${result.error}`);
    }
    return client;
  }

  closeAll(): void {
    for (const client of this.clients) {
      client.close();
    }
  }
}

async function createSessionOver(
  server: TestServer,
  allowedDevices: readonly DeviceId[],
): Promise<CreateSessionResponse> {
  const response = await server.app.inject({
    method: "POST",
    url: "/api/sessions",
    payload: JSON.stringify({ allowedDevices }),
    headers: { "content-type": "application/json" },
  });
  return CreateSessionResponseSchema.parse(JSON.parse(response.body));
}

/**
 * Starts a test server on `127.0.0.1` and an ephemeral port.
 *
 * @param options - As for `createTestServer`.
 * @returns The harness; `close` disconnects every client and stops the server.
 */
export async function startGatewayServer(options: TestServerOptions = {}): Promise<GatewayHarness> {
  const server = createTestServer(options);
  await server.app.listen({ port: 0, host: "127.0.0.1" });
  const port = server.app.addresses()[0]?.port;
  if (port === undefined) {
    throw new Error("the test server is not listening");
  }
  const address = `http://127.0.0.1:${String(port)}`;
  const pool = new ClientPool(address);
  return {
    ...server,
    address,
    createSession: async (allowedDevices = [TEST_DEVICE_ID]) =>
      createSessionOver(server, allowedDevices),
    connect: async (connectOptions) => pool.connect(connectOptions),
    connectRefused: async (connectOptions) => pool.connectRefused(connectOptions),
    joinDevice: async (session, clientId = FIRST_CLIENT_ID, deviceId = TEST_DEVICE_ID) =>
      pool.joinAs(deviceJoin(session, clientId, deviceId)),
    joinInstructor: async (session, locale) => pool.joinAs(instructorJoin(session, locale)),
    close: async (): Promise<void> => {
      pool.closeAll();
      await server.close();
    },
  };
}

/** Level numbers of the logger. */
export const WARN_LEVEL = 40;
export const ERROR_LEVEL = 50;

const LogLineSchema = z.looseObject({ level: z.number(), msg: z.string() });

/** One line of the server log (the fields the tests look at). */
export type LogLine = z.infer<typeof LogLineSchema>;

/**
 * The log lines of one level.
 *
 * @param server - The test server.
 * @param level - A level number such as {@link WARN_LEVEL}.
 * @returns The parsed lines, oldest first.
 */
export function loggedAt(server: TestServer, level: number): readonly LogLine[] {
  return server
    .logLines()
    .map((line) => LogLineSchema.parse(JSON.parse(line)))
    .filter((line) => line.level === level);
}
