import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import { InstructorTokenSchema, PROTOCOL_VERSION } from "@openresus/protocol";
import type { InstructorCommand } from "@openresus/protocol";

import { flush } from "../session/client-harness.test-support.js";
import { FakeSessionSocket } from "../session/fake-session-socket.test-support.js";
import {
  TEST_DEVICE_INSTANCE_ID,
  TEST_SESSION_ID,
  createRecordingLogger,
  sessionStateWire,
  snapshotWire,
  testSessionInfo,
} from "../session/fixtures.test-support.js";
import { createInstructorClient } from "./instructor-client.js";

import type { InstructorClient } from "./instructor-client.js";

const TOKEN = InstructorTokenSchema.parse("A".repeat(43));
const ACK_TIMEOUT_MS = 5000;

function instructorAck(snapshotSeq: number): Record<string, unknown> {
  return {
    ok: true,
    role: "instructor",
    session: testSessionInfo(),
    sessionTimeMs: 12_500,
    snapshot: snapshotWire(snapshotSeq),
  };
}

interface Harness {
  readonly socket: FakeSessionSocket;
  readonly client: InstructorClient;
  readonly clock: ReturnType<typeof createFakeClock>;
  readonly logger: ReturnType<typeof createRecordingLogger>;
}

/** Passed instead of an acknowledgement to leave the join unanswered. */
const NO_ANSWER = Symbol("no answer");

function harness(joinAck: unknown = instructorAck(3)): Harness {
  const socket = new FakeSessionSocket();
  if (joinAck !== NO_ANSWER) {
    socket.respondTo("session:join", () => joinAck);
  }
  const clock = createFakeClock(1000);
  const logger = createRecordingLogger();
  const client = createInstructorClient({
    socket,
    clock,
    logger,
    sessionId: TEST_SESSION_ID,
    token: TOKEN,
    ackTimeoutMs: ACK_TIMEOUT_MS,
  });
  return { socket, client, clock, logger };
}

const SET_FLAGS: InstructorCommand = { type: "setFlags", flags: { cprInProgress: true } };

describe("instructor client", () => {
  it("connects, then joins the session as instructor with the token", async () => {
    const { socket, client } = harness();
    expect(socket.connectCalls).toBe(1);
    expect(client.state()).toBe("connecting");
    socket.simulateConnect();
    await flush();
    expect(socket.sentOf("session:join").map((message) => message.payload)).toEqual([
      {
        protocolVersion: PROTOCOL_VERSION,
        role: "instructor",
        sessionId: TEST_SESSION_ID,
        instructorToken: TOKEN,
      },
    ]);
    expect(client.state()).toBe("connected");
    expect(client.snapshot()?.seq).toBe(3);
  });

  it("lists the devices of the latest session state and drops one that does not match", async () => {
    const { socket, client, logger } = harness();
    socket.simulateConnect();
    await flush();
    expect(client.devices()).toEqual([]);
    const device = { deviceInstanceId: TEST_DEVICE_INSTANCE_ID, deviceId: "monitor-l15" };
    const listed = { ...device, connected: true, label: null, setupProfileId: null };
    socket.receive("session:state", sessionStateWire({ devices: [listed] }));
    expect(client.devices()).toEqual([listed]);
    socket.receive("session:state", sessionStateWire({ status: "bogus" }));
    expect(client.devices()).toHaveLength(1);
    expect(logger.entries.map((entry) => entry.message)).toContain("Dropped an invalid payload");
    socket.receive("session:state", sessionStateWire());
    expect(client.devices()).toEqual([]);
  });

  it("keeps only a snapshot that is newer than the one it has", async () => {
    const { socket, client } = harness();
    socket.simulateConnect();
    await flush();
    socket.receive("patient:snapshot", snapshotWire(2));
    expect(client.snapshot()?.seq).toBe(3);
    socket.receive("patient:snapshot", snapshotWire(4));
    expect(client.snapshot()?.seq).toBe(4);
  });

  it("drops a snapshot that does not match the protocol and logs it", async () => {
    const { socket, client, logger } = harness();
    socket.simulateConnect();
    await flush();
    socket.receive("patient:snapshot", { seq: 9 });
    expect(client.snapshot()?.seq).toBe(3);
    expect(logger.entries.map((entry) => entry.message)).toContain("Dropped an invalid payload");
  });

  it("sends a command and reports that the session accepted it", async () => {
    const { socket, client } = harness();
    socket.respondTo("instructor:command", () => ({ ok: true }));
    socket.simulateConnect();
    await flush();
    expect(await client.send(SET_FLAGS)).toEqual({ ok: true });
    expect(socket.sentOf("instructor:command").map((message) => message.payload)).toEqual([
      SET_FLAGS,
    ]);
  });

  it("reports the error code when the session refuses a command", async () => {
    const { socket, client } = harness();
    socket.respondTo("instructor:command", () => ({ ok: false, error: "invalidPayload" }));
    socket.simulateConnect();
    await flush();
    expect(await client.send(SET_FLAGS)).toEqual({ ok: false, error: "invalidPayload" });
  });

  it("does not send a command before it joined or one that breaks the protocol", async () => {
    const { socket, client } = harness();
    expect(await client.send(SET_FLAGS)).toEqual({ ok: false, error: "unavailable" });
    socket.simulateConnect();
    await flush();
    const broken = {
      type: "setFlags",
      flags: { cprInProgress: "yes" },
    } as unknown as InstructorCommand;
    expect(await client.send(broken)).toEqual({ ok: false, error: "unavailable" });
    expect(socket.sentOf("instructor:command")).toHaveLength(0);
  });

  it("is refused when the session refuses the join, and closes the connection", async () => {
    const { socket, client } = harness({ ok: false, error: "unauthorized" });
    socket.simulateConnect();
    await flush();
    expect(client.state()).toBe("refused");
    expect(socket.disconnectCalls).toBe(1);
  });

  it("is refused when a device join answers the instructor join", async () => {
    const { socket, client } = harness({ ...instructorAck(1), role: "device" });
    socket.simulateConnect();
    await flush();
    expect(client.state()).not.toBe("connected");
  });

  it("is unavailable when the first connection attempt fails or the join is not answered", async () => {
    const failing = harness();
    failing.socket.simulateConnectError();
    expect(failing.client.state()).toBe("unavailable");
    const silent = harness(NO_ANSWER);
    silent.socket.simulateConnect();
    silent.clock.advanceBy(ACK_TIMEOUT_MS);
    await flush();
    expect(silent.client.state()).toBe("unavailable");
  });

  it("closes the connection when it leaves", () => {
    const { socket, client } = harness();
    client.leave();
    expect(socket.disconnectCalls).toBe(1);
  });
});
